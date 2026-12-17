"use server";
import { chiudiScadenzePassate, messaggioPassate } from "@/lib/scadenze-passate";
import { and, eq, isNull } from "drizzle-orm";
import * as s from "@/db/schema";
import { f } from "@/lib/contesto";
import { esegui, richiesto } from "@/lib/azione";
import { nuovaVersione } from "@/lib/storico";
import { aggiungiGiorni } from "@/lib/date";
import { data } from "@/lib/formato";
import { eliminaPeriodo, inserisciPeriodo, modificaPeriodo } from "@/lib/periodi";
import { posizionaImmobile, posizionaMancanti } from "@/lib/geocodifica";
import { revalidatePath } from "next/cache";
import { richiediEditor } from "@/lib/auth";
import { creaOAggiorna, esitoSalva } from "@/lib/salva";
import { contesto } from "@/lib/contesto";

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
        tipologia: f.o(fd, "tipologia"), superficieMq: f.d(fd, "superficieMq"), note: f.o(fd, "note"), dataAcquisto: acquisto,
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
    const pos = await posizionaImmobile(db, ws, id);
    const notaPos = pos === "trovata" ? "" : " Posizione sulla mappa non trovata: puoi indicarla dalla pagina Mappa.";
    return { vai: `/immobili/${id}`, msg: "Immobile creato." + messaggioPassate(chiuse) + notaPos };
  });
}

export async function modificaImmobile(fd: FormData) {
  return esegui(fd, async ({ db, ws, p }) => {
    const id = f.s(fd, "id");
    const prima = p.immobili.find((i) => i.id === id);
    if (!prima) throw new Error("Immobile non trovato.");
    const indirizzo = richiesto(f.o(fd, "indirizzo"), "indirizzo");
    const comune = richiesto(f.o(fd, "comune"), "comune");
    const cap = f.o(fd, "cap");
    const acquisto = f.o(fd, "dataAcquisto");
    let nota = "";
    if (acquisto && acquisto !== prima.dataAcquisto) nota = await spostaDataAcquisto(db, ws, id, prima.dataAcquisto, acquisto);
    const nuovoIndirizzo = indirizzo !== prima.indirizzo || comune !== prima.comune || (cap ?? null) !== (prima.cap ?? null);
    await db.update(s.immobili).set({
      nome: richiesto(f.o(fd, "nome"), "nome"), indirizzo, comune,
      provincia: f.o(fd, "provincia"), cap, tipologia: f.o(fd, "tipologia"), superficieMq: f.d(fd, "superficieMq"),
      zonaOmi: f.o(fd, "zonaOmi"), note: f.o(fd, "note"), dataAcquisto: acquisto ?? prima.dataAcquisto,
      ...(nuovoIndirizzo ? { latitudine: null, longitudine: null, posizioneFonte: null } : {}),
    }).where(and(eq(s.immobili.id, id), eq(s.immobili.workspaceId, ws)));
    if (nuovoIndirizzo) {
      const pos = await posizionaImmobile(db, ws, id);
      if (pos !== "trovata") nota += " Nuovo indirizzo non trovato sulla mappa: indicalo dalla pagina Mappa.";
    }
    return "Dati salvati." + nota;
  });
}

/**
 * Cambia la data di acquisto: anche le prime situazioni (catasto, titolarità, stato, prezzo)
 * che iniziavano alla vecchia data vengono spostate alla nuova.
 */
async function spostaDataAcquisto(db: Parameters<typeof nuovaVersione>[0], ws: string, immobileId: string, vecchia: string | null, nuova: string): Promise<string> {
  if (!vecchia) return "";
  const unita = await db.select({ id: s.unita.id }).from(s.unita).where(and(eq(s.unita.immobileId, immobileId), eq(s.unita.workspaceId, ws)));
  const ids = unita.map((u) => u.id);
  const cat = (await db.select().from(s.versioniCatastali).where(eq(s.versioniCatastali.workspaceId, ws))).filter((v) => ids.includes(v.unitaId) && v.dal === vecchia);
  const quo = (await db.select().from(s.quote).where(eq(s.quote.workspaceId, ws))).filter((v) => ids.includes(v.unitaId) && v.dal === vecchia);
  const sta = (await db.select().from(s.statiImmobile).where(and(eq(s.statiImmobile.workspaceId, ws), eq(s.statiImmobile.immobileId, immobileId)))).filter((v) => v.dal === vecchia);
  const troppoTardi = [...cat, ...quo, ...sta].find((v) => v.al && nuova > v.al);
  if (troppoTardi) throw new Error(`La nuova data di acquisto è successiva a una variazione già registrata (fino al ${data(troppoTardi.al!)}). Correggi prima lo storico.`);
  await db.transaction(async (tx) => {
    for (const v of cat) await tx.update(s.versioniCatastali).set({ dal: nuova }).where(eq(s.versioniCatastali.id, v.id));
    for (const v of quo) await tx.update(s.quote).set({ dal: nuova }).where(eq(s.quote.id, v.id));
    for (const v of sta) await tx.update(s.statiImmobile).set({ dal: nuova }).where(eq(s.statiImmobile.id, v.id));
    await tx.update(s.costiAcquisto).set({ data: nuova }).where(and(eq(s.costiAcquisto.immobileId, immobileId), eq(s.costiAcquisto.data, vecchia)));
    await tx.update(s.valutazioni).set({ data: nuova }).where(and(eq(s.valutazioni.immobileId, immobileId), eq(s.valutazioni.fonte, "acquisto"), eq(s.valutazioni.data, vecchia)));
  });
  const n = cat.length + quo.length + sta.length;
  return n ? ` Data di acquisto aggiornata anche nello storico (${n} situazioni iniziali).` : "";
}

export async function archiviaImmobile(fd: FormData) {
  return esegui(fd, async ({ db, ws, oggi }) => {
    const riattiva = f.b(fd, "riattiva");
    await db.update(s.immobili).set({ archiviatoIl: riattiva ? null : f.o(fd, "data") ?? oggi }).where(and(eq(s.immobili.id, f.s(fd, "id")), eq(s.immobili.workspaceId, ws)));
    return riattiva ? "Immobile riattivato." : "Immobile archiviato: resta nello storico e nei calcoli degli anni passati.";
  });
}

const statoDa = (fd: FormData) => {
  const st = f.s(fd, "stato") as Stato;
  if (!s.STATI_IMMOBILE.includes(st)) throw new Error("Stato non valido.");
  return st;
};

export async function aggiungiPeriodo(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await inserisciPeriodo(db, ws, f.s(fd, "immobileId"), statoDa(fd), richiesto(f.o(fd, "dal"), "data di inizio"), f.o(fd, "al"));
    return "Periodo registrato.";
  });
}

export async function cambiaPeriodo(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await modificaPeriodo(db, ws, f.s(fd, "id"), statoDa(fd), richiesto(f.o(fd, "dal"), "data di inizio"), f.o(fd, "al"));
    return "Periodo modificato.";
  });
}

export async function togliPeriodo(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await eliminaPeriodo(db, ws, f.s(fd, "id"));
    return "Periodo eliminato.";
  });
}

/** Posizione spostata a mano sulla mappa (chiamata dalla pagina Mappa, senza ricaricare). */
export async function salvaPosizione(id: string, lat: number, lng: number): Promise<{ ok: boolean; errore?: string }> {
  try {
    await richiediEditor();
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { ok: false, errore: "Coordinate non valide." };
    const { db, ws } = await contesto();
    await db.update(s.immobili).set({ latitudine: lat, longitudine: lng, posizioneFonte: "manuale" }).where(and(eq(s.immobili.id, String(id)), eq(s.immobili.workspaceId, ws)));
    revalidatePath("/mappa");
    return { ok: true };
  } catch (e) {
    return { ok: false, errore: e instanceof Error ? e.message : "Errore" };
  }
}

export async function trovaPosizioni(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const e = await posizionaMancanti(db, ws, 30, f.b(fd, "ancheNonTrovati"));
    if (e.errori && !e.trovate) return { msg: "OpenStreetMap non raggiungibile: controlla la connessione e riprova.", avviso: true };
    const parti = [`Trovate ${e.trovate} posizioni.`];
    if (e.nonTrovate) parti.push(`${e.nonTrovate} indirizzi non trovati: posizionali a mano.`);
    if (e.errori) parti.push(`${e.errori} richieste non riuscite.`);
    if (e.restanti) parti.push(`Ne restano ${e.restanti}: premi di nuovo.`);
    return parti.join(" ");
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
    const r = await creaOAggiorna(db, s.costiAcquisto, ws, f.o(fd, "id"), {
      immobileId: f.s(fd, "immobileId"), voce: f.s(fd, "voce") as Voce, descrizione: f.o(fd, "descrizione"),
      importo: richiesto(f.d(fd, "importo"), "importo"), data: richiesto(f.o(fd, "data"), "data"), fornitore: f.o(fd, "fornitore"),
    });
    return esitoSalva(r, "Spesa aggiunta.");
  });
}

export async function aggiungiManutenzione(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const r = await creaOAggiorna(db, s.manutenzioni, ws, f.o(fd, "id"), {
      immobileId: f.s(fd, "immobileId"), data: richiesto(f.o(fd, "data"), "data"), descrizione: richiesto(f.o(fd, "descrizione"), "descrizione"),
      fornitore: f.o(fd, "fornitore"), importo: richiesto(f.d(fd, "importo"), "importo"), straordinaria: f.b(fd, "straordinaria"),
      aCarico: (f.o(fd, "aCarico") ?? "proprietario") as "proprietario", capitalizzata: f.b(fd, "capitalizzata"), bonus: f.o(fd, "bonus"),
      prossimaScadenza: f.o(fd, "prossimaScadenza"),
    });
    return esitoSalva(r, "Intervento aggiunto.");
  });
}

export async function aggiungiValutazione(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const immobileId = f.s(fd, "immobileId");
    const id = f.o(fd, "id");
    const valori = {
      immobileId, data: richiesto(f.o(fd, "data"), "data"), fonte: (f.o(fd, "fonte") ?? "manuale") as "manuale",
      valore: richiesto(f.d(fd, "valore"), "valore"), valoreMin: f.d(fd, "valoreMin"), valoreMax: f.d(fd, "valoreMax"), note: f.o(fd, "note"),
    };
    if (id) return esitoSalva(await creaOAggiorna(db, s.valutazioni, ws, id, valori));
    const riferimento = f.b(fd, "riferimento");
    await db.transaction(async (tx) => {
      if (riferimento) await tx.update(s.valutazioni).set({ riferimento: false }).where(and(eq(s.valutazioni.workspaceId, ws), eq(s.valutazioni.immobileId, immobileId)));
      await tx.insert(s.valutazioni).values({ workspaceId: ws, ...valori, riferimento });
    });
    return "Valutazione aggiunta.";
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
    const r = await creaOAggiorna(db, s.mutui, ws, f.o(fd, "id"), {
      immobileId: f.s(fd, "immobileId"), soggettoId: f.o(fd, "soggettoId"), banca: richiesto(f.o(fd, "banca"), "banca"),
      importoIniziale: f.d(fd, "importoIniziale"), rataMensile: richiesto(f.d(fd, "rataMensile"), "rata"), giornoRata: f.n(fd, "giornoRata") ?? 1,
      dataInizio: richiesto(f.o(fd, "dataInizio"), "inizio"), dataFine: richiesto(f.o(fd, "dataFine"), "fine"),
    });
    return esitoSalva(r, "Mutuo aggiunto.");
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
