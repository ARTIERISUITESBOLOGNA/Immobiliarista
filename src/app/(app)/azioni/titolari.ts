"use server";
import { and, eq } from "drizzle-orm";
import * as s from "@/db/schema";
import { f } from "@/lib/contesto";
import { esegui, richiesto } from "@/lib/azione";
import { creaOAggiorna, esitoSalva } from "@/lib/salva";

export async function salvaSoggetto(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const valori = {
      tipo: (f.o(fd, "tipo") ?? "persona") as "persona" | "societa",
      nome: richiesto(f.o(fd, "nome"), "nome"),
      codiceFiscale: f.o(fd, "codiceFiscale")?.toUpperCase() ?? null,
      partitaIva: f.o(fd, "partitaIva"),
      regimeFiscale: f.o(fd, "regimeFiscale"),
      indirizzo: f.o(fd, "indirizzo"),
      pec: f.o(fd, "pec"),
      legaleRappresentante: f.o(fd, "legaleRappresentante"),
      note: f.o(fd, "note"),
    };
    const id = f.o(fd, "id");
    if (id) await db.update(s.soggetti).set(valori).where(and(eq(s.soggetti.id, id), eq(s.soggetti.workspaceId, ws)));
    else await db.insert(s.soggetti).values({ workspaceId: ws, ...valori });
  });
}

export async function aggiungiAlias(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const alias = richiesto(f.o(fd, "alias"), "nome alternativo");
    const r = await creaOAggiorna(db, s.aliasSoggetti, ws, f.o(fd, "id"), f.o(fd, "id") ? { alias } : { alias, soggettoId: f.s(fd, "soggettoId") });
    return esitoSalva(r, "Nome alternativo aggiunto: verrà riconosciuto nei riparti.");
  });
}

export async function eliminaAlias(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.delete(s.aliasSoggetti).where(and(eq(s.aliasSoggetti.id, f.s(fd, "id")), eq(s.aliasSoggetti.workspaceId, ws)));
    return "Rimosso.";
  });
}
