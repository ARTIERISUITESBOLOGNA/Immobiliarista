"use server";
import { chiudiScadenzePassate, messaggioPassate } from "@/lib/scadenze-passate";
import { and, eq, isNull } from "drizzle-orm";
import * as s from "@/db/schema";
import { f } from "@/lib/contesto";
import { esegui, richiesto } from "@/lib/azione";
import { nuovaVersione } from "@/lib/storico";
import { aggiungiGiorni } from "@/lib/date";

type Stato = (typeof s.STATI_IMMOBILE)[number];
type Diritto = (typeof s.DIRITTI)[number];
type Voce = (typeof s.VOCI_ACQUISTO)[number];

function datiCatasto(fd: FormData) {
  return {
    comuneCatastale: f.o(fd, "comuneCatastale"),
    sezione: f.o(fd, "sezione"),
    foglio: f.o(fd, "foglio"),
    particella: f.o(fd, "particella"),
    subalterno: f.o(fd, "subalterno"),
    categoria: richiesto(f.o(fd, "categoria"), "categoria catastale").toUpperCase().replace(/\s/g, ""),
    classe: f.o(fd, "classe"),
    consistenza: f.o(fd, "consistenza"),
    rendita: richiesto(f.d(fd, "rendita"), "rendita"),
    superficieCatastale: f.d(fd, "superficieCatastale"),
    causale: f.o(fd, "causale"),
  };
}

/** Righe di titolarità da un modulo con campi soggetto_1, diritto_1, percentuale_1, ... */
function righeQuote(fd: FormData) {
  const out: { soggettoId: string; diritto: Diritto; percentuale: number; abitazionePrincipale: boolean }[] = [];
  for (let i = 1; i <= 6; i++) {
    const soggettoId = f.o(fd, `soggetto_${i}`);
    if (!soggettoId) continue;
    out.push({
      soggettoId,
      diritto: (f.o(fd, `diritto_${i}`) ?? "proprieta") as Diritto,
      percentuale: richiesto(f.d(fd, `percentuale_${i}`), `percentuale riga ${i}`),
      abitazionePrincipale: f.b(fd, `ap_${i}`),
    });
  }
  if (!out.length) throw new Error("Indica almeno un titolare.");
  const piena = out.filter((q) => q.diritto === "proprieta").reduce((a, q) => a + q.percentuale, 0);
  const nuda = out.filter((q) => q.diritto === "nuda_proprieta").reduce((a, q) => a + q.percentuale, 0);
  if (Math.abs(piena + nuda - 100) > 0.01) throw new Error(`Le quote di proprietà e nuda proprietà sommano a ${piena + nuda}%, non a 100%.`);
  return out;
}

export async function creaImmobile(fd: FormData) {
  return esegui(fd, async ({ db, ws, oggi }) => {
    const acquisto = richiesto(f.o(fd, "dataAcquisto"), "data di acquisto");
    const quote = righeQuote(fd);
    const id = await db.transaction(async (tx) => {
      const [imm] = await tx.insert(s.immobili).values({
        workspaceId: ws, nome: richiesto(f.o(fd, "nome"), "nome"), indirizzo: richiesto(f.o(fd, "indirizzo"), "indirizzo"),
        comune: richiesto(f.o(fd, "comune"), "comune"), provincia: f.o(fd, "provincia"), cap: f.o(fd, "cap"),
        tipologia: f.o(fd, "tipologia"), superficieMq: f.d(fd, "superficieMq"), note: f.o(fd, "note"),
      }).returning();
      const [u] = await tx.insert(s.unita).values({ workspaceId: ws, immobileId: imm.id, etichetta: f.o(fd, "tipologia") ?? "Unità principale", scala: f.o(fd, "scala"), interno: f.o(fd, "interno") }).returning();
      await tx.insert(s.versioniCatastali).values({ workspaceId: ws, unitaId: u.id, ...datiCatasto(fd), causale: "Situazione all'acquisto", dal: acquisto });
      await tx.insert(s.quote).values(quote.map((q) => ({ workspaceId: ws, unitaId: u.id, ...q, causale: "Acquisto", dal: acquisto })));
      await tx.insert(s.statiImmobile).values({ workspaceId: ws, immobileId: imm.id, stato: (f.o(fd, "stato") ?? "sfitto") as Stato, dal: acquisto });
      const prezzo = f.d(fd, "prezzo");
      if (prezzo) {
        await tx.insert(s.costiAcquisto).values({ workspaceId: ws, immobileId: imm.id, voce: "prezzo", importo: prezzo, data: acquisto });
        await tx.insert(s.valutazioni).values({ workspaceId: ws, immobileId: imm.id, data: acquisto, fonte: "acquisto", valore: prezzo });
      }
      return imm.id;
    });
    const chiuse = f.b(fd, "passateGestite") ? await chiudiScadenzePassate(db, ws, oggi, (x) => x.chiave.startsWith("imu:")) : 0;
    return { vai: `/immobili/${id}`, msg: "Immobile creato." + messaggioPassate(chiuse) };
  });
}

export async function modificaImmobile(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.update(s.immobili).set({
      nome: richiesto(f.o(fd, "nome"), "nome"), indirizzo: richiesto(f.o(fd, "indirizzo"), "indirizzo"), comune: richiesto(f.o(fd, "comune"), "comune"),
      provincia: f.o(fd, "provincia"), cap: f.o(fd, "cap"), tipologia: f.o(fd, "tipologia"), superficieMq: f.d(fd, "superficieMq"),
      zonaOmi: f.o(fd, "zonaOmi"), note: f.o(fd, "note"),
    }).where(and(eq(s.immobili.id, f.s(fd, "id")), eq(s.immobili.workspaceId, ws)));
  });
}

export async function archiviaImmobile(fd: FormData) {
  return esegui(fd, async ({ db, ws, oggi }) => {
    const riattiva = f.b(fd, "riattiva");
    await db.update(s.immobili).set({ archiviatoIl: riattiva ? null : f.o(fd, "data") ?? oggi }).where(and(eq(s.immobili.id, f.s(fd, "id")), eq(s.immobili.workspaceId, ws)));
    return riattiva ? "Immobile riattivato." : "Immobile archiviato: resta nello storico e nei calcoli degli anni passati.";
  });
}

export async function cambiaStato(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const immobileId = f.s(fd, "immobileId");
    const r = await nuovaVersione(db, s.statiImmobile, eq(s.statiImmobile.immobileId, immobileId), ws, { immobileId, stato: f.s(fd, "stato") as Stato }, richiesto(f.o(fd, "dal"), "data"));
    return r === "corretta" ? "Stato corretto." : "Nuovo stato registrato; il precedente resta nello storico.";
  });
}

export async function nuovaVersioneCatasto(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const unitaId = f.s(fd, "unitaId");
    const r = await nuovaVersione(db, s.versioniCatastali, eq(s.versioniCatastali.unitaId, unitaId), ws, { unitaId, ...datiCatasto(fd) }, richiesto(f.o(fd, "dal"), "data"));
    return r === "corretta" ? "Dati catastali corretti." : "Variazione catastale registrata; i dati precedenti restano nello storico.";
  });
}

export async function nuovaUnita(fd: FormData) {
  return esegui(fd, async ({ db, ws, p }) => {
    const immobileId = f.s(fd, "immobileId");
    const dal = richiesto(f.o(fd, "dal"), "data");
    const quote = righeQuote(fd);
    await db.transaction(async (tx) => {
      const [u] = await tx.insert(s.unita).values({ workspaceId: ws, immobileId, etichetta: richiesto(f.o(fd, "etichetta"), "nome dell'unità"), scala: f.o(fd, "scala"), interno: f.o(fd, "interno") }).returning();
      await tx.insert(s.versioniCatastali).values({ workspaceId: ws, unitaId: u.id, ...datiCatasto(fd), dal });
      await tx.insert(s.quote).values(quote.map((q) => ({ workspaceId: ws, unitaId: u.id, ...q, causale: "Inserimento", dal })));
    });
    void p;
    return "Unità aggiunta.";
  });
}

export async function modificaUnita(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.update(s.unita).set({ etichetta: richiesto(f.o(fd, "etichetta"), "nome"), scala: f.o(fd, "scala"), interno: f.o(fd, "interno") }).where(and(eq(s.unita.id, f.s(fd, "id")), eq(s.unita.workspaceId, ws)));
  });
}

/** Nuova situazione di titolarità di un'unità da una data: chiude le quote aperte e inserisce le nuove. */
export async function cambiaTitolarita(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const unitaId = f.s(fd, "unitaId");
    const dal = richiesto(f.o(fd, "dal"), "data");
    const causale = f.o(fd, "causale");
    const quote = righeQuote(fd);
    await db.transaction(async (tx) => {
      const aperte = await tx.select().from(s.quote).where(and(eq(s.quote.workspaceId, ws), eq(s.quote.unitaId, unitaId), isNull(s.quote.al)));
      for (const q of aperte) {
        if (q.dal >= dal) await tx.delete(s.quote).where(eq(s.quote.id, q.id));
        else await tx.update(s.quote).set({ al: aggiungiGiorni(dal, -1) }).where(eq(s.quote.id, q.id));
      }
      await tx.insert(s.quote).values(quote.map((q) => ({ workspaceId: ws, unitaId, ...q, causale, dal })));
    });
    return "Nuova titolarità registrata; la precedente resta nello storico.";
  });
}

export async function aggiungiCosto(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.insert(s.costiAcquisto).values({
      workspaceId: ws, immobileId: f.s(fd, "immobileId"), voce: f.s(fd, "voce") as Voce, descrizione: f.o(fd, "descrizione"),
      importo: richiesto(f.d(fd, "importo"), "importo"), data: richiesto(f.o(fd, "data"), "data"), fornitore: f.o(fd, "fornitore"), soggettoId: f.o(fd, "soggettoId"),
    });
  });
}

export async function aggiungiManutenzione(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.insert(s.manutenzioni).values({
      workspaceId: ws, immobileId: f.s(fd, "immobileId"), data: richiesto(f.o(fd, "data"), "data"), descrizione: richiesto(f.o(fd, "descrizione"), "descrizione"),
      fornitore: f.o(fd, "fornitore"), importo: richiesto(f.d(fd, "importo"), "importo"), straordinaria: f.b(fd, "straordinaria"),
      aCarico: (f.o(fd, "aCarico") ?? "proprietario") as "proprietario", capitalizzata: f.b(fd, "capitalizzata"), bonus: f.o(fd, "bonus"),
      prossimaScadenza: f.o(fd, "prossimaScadenza"),
    });
  });
}

export async function aggiungiValutazione(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const immobileId = f.s(fd, "immobileId");
    const riferimento = f.b(fd, "riferimento");
    await db.transaction(async (tx) => {
      if (riferimento) await tx.update(s.valutazioni).set({ riferimento: false }).where(and(eq(s.valutazioni.workspaceId, ws), eq(s.valutazioni.immobileId, immobileId)));
      await tx.insert(s.valutazioni).values({
        workspaceId: ws, immobileId, data: richiesto(f.o(fd, "data"), "data"), fonte: (f.o(fd, "fonte") ?? "manuale") as "manuale",
        valore: richiesto(f.d(fd, "valore"), "valore"), valoreMin: f.d(fd, "valoreMin"), valoreMax: f.d(fd, "valoreMax"), riferimento, note: f.o(fd, "note"),
      });
    });
  });
}

export async function impostaRiferimento(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const id = f.s(fd, "id");
    const immobileId = f.s(fd, "immobileId");
    await db.update(s.valutazioni).set({ riferimento: false }).where(and(eq(s.valutazioni.workspaceId, ws), eq(s.valutazioni.immobileId, immobileId)));
    await db.update(s.valutazioni).set({ riferimento: true }).where(and(eq(s.valutazioni.workspaceId, ws), eq(s.valutazioni.id, id)));
    return "Valore di riferimento aggiornato.";
  });
}

export async function aggiungiMutuo(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.insert(s.mutui).values({
      workspaceId: ws, immobileId: f.s(fd, "immobileId"), soggettoId: f.o(fd, "soggettoId"), banca: richiesto(f.o(fd, "banca"), "banca"),
      importoIniziale: f.d(fd, "importoIniziale"), rataMensile: richiesto(f.d(fd, "rataMensile"), "rata"), giornoRata: f.n(fd, "giornoRata") ?? 1,
      dataInizio: richiesto(f.o(fd, "dataInizio"), "inizio"), dataFine: richiesto(f.o(fd, "dataFine"), "fine"),
    });
  });
}

const ELIMINABILI = { costo: s.costiAcquisto, manutenzione: s.manutenzioni, valutazione: s.valutazioni, mutuo: s.mutui } as const;

/** Elimina una registrazione errata (non uno stato storico: quelli si cambiano con una nuova versione). */
export async function elimina(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const t = ELIMINABILI[f.s(fd, "tipo") as keyof typeof ELIMINABILI];
    if (!t) throw new Error("Tipo non valido");
    await db.delete(t).where(and(eq(t.id, f.s(fd, "id")), eq(t.workspaceId, ws)));
    return "Eliminato.";
  });
}
