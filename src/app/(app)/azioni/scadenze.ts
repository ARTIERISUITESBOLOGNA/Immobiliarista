"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import * as s from "@/db/schema";
import { contesto, f } from "@/lib/contesto";
import { richiediEditor } from "@/lib/auth";
import { canoniMese, immobileDiUnita } from "@/lib/calcoli";
import { giornoNelMese } from "@/lib/date";
import { esegui, richiesto } from "@/lib/azione";
import { creaOAggiorna, esitoSalva } from "@/lib/salva";

/** Segna una scadenza come fatta. Canoni → registra l'incasso; rate → pagata; manuali → fatta. */
export async function segnaFatta(fd: FormData) {
  await richiediEditor();
  const { db, p, oggi, ws } = await contesto();
  const chiave = f.s(fd, "chiave");
  const quando = f.o(fd, "data") ?? oggi;
  const [tipo, id, periodo] = chiave.split(":");
  if (tipo === "canone") {
    const c = p.contratti.find((x) => x.id === id);
    if (!c) throw new Error("Contratto non trovato");
    const importo = f.d(fd, "importo") ?? canoniMese(p, c, periodo);
    await db.insert(s.movimenti).values({
      workspaceId: ws, data: quando, importo, direzione: "entrata", categoria: "Canoni", descrizione: `Canone ${periodo}`,
      immobileId: immobileDiUnita(p, c.unitaId)?.id ?? null, origineTipo: "canone", origineId: c.id, competenza: periodo,
    });
  } else if (tipo === "rata") {
    const r = p.rate.find((x) => x.id === id);
    if (!r) throw new Error("Rata non trovata");
    await db.update(s.rateCondominiali).set({ pagataIl: quando }).where(and(eq(s.rateCondominiali.id, id), eq(s.rateCondominiali.workspaceId, ws)));
    await db.insert(s.movimenti).values({
      workspaceId: ws, data: quando, importo: r.importo, direzione: "uscita", categoria: "Condominio", descrizione: r.descrizione,
      immobileId: r.unitaId ? immobileDiUnita(p, r.unitaId)?.id ?? null : null, origineTipo: "rata", origineId: r.id,
    });
  } else if (tipo === "manuale") {
    await db.update(s.scadenze).set({ fattaIl: quando }).where(and(eq(s.scadenze.id, id), eq(s.scadenze.workspaceId, ws)));
  } else {
    await db.insert(s.scadenzeChiuse).values({ workspaceId: ws, chiave, chiusaIl: quando }).onConflictDoNothing();
  }
  revalidatePath("/", "layout");
}

export async function riapri(fd: FormData) {
  await richiediEditor();
  const { db, ws } = await contesto();
  const chiave = f.s(fd, "chiave");
  const [tipo, id, periodo] = chiave.split(":");
  if (tipo === "canone") {
    await db.delete(s.movimenti).where(and(eq(s.movimenti.workspaceId, ws), eq(s.movimenti.origineTipo, "canone"), eq(s.movimenti.origineId, id), eq(s.movimenti.competenza, periodo)));
  } else if (tipo === "rata") {
    await db.update(s.rateCondominiali).set({ pagataIl: null }).where(and(eq(s.rateCondominiali.id, id), eq(s.rateCondominiali.workspaceId, ws)));
    await db.delete(s.movimenti).where(and(eq(s.movimenti.workspaceId, ws), eq(s.movimenti.origineTipo, "rata"), eq(s.movimenti.origineId, id)));
  } else if (tipo === "manuale") {
    await db.update(s.scadenze).set({ fattaIl: null }).where(and(eq(s.scadenze.id, id), eq(s.scadenze.workspaceId, ws)));
  }
  await db.delete(s.scadenzeChiuse).where(and(eq(s.scadenzeChiuse.workspaceId, ws), eq(s.scadenzeChiuse.chiave, chiave)));
  revalidatePath("/", "layout");
}

/** Crea o modifica (con id) una scadenza inserita a mano. */
export async function nuovaScadenza(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const r = await creaOAggiorna(db, s.scadenze, ws, f.o(fd, "id"), {
      data: richiesto(f.o(fd, "data"), "data"), titolo: richiesto(f.o(fd, "titolo"), "descrizione"), categoria: f.o(fd, "categoria") ?? "Altro",
      importo: f.d(fd, "importo"), immobileId: f.o(fd, "immobileId"), note: f.o(fd, "note"),
    });
    return esitoSalva(r, "Scadenza aggiunta.");
  });
}

export async function eliminaScadenza(fd: FormData) {
  await richiediEditor();
  const { db, ws } = await contesto();
  await db.delete(s.scadenze).where(and(eq(s.scadenze.id, f.s(fd, "id")), eq(s.scadenze.workspaceId, ws)));
  revalidatePath("/", "layout");
}

/** Usata per gli incassi del canone dalla scheda contratto: genera la data dal mese. */
export async function registraIncasso(fd: FormData) {
  const mese = f.s(fd, "mese");
  const giorno = Number(f.s(fd, "giorno") || "5");
  fd.set("chiave", `canone:${f.s(fd, "contrattoId")}:${mese}`);
  if (!fd.get("data")) fd.set("data", giornoNelMese(mese, giorno));
  return segnaFatta(fd);
}
