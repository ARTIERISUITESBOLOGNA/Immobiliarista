import "server-only";
import { ImapFlow } from "imapflow";
import { simpleParser, type ParsedMail, type Attachment } from "mailparser";
import { and, eq } from "drizzle-orm";
import * as s from "@/db/schema";
import type { Db } from "@/db";
import { decifra } from "./sicurezza";
import { salvaFile, mimeDa } from "./archivio";
import { caricaPortafoglio } from "./portafoglio";
import { accodaEstrazione } from "./coda-estrazione";
import { verificaEstrazione } from "./estrazione";
import { aggiungiGiorni, oggi } from "./date";

/**
 * Lettura della posta (Gmail con password per app, PEC Aruba e altre caselle IMAP).
 * Solo lettura: non sposta, non cancella e non segna come letti i messaggi.
 */

type Casella = typeof s.casellePosta.$inferSelect;

export const PRESET: Record<string, { host: string; porta: number; nota: string }> = {
  gmail: { host: "imap.gmail.com", porta: 993, nota: "Serve una password per app: myaccount.google.com, Sicurezza, Verifica in due passaggi, Password per le app." },
  pec: { host: "imaps.pec.aruba.it", porta: 993, nota: "PEC Aruba. Per altri gestori PEC usa il server IMAP indicato dal gestore." },
  imap: { host: "", porta: 993, nota: "Qualsiasi casella IMAP con connessione cifrata (SSL/TLS)." },
};

function clientPer(c: Casella) {
  return new ImapFlow({
    host: c.host,
    port: c.porta,
    secure: true,
    auth: { user: c.utente, pass: decifra(c.passwordCifrata) },
    logger: false,
    socketTimeout: 60_000,
  });
}

export async function provaCasella(c: Casella): Promise<string> {
  const client = clientPer(c);
  await client.connect();
  try {
    const st = await client.status(c.cartella, { messages: true });
    return `Connessione riuscita: ${(st && st.messages) ?? 0} messaggi in ${c.cartella}.`;
  } finally {
    await client.logout().catch(() => {});
  }
}

/** Le PEC arrivano "imbustate": il messaggio originale è nell'allegato postacert.eml. */
async function sbusta(m: ParsedMail): Promise<{ msg: ParsedMail; pec: boolean }> {
  const busta = m.attachments.find((a) => a.filename?.toLowerCase() === "postacert.eml" || a.contentType === "message/rfc822");
  if (busta) return { msg: await simpleParser(busta.content), pec: true };
  return { msg: m, pec: false };
}

const indirizzi = (m: ParsedMail) => (m.from?.value ?? []).map((v) => (v.address ?? "").toLowerCase()).filter(Boolean);

export type EsitoSync = { letti: number; importati: number; saltati: number; errori: string[] };

export async function sincronizza(db: Db, casella: Casella, opzioni: { giorniIniziali?: number; leggiConClaude?: boolean } = {}): Promise<EsitoSync> {
  const ws = casella.workspaceId;
  const p = await caricaPortafoglio(db, ws);
  const noti = new Map<string, { condominioId?: string; inquilinoId?: string }>();
  for (const a of p.amministratori) for (const e of [a.email, a.pec]) if (e) noti.set(e.toLowerCase(), { condominioId: a.condominioId });
  for (const i of p.inquilini) if (i.email) noti.set(i.email.toLowerCase(), { inquilinoId: i.id });

  const esito: EsitoSync = { letti: 0, importati: 0, saltati: 0, errori: [] };
  const client = clientPer(casella);
  await client.connect();
  let maxUid = casella.ultimoUid ?? 0;
  const nuoviDoc: string[] = [];
  try {
    const lock = await client.getMailboxLock(casella.cartella);
    try {
      let uids: number[];
      if (casella.ultimoUid) {
        uids = ((await client.search({ uid: `${casella.ultimoUid + 1}:*` }, { uid: true })) || []).filter((u) => u > casella.ultimoUid!);
      } else {
        const da = aggiungiGiorni(oggi(), -(opzioni.giorniIniziali ?? 60));
        uids = (await client.search({ since: new Date(da) }, { uid: true })) || [];
      }
      uids = uids.slice(-300);
      if (uids.length) {
        for await (const raw of client.fetch(uids.join(","), { uid: true, source: true }, { uid: true })) {
          esito.letti++;
          maxUid = Math.max(maxUid, raw.uid);
          try {
            if (!raw.source) continue;
            const esterno = await simpleParser(raw.source);
            const { msg, pec } = await sbusta(esterno);
            const mitt = [...indirizzi(msg), ...indirizzi(esterno)];
            const legame = mitt.map((m) => noti.get(m)).find(Boolean);
            if (casella.filtroMittenti && !legame) {
              esito.saltati++;
              continue;
            }
            const messageId = esterno.messageId ?? `uid-${casella.id}-${raw.uid}`;
            const [com] = await db.insert(s.comunicazioni).values({
              workspaceId: ws, casellaId: casella.id, canale: pec || casella.tipo === "pec" ? "pec" : casella.tipo === "gmail" ? "gmail" : "email",
              messageId, mittente: msg.from?.text ?? esterno.from?.text ?? "?", oggetto: msg.subject ?? esterno.subject ?? "(senza oggetto)",
              testo: (msg.text ?? "").slice(0, 100_000), ricevutaIl: msg.date ?? esterno.date ?? new Date(),
              condominioId: legame?.condominioId ?? null, inquilinoId: legame?.inquilinoId ?? null,
            }).onConflictDoNothing().returning();
            if (!com) continue; // già importata
            esito.importati++;
            const allegati = msg.attachments.filter((a: Attachment) => !/^(daticert\.xml|smime\.p7s|postacert\.eml)$/i.test(a.filename ?? "") && a.size > 0 && a.size < 25_000_000 && !a.related);
            const tipo = legame?.condominioId ? "Comunicazione condominio" : legame?.inquilinoId ? "Comunicazione inquilino" : "Comunicazione";
            const immobileId = legame?.condominioId ? p.unita.find((u) => p.unitaCondominio.some((uc) => uc.condominioId === legame.condominioId && uc.unitaId === u.id))?.immobileId ?? null : null;
            if (allegati.length) {
              for (const a of allegati) {
                const nome = a.filename ?? "allegato";
                const percorso = await salvaFile(ws, nome, a.content);
                const [d] = await db.insert(s.documenti).values({
                  workspaceId: ws, nomeFile: nome, mime: mimeDa(nome, a.contentType), percorso, dimensione: a.size, tipo,
                  condominioId: legame?.condominioId ?? null, inquilinoId: legame?.inquilinoId ?? null, immobileId, comunicazioneId: com.id,
                }).returning();
                nuoviDoc.push(d.id);
              }
            } else {
              const [d] = await db.insert(s.documenti).values({
                workspaceId: ws, nomeFile: `${com.oggetto.slice(0, 80)}.txt`, mime: "text/plain", percorso: "", dimensione: (msg.text ?? "").length, tipo,
                condominioId: legame?.condominioId ?? null, inquilinoId: legame?.inquilinoId ?? null, immobileId, comunicazioneId: com.id,
              }).returning();
              nuoviDoc.push(d.id);
            }
          } catch (e) {
            esito.errori.push(`Messaggio ${raw.uid}: ${e instanceof Error ? e.message : String(e)}`);
          }
        }
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => {});
    await db.update(s.casellePosta).set({ ultimoUid: maxUid || null, ultimaSync: new Date(), ultimoErrore: esito.errori[0] ?? null }).where(and(eq(s.casellePosta.id, casella.id), eq(s.casellePosta.workspaceId, ws)));
  }
  if (opzioni.leggiConClaude !== false && nuoviDoc.length) {
    const problema = await verificaEstrazione();
    if (problema) esito.errori.push(problema);
    else await accodaEstrazione(db, ws, nuoviDoc);
  }
  return esito;
}
