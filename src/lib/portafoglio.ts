/**
 * Carica in memoria tutti i dati di uno spazio di lavoro.
 * Un portafoglio privato ha decine di unità, non migliaia: calcolare in memoria
 * mantiene la logica semplice e testabile (vedi calcoli.ts).
 */
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import * as s from "@/db/schema";

type R<T extends { $inferSelect: unknown }> = T["$inferSelect"];

export type Portafoglio = {
  soggetti: R<typeof s.soggetti>[];
  alias: R<typeof s.aliasSoggetti>[];
  immobili: R<typeof s.immobili>[];
  stati: R<typeof s.statiImmobile>[];
  unita: R<typeof s.unita>[];
  catasto: R<typeof s.versioniCatastali>[];
  quote: R<typeof s.quote>[];
  mutui: R<typeof s.mutui>[];
  costi: R<typeof s.costiAcquisto>[];
  manutenzioni: R<typeof s.manutenzioni>[];
  valutazioni: R<typeof s.valutazioni>[];
  condomini: R<typeof s.condomini>[];
  unitaCondominio: R<typeof s.unitaCondominio>[];
  amministratori: R<typeof s.amministratori>[];
  rate: R<typeof s.rateCondominiali>[];
  esercizi: R<typeof s.esercizi>[];
  righe: R<typeof s.righeRiparto>[];
  voci: R<typeof s.vociRiparto>[];
  inquilini: R<typeof s.inquilini>[];
  /** Solo i contratti assegnati a un'unità: gli unici che entrano in calcoli, scadenze e schede. */
  contratti: Contratto[];
  contrattiInquilini: R<typeof s.contrattiInquilini>[];
  canoni: R<typeof s.versioniCanone>[];
  garanzie: R<typeof s.garanzie>[];
  note: R<typeof s.noteInquilini>[];
  prenotazioni: R<typeof s.prenotazioni>[];
  movimenti: R<typeof s.movimenti>[];
  scadenze: R<typeof s.scadenze>[];
  scadenzeChiuse: R<typeof s.scadenzeChiuse>[];
  parametri: R<typeof s.parametriFiscali>[];
  documenti: R<typeof s.documenti>[];
  comunicazioni: R<typeof s.comunicazioni>[];
  ordinamenti: R<typeof s.ordinamenti>[];
  /** Contratti importati senza immobile, con le loro persone, canoni e garanzie. */
  daAssegnare: {
    contratti: R<typeof s.contratti>[];
    persone: R<typeof s.contrattiInquilini>[];
    canoni: R<typeof s.versioniCanone>[];
    garanzie: R<typeof s.garanzie>[];
  };
};

export type Contratto = R<typeof s.contratti> & { unitaId: string };

export async function caricaPortafoglio(db: Db, workspaceId: string): Promise<Portafoglio> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const all = (t: any): Promise<any[]> => db.select().from(t).where(eq(t.workspaceId, workspaceId));
  const [
    soggetti, alias, immobili, stati, unita, catasto, quote, mutui, costi, manutenzioni, valutazioni,
    condomini, unitaCondominio, amministratori, rate, esercizi, righe, voci, inquilini, contratti,
    contrattiInquilini, canoni, garanzie, note, prenotazioni, movimenti, scadenze, scadenzeChiuse,
    parametri, documenti, comunicazioni, ordinamenti,
  ] = await Promise.all([
    all(s.soggetti), all(s.aliasSoggetti), all(s.immobili), all(s.statiImmobile), all(s.unita),
    all(s.versioniCatastali), all(s.quote), all(s.mutui), all(s.costiAcquisto), all(s.manutenzioni),
    all(s.valutazioni), all(s.condomini), all(s.unitaCondominio), all(s.amministratori),
    all(s.rateCondominiali), all(s.esercizi), all(s.righeRiparto), all(s.vociRiparto), all(s.inquilini),
    all(s.contratti), all(s.contrattiInquilini), all(s.versioniCanone), all(s.garanzie),
    all(s.noteInquilini), all(s.prenotazioni), all(s.movimenti), all(s.scadenze), all(s.scadenzeChiuse),
    all(s.parametriFiscali), all(s.documenti), all(s.comunicazioni), all(s.ordinamenti),
  ]);
  const tutti = contratti as R<typeof s.contratti>[];
  const sospesi = new Set(tutti.filter((c) => !c.unitaId).map((c) => c.id));
  const assegnato = (x: { contrattoId: string | null }) => !x.contrattoId || !sospesi.has(x.contrattoId);
  const daAssegnare = {
    contratti: tutti.filter((c) => !c.unitaId),
    persone: (contrattiInquilini as R<typeof s.contrattiInquilini>[]).filter((x) => !assegnato(x)),
    canoni: (canoni as R<typeof s.versioniCanone>[]).filter((x) => !assegnato(x)),
    garanzie: (garanzie as R<typeof s.garanzie>[]).filter((x) => !assegnato(x)),
  };
  return {
    daAssegnare,
    soggetti, alias, immobili, stati, unita, catasto, quote, mutui, costi, manutenzioni, valutazioni,
    condomini, unitaCondominio, amministratori, rate, esercizi, righe, voci, inquilini,
    contratti: tutti.filter((c): c is Contratto => !!c.unitaId),
    contrattiInquilini: contrattiInquilini.filter(assegnato),
    canoni: canoni.filter(assegnato),
    garanzie: garanzie.filter(assegnato),
    note, prenotazioni, movimenti, scadenze, scadenzeChiuse,
    parametri, documenti, comunicazioni, ordinamenti,
  };
}
