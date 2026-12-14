import "server-only";
import { and, eq } from "drizzle-orm";
import * as s from "@/db/schema";
import type { Db } from "@/db";
import { leggiFile } from "./archivio";
import { estrai, EstrazioneNonDisponibile, type Estrazione } from "./estrazione";
import { proponiAbbinamento } from "./calcoli";
import type { Portafoglio } from "./portafoglio";

const norm = (x: string | null | undefined) => (x ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Legge il documento con Claude e salva il risultato "da confermare". Restituisce "ok" o un messaggio. */
export async function estraiDocumento(db: Db, ws: string, id: string): Promise<string> {
  const [d] = await db.select().from(s.documenti).where(and(eq(s.documenti.id, id), eq(s.documenti.workspaceId, ws)));
  if (!d) return "Documento non trovato.";
  await db.update(s.documenti).set({ statoEstrazione: "in_corso", erroreEstrazione: null }).where(eq(s.documenti.id, id));
  try {
    let sorgente;
    if (d.percorso) sorgente = { mime: d.mime, dati: await leggiFile(d.percorso), nome: d.nomeFile };
    else {
      const [c] = d.comunicazioneId ? await db.select().from(s.comunicazioni).where(eq(s.comunicazioni.id, d.comunicazioneId)) : [];
      sorgente = { testo: `${c?.oggetto ?? ""}\n\n${c?.testo ?? ""}`, nome: d.nomeFile };
    }
    const est = await estrai([sorgente], d.tipo ? `Tipo indicato dall'utente: ${d.tipo}.` : undefined);
    await db.update(s.documenti).set({ statoEstrazione: "da_confermare", estrazione: est, scadenza: d.scadenza ?? est.scadenzaDocumento ?? null }).where(eq(s.documenti.id, id));
    return "ok";
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await db.update(s.documenti).set({ statoEstrazione: e instanceof EstrazioneNonDisponibile ? "nessuna" : "errore", erroreEstrazione: msg }).where(eq(s.documenti.id, id));
    return msg;
  }
}

/**
 * Crea esercizio, righe e voci del riparto. Le righe con un nominativo già confermato in passato
 * per lo stesso condominio vengono abbinate subito; per le altre si salva una proposta da confermare.
 */
export async function applicaRiparto(
  db: Db, ws: string, p: Portafoglio, condominioId: string, anno: number, tipo: "preventivo" | "consuntivo",
  righe: NonNullable<Estrazione["riparto"]>["righe"], documentoId: string | null,
) {
  const esPrec = new Set(p.esercizi.filter((e) => e.condominioId === condominioId).map((e) => e.id));
  const memoria = new Map(p.righe.filter((r) => esPrec.has(r.esercizioId) && r.abbinamentoConfermato).map((r) => [norm(r.nome) + "|" + norm(r.interno), r.unitaId]));
  const data = `${anno}-12-31`;
  let confermate = 0, proposte = 0;
  await db.transaction(async (tx) => {
    const [es] = await tx.insert(s.esercizi).values({ workspaceId: ws, condominioId, anno, tipo, documentoId }).returning();
    for (const r of righe) {
      const ricordata = memoria.get(norm(r.nome) + "|" + norm(r.interno));
      let unitaId: string | null = null;
      let conf = false;
      if (ricordata !== undefined) {
        unitaId = ricordata;
        conf = true;
        if (ricordata) confermate++;
      } else {
        const prop = proponiAbbinamento(p, condominioId, r, data);
        if (prop && prop.punteggio >= 0.4) {
          unitaId = prop.unitaId;
          proposte++;
        }
      }
      // Le righe di altri condòmini senza proposta restano non abbinate e già "verificate" (non sono tue).
      if (!unitaId && ricordata === undefined) conf = true;
      const [riga] = await tx.insert(s.righeRiparto).values({ workspaceId: ws, esercizioId: es.id, nome: r.nome, scala: r.scala, interno: r.interno, millesimi: r.millesimi, totale: r.totale, unitaId, abbinamentoConfermato: conf }).returning();
      if (r.voci.length) await tx.insert(s.vociRiparto).values(r.voci.map((v) => ({ workspaceId: ws, rigaId: riga.id, voce: v.voce, tabella: v.tabella, millesimi: v.millesimi, importo: v.importo, pagina: v.pagina })));
    }
    if (!proposte) await tx.update(s.esercizi).set({ stato: "confermato" }).where(eq(s.esercizi.id, es.id));
  });
  return { confermate, proposte };
}
