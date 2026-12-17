"use server";
import { and, eq } from "drizzle-orm";
import * as s from "@/db/schema";
import type { Db } from "@/db";
import { f } from "@/lib/contesto";
import { esegui, richiesto } from "@/lib/azione";
import { creaOAggiorna, esitoSalva } from "@/lib/salva";
import { cifra, hashPassword } from "@/lib/sicurezza";
import { PRESET, provaCasella, sincronizza } from "@/lib/posta";

export async function aggiungiCasella(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const tipo = (f.o(fd, "tipo") ?? "imap") as "pec" | "gmail" | "imap";
    const [c] = await db.insert(s.casellePosta).values({
      workspaceId: ws, nome: richiesto(f.o(fd, "nome"), "nome"), tipo,
      host: f.o(fd, "host") ?? richiesto(PRESET[tipo]?.host || null, "server IMAP"), porta: f.n(fd, "porta") ?? 993,
      utente: richiesto(f.o(fd, "utente"), "utente"), passwordCifrata: cifra(richiesto(f.o(fd, "password"), "password")),
      cartella: f.o(fd, "cartella") ?? "INBOX", filtroMittenti: f.b(fd, "filtroMittenti"),
    }).returning();
    try {
      return `Casella aggiunta. ${await provaCasella(c)}`;
    } catch (e) {
      return `Casella aggiunta, ma la connessione non riesce: ${e instanceof Error ? e.message : e}. Controlla server, utente e password.`;
    }
  });
}

export async function provaCasellaAzione(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => provaCasella(await caricaCasella(db, ws, f.s(fd, "id"))));
}

async function caricaCasella(db: Db, ws: string, id: string) {
  const [c] = await db.select().from(s.casellePosta).where(and(eq(s.casellePosta.id, id), eq(s.casellePosta.workspaceId, ws)));
  if (!c) throw new Error("Casella non trovata");
  return c;
}

export async function sincronizzaCasella(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const c = await caricaCasella(db, ws, f.s(fd, "id"));
    const r = await sincronizza(db, c, { giorniIniziali: f.n(fd, "giorni") ?? 60 });
    return `${c.nome}: ${r.letti} messaggi letti, ${r.importati} importati, ${r.saltati} saltati (mittenti non riconosciuti).${r.errori.length ? " Avvisi: " + r.errori.slice(0, 2).join(" · ") : ""}`;
  });
}

export async function sincronizzaTutte(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const caselle = await db.select().from(s.casellePosta).where(eq(s.casellePosta.workspaceId, ws));
    if (!caselle.length) throw new Error("Nessuna casella configurata: aggiungila in Impostazioni.");
    const out: string[] = [];
    for (const c of caselle) {
      try {
        const r = await sincronizza(db, c);
        out.push(`${c.nome}: ${r.importati} nuove`);
      } catch (e) {
        await db.update(s.casellePosta).set({ ultimoErrore: e instanceof Error ? e.message : String(e), ultimaSync: new Date() }).where(eq(s.casellePosta.id, c.id));
        out.push(`${c.nome}: errore (${e instanceof Error ? e.message : e})`);
      }
    }
    return out.join(" · ");
  });
}

export async function modificaCasella(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const pw = f.o(fd, "password");
    await db.update(s.casellePosta).set({
      nome: richiesto(f.o(fd, "nome"), "nome"), host: richiesto(f.o(fd, "host"), "server"), porta: f.n(fd, "porta") ?? 993,
      utente: richiesto(f.o(fd, "utente"), "utente"), cartella: f.o(fd, "cartella") ?? "INBOX", filtroMittenti: f.b(fd, "filtroMittenti"),
      ...(pw ? { passwordCifrata: cifra(pw) } : {}),
      ...(f.b(fd, "ricomincia") ? { ultimoUid: null } : {}),
    }).where(and(eq(s.casellePosta.id, f.s(fd, "id")), eq(s.casellePosta.workspaceId, ws)));
  });
}

export async function eliminaCasella(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.delete(s.casellePosta).where(and(eq(s.casellePosta.id, f.s(fd, "id")), eq(s.casellePosta.workspaceId, ws)));
    return "Casella rimossa. Le comunicazioni già importate restano.";
  });
}

export async function aggiungiParametro(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const r = await creaOAggiorna(db, s.parametriFiscali, ws, f.o(fd, "id"), {
      anno: richiesto(f.n(fd, "anno"), "anno"), comune: f.o(fd, "comune"),
      aliquotaImuPerMille: richiesto(f.d(fd, "aliquota"), "aliquota"), note: f.o(fd, "note"),
    });
    return esitoSalva(r, "Aliquota aggiunta.");
  });
}

export async function eliminaParametro(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.delete(s.parametriFiscali).where(and(eq(s.parametriFiscali.id, f.s(fd, "id")), eq(s.parametriFiscali.workspaceId, ws)));
    return "Eliminato.";
  });
}

export async function aggiungiUtente(fd: FormData) {
  return esegui(fd, async ({ db, ws, utente }) => {
    if (utente.ruolo !== "admin") throw new Error("Solo un amministratore può aggiungere utenti.");
    const pw = richiesto(f.o(fd, "password"), "password");
    if (pw.length < 8) throw new Error("La password deve avere almeno 8 caratteri.");
    await db.insert(s.utenti).values({
      workspaceId: ws, email: richiesto(f.o(fd, "email"), "email").toLowerCase(), nome: richiesto(f.o(fd, "nome"), "nome"),
      passwordHash: hashPassword(pw), ruolo: (f.o(fd, "ruolo") ?? "lettura") as "lettura",
    });
    return "Utente aggiunto.";
  });
}

export async function modificaUtente(fd: FormData) {
  return esegui(fd, async ({ db, ws, utente }) => {
    if (utente.ruolo !== "admin") throw new Error("Solo un amministratore può modificare gli utenti.");
    const id = f.s(fd, "id");
    const ruolo = f.o(fd, "ruolo") ?? "lettura";
    if (!["lettura", "commercialista", "editor", "admin"].includes(ruolo)) throw new Error("Ruolo non valido.");
    if (id === utente.id && ruolo !== "admin") throw new Error("Non puoi togliere a te stesso il ruolo di amministratore.");
    await creaOAggiorna(db, s.utenti, ws, id, { nome: richiesto(f.o(fd, "nome"), "nome"), email: richiesto(f.o(fd, "email"), "email").toLowerCase(), ruolo });
    return "Utente modificato.";
  });
}

export async function cambiaPassword(fd: FormData) {
  return esegui(fd, async ({ db, utente }) => {
    const pw = richiesto(f.o(fd, "password"), "password");
    if (pw.length < 8) throw new Error("La password deve avere almeno 8 caratteri.");
    if (pw !== f.o(fd, "conferma")) throw new Error("Le due password non coincidono.");
    await db.update(s.utenti).set({ passwordHash: hashPassword(pw) }).where(eq(s.utenti.id, utente.id));
    return "Password cambiata.";
  });
}

export async function eliminaUtente(fd: FormData) {
  return esegui(fd, async ({ db, ws, utente }) => {
    if (utente.ruolo !== "admin") throw new Error("Solo un amministratore può rimuovere utenti.");
    const id = f.s(fd, "id");
    if (id === utente.id) throw new Error("Non puoi rimuovere te stesso.");
    await db.delete(s.utenti).where(and(eq(s.utenti.id, id), eq(s.utenti.workspaceId, ws)));
    return "Utente rimosso.";
  });
}
