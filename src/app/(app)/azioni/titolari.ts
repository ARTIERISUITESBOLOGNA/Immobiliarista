"use server";
import { and, eq } from "drizzle-orm";
import * as s from "@/db/schema";
import { f } from "@/lib/contesto";
import { esegui, richiesto } from "@/lib/azione";

export async function salvaSoggetto(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const valori = {
      tipo: (f.o(fd, "tipo") ?? "persona") as "persona" | "societa",
      nome: richiesto(f.o(fd, "nome"), "nome"),
      codiceFiscale: f.o(fd, "codiceFiscale")?.toUpperCase() ?? null,
      partitaIva: f.o(fd, "partitaIva"),
      regimeFiscale: f.o(fd, "regimeFiscale"),
      note: f.o(fd, "note"),
    };
    const id = f.o(fd, "id");
    if (id) await db.update(s.soggetti).set(valori).where(and(eq(s.soggetti.id, id), eq(s.soggetti.workspaceId, ws)));
    else await db.insert(s.soggetti).values({ workspaceId: ws, ...valori });
  });
}

export async function aggiungiAlias(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.insert(s.aliasSoggetti).values({ workspaceId: ws, soggettoId: f.s(fd, "soggettoId"), alias: richiesto(f.o(fd, "alias"), "nome alternativo") });
    return "Nome alternativo aggiunto: verrà riconosciuto nei riparti.";
  });
}

export async function eliminaAlias(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.delete(s.aliasSoggetti).where(and(eq(s.aliasSoggetti.id, f.s(fd, "id")), eq(s.aliasSoggetti.workspaceId, ws)));
    return "Rimosso.";
  });
}
