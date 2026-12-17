import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import type { Portafoglio } from "@/lib/portafoglio";
import { amministratoreAl, quoteAl } from "@/lib/calcoli";
import { aggiungiGiorni } from "@/lib/date";
import { nuovaVersione } from "@/lib/storico";
import { data, et, euroC, numero } from "@/lib/formato";
import { chiaveColonna, leggiCsv, leggiData, leggiNumero, norm, Riga } from "./csv";
import { MODELLI, type IdModello } from "./modelli";

/**
 * Importazione da CSV in due tempi: `analizza` legge il file, lo confronta con i dati esistenti e
 * prepara un piano (anteprima); `applica` esegue il piano in un'unica transazione con le scelte
 * dell'utente sui conflitti (salta, aggiorna, crea comunque).
 */

export type Scelta = "salta" | "aggiorna" | "crea";

export type Elemento = {
  chiave: string;
  righe: number[];
  titolo: string;
  /** Cosa verrebbe creato. */
  dettagli: string[];
  /** Se c'è già: descrizione dell'esistente. */
  conflitto: string | null;
  /** Cosa farebbe "Aggiorna". */
  seAggiorna: string[];
  /** Perché "Aggiorna" non è possibile (null = possibile). */
  aggiornaNo: string | null;
  avvisi: string[];
  errori: string[];
  /** Contratti: l'immobile si sceglie nell'anteprima; qui l'unità proposta dal CSV (null = nessuna). */
  unita?: { proposta: string | null };
};

export type Analisi = {
  modello: IdModello; elementi: Elemento[]; errori: string[]; avvisi: string[];
  /** Contratti: unità tra cui scegliere nel menu (id, nome). */
  opzioniUnita?: [string, string][];
};

/** Scelte fatte nell'anteprima oltre a salta/aggiorna/crea: unità per elemento ("" = da assegnare dopo). */
export type SceltaUnita = Record<string, string>;

export type Esito = { geocodifica: string[]; nuoviImmobili: number; nuoviContratti: string[]; unita: SceltaUnita };
type Operazione = (db: Db, esito: Esito) => Promise<void>;
export type Piano = { el: Elemento; crea: Operazione; aggiorna: Operazione | null };

type Ctx = { p: Portafoglio; ws: string; oggi: string };
type Immobile = Portafoglio["immobili"][number];

const STATI = {
  locato: ["affittato", "locazione", "lungo termine", "in affitto"],
  breve: ["affitto breve", "breve termine", "turistico", "short"],
  sfitto: ["vuoto", "libero", "non locato"],
  uso_proprio: ["proprio", "abitazione propria"],
  ristrutturazione: ["in ristrutturazione", "lavori"],
} satisfies Record<(typeof s.STATI_IMMOBILE)[number], string[]>;

const DIRITTI = {
  proprieta: ["piena proprieta"],
  nuda_proprieta: [],
  usufrutto: [],
  abitazione: ["diritto di abitazione"],
} satisfies Record<(typeof s.DIRITTI)[number], string[]>;

const TIPI_RATA = { ordinaria: [], straordinaria: [], conguaglio: [] } satisfies Record<string, string[]>;
const TIPI_ESERCIZIO = { preventivo: [], consuntivo: [] } satisfies Record<string, string[]>;

// ------------------------------------------------------------------ Ingresso

export function analizza(modello: IdModello, testo: string, c: Ctx): { analisi: Analisi; piani: Piano[] } {
  const m = MODELLI[modello];
  const errori: string[] = [];
  const avvisi: string[] = [];
  const vuota = (): { analisi: Analisi; piani: Piano[] } => ({ analisi: { modello, elementi: [], errori, avvisi }, piani: [] });
  const tabella = leggiCsv(testo);
  if (tabella.length < 2) {
    errori.push("Il file non contiene righe di dati: servono l'intestazione e almeno una riga.");
    return vuota();
  }
  const intest = tabella[0].map(chiaveColonna);
  const note = new Set(m.colonne.map((x) => x.nome));
  const ignorate = tabella[0].filter((_, i) => intest[i] && !note.has(intest[i]));
  if (ignorate.length) avvisi.push(`Colonne non riconosciute, ignorate: ${ignorate.join(", ")}.`);
  const doppie = intest.filter((k, i) => k && intest.indexOf(k) !== i);
  if (doppie.length) errori.push(`Colonne ripetute: ${[...new Set(doppie)].join(", ")}.`);
  const mancanti = m.colonne.filter((x) => x.obbligatoria && !intest.includes(x.nome)).map((x) => x.nome);
  if (mancanti.length) errori.push(`Mancano le colonne obbligatorie: ${mancanti.join(", ")}. Scarica il modello per l'intestazione esatta.`);
  if (errori.length) return vuota();
  const righe = tabella.slice(1).map((r, i) => {
    const v: Record<string, string> = {};
    intest.forEach((k, j) => {
      if (note.has(k)) v[k] = r[j] ?? "";
    });
    const riga = new Riga(i + 2, v);
    if (r.slice(intest.length).some((x) => x)) riga.errori.push("ci sono più valori che colonne (separatore o virgolette sbagliati?)");
    return riga;
  });
  const piani = ANALIZZATORI[modello](c, righe);
  const analisi: Analisi = { modello, elementi: piani.map((x) => x.el), errori, avvisi };
  if (modello === "contratti") analisi.opzioniUnita = opzioniUnita(c.p);
  return { analisi, piani };
}

export async function applica(db: Db, piani: Piano[], scelte: Record<string, Scelta>, unita: SceltaUnita = {}) {
  const conta = { creati: 0, aggiornati: 0, saltati: 0 };
  const esito: Esito = { geocodifica: [], nuoviImmobili: 0, nuoviContratti: [], unita };
  await db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    for (const { el, crea, aggiorna } of piani) {
      const scelta = el.conflitto ? scelte[el.chiave] : "crea";
      if (scelta === "salta") conta.saltati++;
      else if (scelta === "aggiorna" && aggiorna) {
        await aggiorna(t, esito);
        conta.aggiornati++;
      } else if (scelta === "crea") {
        await crea(t, esito);
        conta.creati++;
      } else throw new Error(`Scelta mancante per «${el.titolo}».`);
    }
  });
  return { ...conta, esito };
}

const ANALIZZATORI: Record<IdModello, (c: Ctx, righe: Riga[]) => Piano[]> = {
  immobili: analizzaImmobili,
  condomini: analizzaCondomini,
  rate: analizzaRate,
  riparti: analizzaRiparti,
  inquilini: analizzaInquilini,
  contratti: analizzaContratti,
};

// ------------------------------------------------------------------ Utilità

function elemento(chiave: string, titolo: string, righe: Riga[]): Elemento {
  return { chiave, righe: righe.map((r) => r.n), titolo, dettagli: [], conflitto: null, seAggiorna: [], aggiornaNo: null, avvisi: [], errori: [] };
}

/** Riporta sull'elemento errori e avvisi delle sue righe (da chiamare a fine analisi). */
function chiudi(el: Elemento, righe: Riga[]): Elemento {
  const piu = righe.length > 1;
  for (const r of righe) {
    el.errori.push(...r.errori.map((e) => (piu ? `Riga ${r.n}: ${e}` : e)));
    el.avvisi.push(...r.avvisi.map((e) => (piu ? `Riga ${r.n}: ${e}` : e)));
  }
  el.errori = [...new Set(el.errori)];
  el.avvisi = [...new Set(el.avvisi)];
  return el;
}

function raggruppa(righe: Riga[], chiave: (r: Riga) => string): Map<string, Riga[]> {
  const g = new Map<string, Riga[]>();
  for (const r of righe) {
    const k = chiave(r) || `#riga${r.n}`;
    g.set(k, [...(g.get(k) ?? []), r]);
  }
  return g;
}

function trovaImmobile(p: Portafoglio, nome: string): { imm?: Immobile; errore?: string } {
  const c = p.immobili.filter((i) => norm(i.nome) === norm(nome));
  if (c.length <= 1) return { imm: c[0] };
  const attivi = c.filter((i) => !i.archiviatoIl);
  if (attivi.length === 1) return { imm: attivi[0] };
  return { errore: `ci sono più immobili chiamati «${nome}» nell'app: rinominane uno` };
}

/** Unità indicata da «immobile» + «unita» (unita facoltativa se l'immobile ne ha una sola). */
function trovaUnita(p: Portafoglio, r: Riga, obbligatoria: boolean): string | null {
  const nome = obbligatoria ? r.req("immobile") : r.s("immobile");
  const etichetta = r.s("unita");
  if (!nome) {
    if (etichetta) r.errori.push("«unita» indicata senza «immobile»");
    return null;
  }
  const { imm, errore } = trovaImmobile(p, nome);
  if (errore) r.errori.push(errore);
  if (!imm) {
    if (!errore) r.errori.push(`immobile «${nome}» non trovato nell'app`);
    return null;
  }
  const us = p.unita.filter((u) => u.immobileId === imm.id);
  const elenco = us.map((x) => x.etichetta).join(", ");
  if (etichetta) {
    const u = us.filter((x) => norm(x.etichetta) === norm(etichetta));
    if (u.length === 1) return u[0].id;
    r.errori.push(u.length ? `in «${imm.nome}» ci sono più unità «${etichetta}»` : `unità «${etichetta}» non trovata in «${imm.nome}» (unità: ${elenco})`);
    return null;
  }
  if (us.length === 1) return us[0].id;
  r.errori.push(`«${imm.nome}» ha più unità: indica la colonna «unita» (${elenco})`);
  return null;
}

function nomeUnita(p: Portafoglio, unitaId: string): string {
  const u = p.unita.find((x) => x.id === unitaId);
  const i = u && p.immobili.find((x) => x.id === u.immobileId);
  return `${i?.nome ?? "?"} · ${u?.etichetta ?? "?"}`;
}

function soloCodice(x: string | null | undefined) {
  return (x ?? "").replace(/\s/g, "").toUpperCase();
}

function trovaCondominio(p: Portafoglio, nome: string | null, cf: string | null) {
  if (cf) {
    const c = p.condomini.filter((x) => soloCodice(x.codiceFiscale) === soloCodice(cf));
    if (c.length === 1) return { cond: c[0] };
  }
  const c = p.condomini.filter((x) => norm(x.nome) === norm(nome));
  if (c.length > 1) return { errore: `ci sono più condomini chiamati «${nome}» nell'app: rinominane uno` };
  return { cond: c[0] };
}

type Soggetto = Portafoglio["soggetti"][number];

function trovaTitolare(p: Portafoglio, testo: string): Soggetto | "ambiguo" | null {
  const codice = soloCodice(testo);
  const perCodice = p.soggetti.filter((x) => [x.codiceFiscale, x.partitaIva].some((c) => c && soloCodice(c) === codice));
  if (perCodice.length === 1) return perCodice[0];
  const n = norm(testo);
  const perNome = p.soggetti.filter((x) => norm(x.nome) === n);
  if (perNome.length === 1) return perNome[0];
  if (perNome.length > 1) return "ambiguo";
  const perAlias = [...new Set(p.alias.filter((a) => norm(a.alias) === n).map((a) => a.soggettoId))];
  if (perAlias.length === 1) return p.soggetti.find((x) => x.id === perAlias[0]) ?? null;
  return perAlias.length > 1 ? "ambiguo" : null;
}

const diverso = (a: unknown, b: unknown) => (a ?? null) !== (b ?? null);

/** Valore di una riga successiva uguale (o vuoto) rispetto alla prima: confronta date e numeri per valore. */
function stessoValore(v: string | null, rif: string | null): boolean {
  if (!v || !rif || norm(v) === norm(rif)) return true;
  const d1 = leggiData(v);
  if (d1 && d1 === leggiData(rif)) return true;
  const n1 = leggiNumero(v, true);
  return n1 !== null && n1 === leggiNumero(rif, true);
}

const NOMI_CAMPI: Record<string, string> = {
  comuneCatastale: "comune catastale", sezione: "sezione", foglio: "foglio", particella: "particella", subalterno: "subalterno", categoria: "categoria",
  classe: "classe", consistenza: "consistenza", rendita: "rendita", superficieCatastale: "superficie catastale", codiceFiscale: "codice fiscale",
  indirizzo: "indirizzo", note: "note", nome: "nome", email: "email", pec: "PEC", telefono: "telefono", iban: "IBAN", tipo: "tipo", importo: "importo",
  pagataIl: "pagata il", quotaInquilino: "quota inquilino",
  partitaIva: "partita IVA", nascita: "nascita", residenza: "residenza", legaleRappresentante: "legale rappresentante",
  profilo: "profilo", dataInizio: "inizio", dataFine: "fine", regime: "regime", aliquotaCedolare: "aliquota cedolare", istat: "ISTAT",
  istatPercentuale: "% ISTAT", giornoPagamento: "giorno di pagamento", estremiRegistrazione: "registrazione", dataRegistrazione: "data registrazione", cin: "CIN",
};
const nc = (k: string) => NOMI_CAMPI[k] ?? k;

// ------------------------------------------------------------------ Immobili

type Catasto = {
  comuneCatastale: string | null; sezione: string | null; foglio: string | null; particella: string | null; subalterno: string | null;
  categoria: string; classe: string | null; consistenza: string | null; rendita: number; superficieCatastale: number | null;
};
type QuotaCsv = { soggettoId: string; nome: string; diritto: (typeof s.DIRITTI)[number]; percentuale: number; abitazionePrincipale: boolean };
type UnitaCsv = { r: Riga; etichetta: string; etichettaIndicata: boolean; scala: string | null; interno: string | null; cat: Catasto; catastoDal: string | null; quoteDal: string | null; quote: QuotaCsv[] | null };

const CAMPI_CATASTO = ["comuneCatastale", "sezione", "foglio", "particella", "subalterno", "categoria", "classe", "consistenza", "rendita", "superficieCatastale"] as const;

function descriviCatasto(c: Catasto) {
  const id = c.foglio ? ` · Fg. ${c.foglio} Part. ${c.particella ?? "?"}${c.subalterno ? ` Sub. ${c.subalterno}` : ""}` : "";
  return `${c.categoria} · rendita ${euroC(c.rendita)}${id}`;
}

function descriviQuote(q: QuotaCsv[] | null) {
  if (!q) return "titolarità da inserire a mano";
  return q.map((x) => `${x.nome} ${numero(x.percentuale)}%${x.diritto === "proprieta" ? "" : ` ${et(x.diritto).toLowerCase()}`}${x.abitazionePrincipale ? " (ab. principale)" : ""}`).join(", ");
}

function leggiUnitaCsv(p: Portafoglio, r: Riga, tipologia: string | null): UnitaCsv {
  const grezza = r.req("categoria");
  let categoria = grezza?.toUpperCase().replace(/\s/g, "") ?? "";
  const mm = /^([A-F])\/?(\d{1,2})$/.exec(categoria);
  if (mm) categoria = `${mm[1]}/${Number(mm[2])}`;
  else if (categoria) r.avvisi.push(`categoria catastale «${grezza}» insolita: controlla`);
  const cat: Catasto = {
    comuneCatastale: r.s("comune_catastale")?.toUpperCase() ?? null, sezione: r.s("sezione"), foglio: r.s("foglio"), particella: r.s("particella"), subalterno: r.s("subalterno"),
    categoria, classe: r.s("classe"), consistenza: r.s("consistenza"), rendita: r.num("rendita", { obbligatorio: true, euro: true }) ?? 0, superficieCatastale: r.num("superficie_catastale"),
  };
  const indicati = [1, 2, 3, 4].filter((i) => r.s(`titolare_${i}`));
  const trovati: QuotaCsv[] = [];
  const nonTrovati: string[] = [];
  for (const i of [1, 2, 3, 4]) {
    const t = r.s(`titolare_${i}`);
    if (!t) {
      if (r.s(`quota_${i}`)) r.errori.push(`«quota_${i}» senza «titolare_${i}»`);
      continue;
    }
    const diritto = r.scelta(`diritto_${i}`, DIRITTI, "proprieta")!;
    let quota = r.perc(`quota_${i}`);
    if (quota === null && indicati.length === 1) quota = 100;
    else if (quota === null) r.errori.push(`manca «quota_${i}»`);
    const ap = r.bool(`abitazione_principale_${i}`);
    const sog = trovaTitolare(p, t);
    if (sog === "ambiguo") r.errori.push(`più titolari corrispondono a «${t}»: usa il codice fiscale`);
    else if (!sog) nonTrovati.push(t);
    else trovati.push({ soggettoId: sog.id, nome: sog.nome, diritto, percentuale: quota ?? 0, abitazionePrincipale: ap });
  }
  let quote: QuotaCsv[] | null = null;
  if (!indicati.length) r.avvisi.push("nessun titolare indicato: la titolarità va inserita a mano dopo l'importazione");
  else if (nonTrovati.length) r.avvisi.push(`titolari non presenti nell'app: ${nonTrovati.join(", ")}. L'unità viene importata senza quote: inseriscile a mano dopo (prima in Titolari, poi nella scheda dell'immobile)`);
  else {
    const somma = trovati.filter((q) => q.diritto === "proprieta" || q.diritto === "nuda_proprieta").reduce((a, q) => a + q.percentuale, 0);
    const doppi = trovati.filter((q, i) => trovati.findIndex((x) => x.soggettoId === q.soggettoId && x.diritto === q.diritto) !== i);
    if (doppi.length) r.errori.push(`titolare ripetuto: ${doppi.map((d) => d.nome).join(", ")}`);
    else if (Math.abs(somma - 100) > 0.01) r.errori.push(`le quote di proprietà e nuda proprietà sommano a ${numero(somma)}%, non a 100%`);
    else quote = trovati;
  }
  const etichetta = r.s("unita");
  return { r, etichetta: etichetta ?? tipologia ?? "Unità principale", etichettaIndicata: !!etichetta, scala: r.s("scala"), interno: r.s("interno"), cat, catastoDal: r.data("catasto_dal"), quoteDal: r.data("quote_dal"), quote };
}

function unitaPerCatasto(p: Portafoglio, c: Catasto): string | null {
  if (!c.foglio || !c.particella) return null;
  const v = p.catasto.find(
    (v) => !v.al && norm(v.foglio) === norm(c.foglio) && norm(v.particella) === norm(c.particella) && norm(v.subalterno) === norm(c.subalterno) && norm(v.sezione) === norm(c.sezione)
      && (!v.comuneCatastale || !c.comuneCatastale || norm(v.comuneCatastale) === norm(c.comuneCatastale)),
  );
  return v?.unitaId ?? null;
}

const COLONNE_IMMOBILE = ["indirizzo", "comune", "provincia", "cap", "tipologia", "superficie_mq", "data_acquisto", "stato", "prezzo_acquisto", "note_immobile"];

function analizzaImmobili(c: Ctx, righe: Riga[]): Piano[] {
  const { p } = c;
  const gruppi = raggruppa(righe, (r) => norm(r.s("immobile")));
  const visti = new Map<string, number>();
  return [...gruppi.entries()].map(([k, rs]) => {
    const r0 = rs[0];
    const anag = {
      nome: r0.req("immobile") ?? "", indirizzo: r0.req("indirizzo") ?? "", comune: r0.req("comune") ?? "",
      provincia: r0.s("provincia")?.toUpperCase() ?? null, cap: r0.s("cap"), tipologia: r0.s("tipologia"), superficieMq: r0.num("superficie_mq"), note: r0.s("note_immobile"),
    };
    const acquisto = r0.data("data_acquisto", true) ?? "";
    const stato = r0.scelta("stato", STATI);
    const prezzo = r0.num("prezzo_acquisto", { euro: true });
    for (const r of rs.slice(1)) {
      for (const col of COLONNE_IMMOBILE) {
        if (!stessoValore(r.s(col), r0.s(col))) r.avvisi.push(`«${col}» diverso dalla riga ${r0.n} dello stesso immobile: vale quello della riga ${r0.n}`);
      }
    }
    const unita = rs.map((r) => leggiUnitaCsv(p, r, anag.tipologia));
    for (const u of unita) {
      if (!u.cat.foglio) continue;
      const id = [u.cat.comuneCatastale, u.cat.sezione, u.cat.foglio, u.cat.particella, u.cat.subalterno].map(norm).join("|");
      if (visti.has(id)) u.r.errori.push(`stessi dati catastali della riga ${visti.get(id)}`);
      else visti.set(id, u.r.n);
    }
    const el = elemento(`imm:${k}`, anag.nome || `Riga ${r0.n}`, rs);
    el.dettagli.push(`${anag.indirizzo}, ${anag.comune}${anag.provincia ? ` (${anag.provincia})` : ""} · acquisto ${data(acquisto)}${stato ? ` · ${et(stato)}` : ""}${prezzo ? ` · prezzo ${euroC(prezzo)}` : ""}`);
    if (!stato) el.avvisi.push("stato non indicato: aggiungilo poi nei Periodi della scheda");
    for (const u of unita) el.dettagli.push(`${u.etichetta}: ${descriviCatasto(u.cat)} · ${descriviQuote(u.quote)}`);

    const crea: Operazione = async (db, esito) => {
      const [imm] = await db.insert(s.immobili).values({ workspaceId: c.ws, ...anag, dataAcquisto: acquisto }).returning();
      for (const u of unita) await inserisciUnita(db, c.ws, imm.id, u, acquisto);
      if (stato) await db.insert(s.statiImmobile).values({ workspaceId: c.ws, immobileId: imm.id, stato, dal: acquisto });
      if (prezzo) {
        await db.insert(s.costiAcquisto).values({ workspaceId: c.ws, immobileId: imm.id, voce: "prezzo", importo: prezzo, data: acquisto });
        await db.insert(s.valutazioni).values({ workspaceId: c.ws, immobileId: imm.id, data: acquisto, fonte: "acquisto", valore: prezzo });
      }
      esito.nuoviImmobili++;
      esito.geocodifica.push(imm.id);
    };

    // Confronto con l'esistente: stesso nome oppure stesse unità catastali.
    const { imm: perNome, errore } = trovaImmobile(p, anag.nome);
    if (errore) r0.errori.push(errore);
    const giaPresenti = unita.map((u) => unitaPerCatasto(p, u.cat));
    const immDi = (unitaId: string | null) => (unitaId ? p.unita.find((x) => x.id === unitaId)?.immobileId ?? null : null);
    const target = perNome ?? p.immobili.find((i) => i.id === giaPresenti.map(immDi).find(Boolean));
    let aggiorna: Operazione | null = null;
    if (target) {
      unita.forEach((u, i) => {
        const altro = immDi(giaPresenti[i]);
        if (altro && altro !== target.id) u.r.errori.push(`unità con questi dati catastali già registrata in «${p.immobili.find((x) => x.id === altro)?.nome}»`);
      });
      const usTarget = p.unita.filter((u) => u.immobileId === target.id);
      const abbinate = unita.map((u, i) => giaPresenti[i] ?? usTarget.find((x) => norm(x.etichetta) === norm(u.etichetta))?.id ?? (usTarget.length === 1 && unita.length === 1 ? usTarget[0].id : null));
      abbinate.forEach((id, i) => {
        if (id && abbinate.indexOf(id) !== i) unita[i].r.errori.push(`corrisponde alla stessa unità della riga ${unita[abbinate.indexOf(id)].r.n}`);
      });
      const coincide = giaPresenti.filter(Boolean).length;
      el.conflitto = `Esiste già «${target.nome}»${perNome ? "" : " (stessi dati catastali)"} con ${usTarget.length} unità${coincide ? `, di cui ${coincide} con gli stessi dati catastali` : ""}${target.archiviatoIl ? " (archiviato)" : ""}.`;
      ({ aggiorna } = pianoAggiornaImmobile(c, el, target, anag, acquisto, stato, prezzo, unita, abbinate));
    }
    chiudi(el, rs);
    return { el, crea, aggiorna };
  });
}

async function inserisciUnita(db: Db, ws: string, immobileId: string, u: UnitaCsv, acquisto: string) {
  const [un] = await db.insert(s.unita).values({ workspaceId: ws, immobileId, etichetta: u.etichetta, scala: u.scala, interno: u.interno }).returning();
  const dalCatasto = u.catastoDal ?? acquisto;
  await db.insert(s.versioniCatastali).values({ workspaceId: ws, unitaId: un.id, ...u.cat, causale: dalCatasto === acquisto ? "Situazione all'acquisto" : "Importato da CSV", dal: dalCatasto });
  if (u.quote) {
    const dal = u.quoteDal ?? acquisto;
    await db.insert(s.quote).values(u.quote.map((q) => ({ workspaceId: ws, unitaId: un.id, soggettoId: q.soggettoId, diritto: q.diritto, percentuale: q.percentuale, abitazionePrincipale: q.abitazionePrincipale, causale: dal === acquisto ? "Acquisto" : "Importato da CSV", dal })));
  }
}

function pianoAggiornaImmobile(
  c: Ctx, el: Elemento, target: Immobile, anag: Record<string, string | number | null>, acquisto: string,
  stato: (typeof s.STATI_IMMOBILE)[number] | null, prezzo: number | null, unita: UnitaCsv[], abbinate: (string | null)[],
): { aggiorna: Operazione | null } {
  const { p, ws } = c;
  const nuovi = Object.fromEntries(Object.entries(anag).filter(([, v]) => v !== null && v !== ""));
  const cambi = Object.entries(nuovi).filter(([k, v]) => diverso((target as Record<string, unknown>)[k], v));
  const nomiCampi: Record<string, string> = { nome: "nome", indirizzo: "indirizzo", comune: "comune", provincia: "provincia", cap: "CAP", tipologia: "tipologia", superficieMq: "superficie", note: "note" };
  el.seAggiorna.push(cambi.length ? `Anagrafica: ${cambi.map(([k, v]) => `${nomiCampi[k] ?? k} «${(target as Record<string, unknown>)[k] ?? "–"}» → «${v}»`).join("; ")}` : "Anagrafica invariata");
  const nuovoIndirizzo = cambi.some(([k]) => k === "indirizzo" || k === "comune" || k === "cap");
  const dataDaUsare = target.dataAcquisto ?? acquisto;
  if (acquisto && target.dataAcquisto && acquisto !== target.dataAcquisto) el.seAggiorna.push(`Data di acquisto diversa (in app ${data(target.dataAcquisto)}): non viene cambiata, modificala dalla scheda se serve`);
  const statiTarget = p.stati.filter((x) => x.immobileId === target.id);
  const aggiungiStato = !!stato && !statiTarget.length;
  if (aggiungiStato) el.seAggiorna.push(`Stato: ${et(stato)} dal ${data(dataDaUsare)}`);
  else if (stato && !statiTarget.some((x) => !x.al && x.stato === stato)) el.seAggiorna.push(`Stato diverso da quello in app: non viene cambiato, usa i Periodi nella scheda`);
  const costoPrezzo = p.costi.find((x) => x.immobileId === target.id && x.voce === "prezzo");
  const aggiungiPrezzo = !!prezzo && !costoPrezzo;
  if (aggiungiPrezzo) el.seAggiorna.push(`Prezzo di acquisto: ${euroC(prezzo)}`);
  else if (prezzo && costoPrezzo && costoPrezzo.importo !== prezzo) el.seAggiorna.push(`Prezzo diverso da quello in app (${euroC(costoPrezzo.importo)}): non viene cambiato`);

  type PassoUnita = (db: Db) => Promise<void>;
  const passi: PassoUnita[] = [];
  const impedimenti: string[] = [];
  unita.forEach((u, i) => {
    const id = abbinate[i];
    if (!id) {
      el.seAggiorna.push(`${u.etichetta}: nuova unità (${descriviCatasto(u.cat)} · ${descriviQuote(u.quote)})`);
      passi.push((db) => inserisciUnita(db, ws, target.id, u, dataDaUsare));
      return;
    }
    const esistente = p.unita.find((x) => x.id === id)!;
    const testo: string[] = [];
    const setUnita = {
      ...(u.etichettaIndicata && u.etichetta !== esistente.etichetta ? { etichetta: u.etichetta } : {}),
      ...(u.scala && u.scala !== esistente.scala ? { scala: u.scala } : {}),
      ...(u.interno && u.interno !== esistente.interno ? { interno: u.interno } : {}),
    };
    if (Object.keys(setUnita).length) {
      testo.push("nome/scala/interno aggiornati");
      passi.push(async (db) => void (await db.update(s.unita).set(setUnita).where(eq(s.unita.id, id))));
    }
    // Catasto: i campi vuoti nel CSV mantengono il valore in app.
    const aperta = p.catasto.find((v) => v.unitaId === id && !v.al);
    const unito = { ...u.cat } as Record<string, unknown>;
    if (aperta) for (const k of CAMPI_CATASTO) if (unito[k] === null) unito[k] = aperta[k];
    const cambiCat = aperta ? CAMPI_CATASTO.filter((k) => diverso(aperta[k], unito[k])) : CAMPI_CATASTO;
    if (!aperta) {
      testo.push(`catasto: ${descriviCatasto(u.cat)}`);
      passi.push(async (db) => void (await db.insert(s.versioniCatastali).values({ workspaceId: ws, unitaId: id, ...u.cat, causale: "Importato da CSV", dal: u.catastoDal ?? dataDaUsare })));
    } else if (cambiCat.length) {
      const dal = u.catastoDal ?? aperta.dal;
      const correzione = dal === aperta.dal;
      testo.push(`catasto ${correzione ? "corretto" : `variato dal ${data(dal)} (il precedente resta nello storico)`}: ${cambiCat.map((k) => `${nc(k)} «${aperta[k] ?? "–"}» → «${unito[k] ?? "–"}»`).join(", ")}`);
      passi.push(async (db) => void (await nuovaVersione(db, s.versioniCatastali, eq(s.versioniCatastali.unitaId, id), ws, { unitaId: id, ...unito, causale: correzione ? aperta.causale : "Variazione (importazione CSV)" }, dal)));
    } else testo.push("catasto invariato");
    // Titolarità: corretta se stessa data, altrimenti nuova situazione nello storico.
    if (u.quote) {
      const aperte = p.quote.filter((q) => q.unitaId === id && !q.al);
      const chiaveQ = (q: { soggettoId: string; diritto: string; percentuale: number; abitazionePrincipale: boolean }) => `${q.soggettoId}|${q.diritto}|${Number(q.percentuale).toFixed(4)}|${q.abitazionePrincipale}`;
      const uguali = aperte.length === u.quote.length && u.quote.every((q) => aperte.some((a) => chiaveQ(a) === chiaveQ(q)));
      if (uguali) testo.push("titolarità invariata");
      else {
        const ultima = aperte.map((q) => q.dal).sort().at(-1);
        const dal = u.quoteDal ?? ultima ?? dataDaUsare;
        if (ultima && dal < ultima) impedimenti.push(`${u.etichetta}: «quote_dal» (${data(dal)}) è precedente alla titolarità in app (dal ${data(ultima)}); correggi dalla scheda`);
        const correzione = !ultima || dal === ultima;
        testo.push(`titolarità ${correzione ? "corretta" : `cambiata dal ${data(dal)} (la precedente resta nello storico)`}: ${descriviQuote(u.quote)}`);
        const quote = u.quote;
        passi.push(async (db) => {
          for (const q of aperte) {
            if (q.dal === dal) await db.delete(s.quote).where(eq(s.quote.id, q.id));
            else await db.update(s.quote).set({ al: aggiungiGiorni(dal, -1) }).where(eq(s.quote.id, q.id));
          }
          await db.insert(s.quote).values(quote.map((q) => ({ workspaceId: ws, unitaId: id, soggettoId: q.soggettoId, diritto: q.diritto, percentuale: q.percentuale, abitazionePrincipale: q.abitazionePrincipale, causale: correzione ? (aperte[0]?.causale ?? "Acquisto") : "Variazione (importazione CSV)", dal })));
        });
      }
    } else testo.push("titolarità non toccata");
    el.seAggiorna.push(`${esistente.etichetta}: ${testo.join("; ")}`);
  });
  if (impedimenti.length) {
    el.aggiornaNo = impedimenti.join(" · ");
    return { aggiorna: null };
  }
  return {
    aggiorna: async (db, esito) => {
      await db.update(s.immobili).set({
        ...nuovi, ...(target.dataAcquisto ? {} : { dataAcquisto: acquisto }),
        ...(nuovoIndirizzo ? { latitudine: null, longitudine: null, posizioneFonte: null } : {}),
      }).where(and(eq(s.immobili.id, target.id), eq(s.immobili.workspaceId, ws)));
      if (nuovoIndirizzo) esito.geocodifica.push(target.id);
      if (aggiungiStato) await db.insert(s.statiImmobile).values({ workspaceId: ws, immobileId: target.id, stato: stato!, dal: dataDaUsare });
      if (aggiungiPrezzo) {
        await db.insert(s.costiAcquisto).values({ workspaceId: ws, immobileId: target.id, voce: "prezzo", importo: prezzo!, data: dataDaUsare });
        await db.insert(s.valutazioni).values({ workspaceId: ws, immobileId: target.id, data: dataDaUsare, fonte: "acquisto", valore: prezzo! });
      }
      for (const passo of passi) await passo(db);
    },
  };
}

// ------------------------------------------------------------------ Condomini

function analizzaCondomini(c: Ctx, righe: Riga[]): Piano[] {
  const { p, ws, oggi } = c;
  const gruppi = raggruppa(righe, (r) => norm(r.s("condominio")));
  return [...gruppi.entries()].map(([k, rs]) => {
    const r0 = rs[0];
    const anag = { nome: r0.req("condominio") ?? "", codiceFiscale: r0.s("codice_fiscale") ? soloCodice(r0.s("codice_fiscale")) : null, indirizzo: r0.s("indirizzo"), note: r0.s("note") };
    const rAmm = rs.find((r) => r.s("amministratore"));
    const amm = rAmm
      ? { studio: rAmm.s("amministratore")!, email: rAmm.s("email"), pec: rAmm.s("pec"), telefono: rAmm.s("telefono"), iban: rAmm.s("iban") ? soloCodice(rAmm.s("iban")) : null, dal: rAmm.data("amministratore_dal") }
      : null;
    for (const r of rs) {
      if (r !== rAmm && !r.s("amministratore") && ["email", "pec", "telefono", "iban", "amministratore_dal"].some((x) => r.s(x)) && !rAmm) r.avvisi.push("contatti senza «amministratore»: ignorati");
      for (const col of ["codice_fiscale", "indirizzo", "note", "amministratore", "email", "pec", "telefono", "iban", "amministratore_dal"]) {
        const rif = ["codice_fiscale", "indirizzo", "note"].includes(col) ? r0 : rAmm;
        if (rif && r !== rif && !stessoValore(r.s(col), rif.s(col))) r.avvisi.push(`«${col}» diverso dalla riga ${rif.n}: vale quello della riga ${rif.n}`);
      }
    }
    const collegamenti = rs
      .filter((r) => r.s("immobile") || r.s("unita") || r.s("millesimi"))
      .map((r) => {
        const unitaId = trovaUnita(p, r, true);
        return { r, unitaId, millesimi: r.num("millesimi") };
      });
    collegamenti.forEach((x, i) => {
      if (x.unitaId && collegamenti.findIndex((y) => y.unitaId === x.unitaId) !== i) x.r.errori.push("unità ripetuta nello stesso condominio");
    });
    const el = elemento(`cond:${k}`, anag.nome || `Riga ${r0.n}`, rs);
    el.dettagli.push([anag.indirizzo, anag.codiceFiscale && `C.F. ${anag.codiceFiscale}`].filter(Boolean).join(" · ") || "Senza indirizzo");
    if (amm) el.dettagli.push(`Amministratore: ${amm.studio}${amm.email ? ` · ${amm.email}` : ""}${amm.pec ? ` · PEC ${amm.pec}` : ""} · dal ${data(amm.dal ?? oggi)}`);
    if (amm && !amm.dal) el.avvisi.push("data di nomina dell'amministratore non indicata: per un nuovo condominio uso oggi");
    for (const x of collegamenti) if (x.unitaId) el.dettagli.push(`Unità: ${nomeUnita(p, x.unitaId)}${x.millesimi != null ? ` · ${numero(x.millesimi)}‰` : ""}`);
    if (!amm?.email && !amm?.pec) el.avvisi.push("senza email/PEC dell'amministratore le sue comunicazioni non vengono riconosciute in automatico");

    const crea: Operazione = async (db) => {
      const [cond] = await db.insert(s.condomini).values({ workspaceId: ws, ...anag }).returning();
      if (amm) await db.insert(s.amministratori).values({ workspaceId: ws, condominioId: cond.id, studio: amm.studio, email: amm.email, pec: amm.pec, telefono: amm.telefono, iban: amm.iban, dal: amm.dal ?? oggi });
      for (const x of collegamenti) if (x.unitaId) await db.insert(s.unitaCondominio).values({ workspaceId: ws, condominioId: cond.id, unitaId: x.unitaId, millesimi: x.millesimi });
    };

    const { cond, errore } = trovaCondominio(p, anag.nome, anag.codiceFiscale);
    if (errore) r0.errori.push(errore);
    let aggiorna: Operazione | null = null;
    if (cond) {
      const attuale = amministratoreAl(p, cond.id, oggi);
      const uc = p.unitaCondominio.filter((x) => x.condominioId === cond.id);
      el.conflitto = `Esiste già «${cond.nome}»${attuale ? ` (amministratore ${attuale.studio})` : ""} con ${uc.length} unità collegate.`;
      const nuovi = Object.fromEntries(Object.entries(anag).filter(([, v]) => v));
      const cambi = Object.entries(nuovi).filter(([k, v]) => diverso((cond as Record<string, unknown>)[k], v));
      el.seAggiorna.push(cambi.length ? `Anagrafica: ${cambi.map(([k, v]) => `${nc(k)} «${(cond as Record<string, unknown>)[k] ?? "–"}» → «${v}»`).join("; ")}` : "Anagrafica invariata");
      let passoAmm: ((db: Db) => Promise<void>) | null = null;
      if (amm) {
        const contatti = Object.fromEntries(Object.entries({ email: amm.email, pec: amm.pec, telefono: amm.telefono, iban: amm.iban }).filter(([, v]) => v));
        if (!attuale) {
          el.seAggiorna.push(`Amministratore: ${amm.studio} dal ${data(amm.dal ?? oggi)}`);
          passoAmm = async (db) => void (await db.insert(s.amministratori).values({ workspaceId: ws, condominioId: cond.id, studio: amm.studio, ...contatti, dal: amm.dal ?? oggi }));
        } else if (norm(attuale.studio) === norm(amm.studio)) {
          const cambiC = Object.entries(contatti).filter(([k, v]) => diverso((attuale as Record<string, unknown>)[k], v));
          el.seAggiorna.push(cambiC.length ? `Contatti amministratore corretti: ${cambiC.map(([k, v]) => `${nc(k)} → ${v}`).join(", ")}` : "Amministratore invariato");
          if (cambiC.length) passoAmm = async (db) => void (await db.update(s.amministratori).set(Object.fromEntries(cambiC)).where(eq(s.amministratori.id, attuale.id)));
        } else if (!amm.dal) {
          el.aggiornaNo = `L'amministratore è diverso da quello in app (${attuale.studio}): indica «amministratore_dal» (data di nomina) per registrare il cambio.`;
        } else {
          el.seAggiorna.push(`Nuovo amministratore ${amm.studio} dal ${data(amm.dal)} (${attuale.studio} resta nello storico)`);
          const dal = amm.dal;
          passoAmm = async (db) => void (await nuovaVersione(db, s.amministratori, eq(s.amministratori.condominioId, cond.id), ws, { condominioId: cond.id, studio: amm.studio, ...contatti }, dal));
        }
      }
      for (const x of collegamenti) {
        if (!x.unitaId) continue;
        const esiste = uc.find((y) => y.unitaId === x.unitaId);
        if (!esiste) el.seAggiorna.push(`Collega ${nomeUnita(p, x.unitaId)}${x.millesimi != null ? ` (${numero(x.millesimi)}‰)` : ""}`);
        else if (x.millesimi != null && x.millesimi !== esiste.millesimi) el.seAggiorna.push(`Millesimi di ${nomeUnita(p, x.unitaId)}: ${numero(esiste.millesimi)} → ${numero(x.millesimi)}`);
      }
      if (!el.aggiornaNo)
        aggiorna = async (db) => {
          if (cambi.length) await db.update(s.condomini).set(Object.fromEntries(cambi)).where(eq(s.condomini.id, cond.id));
          if (passoAmm) await passoAmm(db);
          for (const x of collegamenti) {
            if (!x.unitaId) continue;
            const esiste = uc.find((y) => y.unitaId === x.unitaId);
            if (!esiste) await db.insert(s.unitaCondominio).values({ workspaceId: ws, condominioId: cond.id, unitaId: x.unitaId, millesimi: x.millesimi });
            else if (x.millesimi != null && x.millesimi !== esiste.millesimi) await db.update(s.unitaCondominio).set({ millesimi: x.millesimi }).where(eq(s.unitaCondominio.id, esiste.id));
          }
        };
    }
    chiudi(el, rs);
    return { el, crea, aggiorna };
  });
}

// ------------------------------------------------------------------ Rate

function analizzaRate(c: Ctx, righe: Riga[]): Piano[] {
  const { p, ws } = c;
  const viste = new Map<string, number>();
  return righe.map((r) => {
    const nomeCond = r.req("condominio");
    const { cond, errore } = nomeCond ? trovaCondominio(p, nomeCond, null) : { cond: undefined, errore: undefined };
    if (errore) r.errori.push(errore);
    else if (nomeCond && !cond) r.errori.push(`condominio «${nomeCond}» non trovato nell'app (importa prima i condomini)`);
    const unitaId = trovaUnita(p, r, false);
    const v = {
      tipo: r.scelta("tipo", TIPI_RATA, "ordinaria")!,
      descrizione: r.req("descrizione") ?? "",
      importo: r.num("importo", { obbligatorio: true, euro: true }) ?? 0,
      scadenza: r.data("scadenza", true) ?? "",
      pagataIl: r.data("pagata_il"),
      quotaInquilino: r.num("quota_inquilino", { euro: true }),
      iban: r.s("iban") ? soloCodice(r.s("iban")) : null,
    };
    const chiave = `${cond?.id}|${v.scadenza}|${norm(v.descrizione)}|${unitaId}`;
    if (viste.has(chiave)) r.errori.push(`rata uguale alla riga ${viste.get(chiave)}`);
    else viste.set(chiave, r.n);
    const el = elemento(`rata:${r.n}`, `${v.descrizione || "Rata"} · ${data(v.scadenza)}`, [r]);
    el.dettagli.push(`${cond?.nome ?? nomeCond ?? "?"}${unitaId ? ` · ${nomeUnita(p, unitaId)}` : ""} · ${et(v.tipo)} · ${euroC(v.importo)}${v.pagataIl ? ` · pagata il ${data(v.pagataIl)}` : " · da pagare"}${v.quotaInquilino ? ` · inquilino ${euroC(v.quotaInquilino)}` : ""}`);
    const crea: Operazione = async (db) => void (await db.insert(s.rateCondominiali).values({ workspaceId: ws, condominioId: cond!.id, unitaId, ...v }));
    let aggiorna: Operazione | null = null;
    const esistente = cond && p.rate.find((x) => x.condominioId === cond.id && x.scadenza === v.scadenza && norm(x.descrizione) === norm(v.descrizione) && (x.unitaId ?? null) === unitaId);
    if (esistente) {
      el.conflitto = `Esiste già questa rata: ${euroC(esistente.importo)}${esistente.pagataIl ? `, pagata il ${data(esistente.pagataIl)}` : ", da pagare"}.`;
      const nuovi = Object.fromEntries(Object.entries({ tipo: v.tipo, importo: v.importo, pagataIl: v.pagataIl, quotaInquilino: v.quotaInquilino, iban: v.iban }).filter(([, x]) => x !== null));
      const cambi = Object.entries(nuovi).filter(([k, x]) => diverso((esistente as Record<string, unknown>)[k], x));
      el.seAggiorna.push(cambi.length ? cambi.map(([k, x]) => `${nc(k)}: ${(esistente as Record<string, unknown>)[k] ?? "–"} → ${x}`).join("; ") : "Nessuna differenza");
      aggiorna = async (db) => void (cambi.length && (await db.update(s.rateCondominiali).set(Object.fromEntries(cambi)).where(eq(s.rateCondominiali.id, esistente.id))));
    }
    chiudi(el, [r]);
    return { el, crea, aggiorna };
  });
}

// ------------------------------------------------------------------ Riparti per voce

function analizzaRiparti(c: Ctx, righe: Riga[]): Piano[] {
  const { p, ws } = c;
  const info = new Map<Riga, { condId: string | null; nomeCond: string; anno: number | null; tipo: "preventivo" | "consuntivo" | null; unitaId: string | null }>();
  for (const r of righe) {
    const nomeCond = r.req("condominio");
    const { cond, errore } = nomeCond ? trovaCondominio(p, nomeCond, null) : { cond: undefined, errore: undefined };
    if (errore) r.errori.push(errore);
    else if (nomeCond && !cond) r.errori.push(`condominio «${nomeCond}» non trovato nell'app (importa prima i condomini)`);
    const anno = r.num("anno", { obbligatorio: true });
    if (anno !== null && (!Number.isInteger(anno) || anno < 1950 || anno > 2100)) r.errori.push(`«anno» non valido: ${r.s("anno")}`);
    const tipo = r.req("tipo") ? r.scelta("tipo", TIPI_ESERCIZIO) : null;
    info.set(r, { condId: cond?.id ?? null, nomeCond: cond?.nome ?? nomeCond ?? "?", anno, tipo, unitaId: trovaUnita(p, r, true) });
  }
  const gruppi = raggruppa(righe, (r) => {
    const x = info.get(r)!;
    return x.condId && x.anno && x.tipo && x.unitaId ? `${x.condId}|${x.anno}|${x.tipo}|${x.unitaId}` : "";
  });
  return [...gruppi.entries()].map(([k, rs]) => {
    const { condId, nomeCond, anno, tipo, unitaId } = info.get(rs[0])!;
    const voci = rs.map((r) => ({ voce: r.req("voce") ?? "", importo: r.num("importo", { obbligatorio: true, euro: true }) ?? 0, tabella: r.s("tabella"), millesimi: r.num("millesimi"), r }));
    voci.forEach((v, i) => {
      const j = voci.findIndex((x) => norm(x.voce) === norm(v.voce) && norm(x.tabella) === norm(v.tabella));
      if (v.voce && j !== i) v.r.avvisi.push(`voce «${v.voce}» ripetuta (anche riga ${voci[j].r.n}): verranno tenute entrambe`);
    });
    const totale = voci.reduce((a, v) => a + v.importo, 0);
    const el = elemento(`rip:${k}`, `${nomeCond} · ${tipo ?? "?"} ${anno ?? "?"}`, rs);
    el.dettagli.push(`${unitaId ? nomeUnita(p, unitaId) : "unità ?"} · ${voci.length} ${voci.length === 1 ? "voce" : "voci"} · totale ${euroC(totale)}`);
    el.dettagli.push(voci.map((v) => `${v.voce} ${euroC(v.importo)}`).join(" · "));
    const collegata = condId && unitaId ? p.unitaCondominio.some((x) => x.condominioId === condId && x.unitaId === unitaId) : true;
    if (!collegata) el.avvisi.push("l'unità non è ancora collegata a questo condominio: verrà collegata (senza millesimi)");
    const esercizi = p.esercizi.filter((e) => e.condominioId === condId && e.anno === anno && e.tipo === tipo);
    const rigaEsistente = p.righe.find((r) => r.unitaId === unitaId && esercizi.some((e) => e.id === r.esercizioId));
    const millesimiUnita = p.unitaCondominio.find((x) => x.condominioId === condId && x.unitaId === unitaId)?.millesimi ?? null;
    const valoriVoci = (rigaId: string) => voci.map((v) => ({ workspaceId: ws, rigaId, voce: v.voce, importo: v.importo, tabella: v.tabella, millesimi: v.millesimi }));

    const nuovaRiga = async (db: Db, esercizioId: string) => {
      const u = p.unita.find((x) => x.id === unitaId);
      const nome = quoteAl(p, unitaId!, `${anno}-12-31`).map((q) => p.soggetti.find((x) => x.id === q.soggettoId)?.nome).filter(Boolean).join(" - ") || "Proprietario";
      const [riga] = await db.insert(s.righeRiparto).values({ workspaceId: ws, esercizioId, nome, scala: u?.scala, interno: u?.interno, millesimi: millesimiUnita, totale, unitaId, abbinamentoConfermato: true }).returning();
      await db.insert(s.vociRiparto).values(valoriVoci(riga.id));
    };
    const collega = async (db: Db) => {
      if (!collegata) await db.insert(s.unitaCondominio).values({ workspaceId: ws, condominioId: condId!, unitaId: unitaId!, millesimi: null });
    };
    const nuovoEsercizio = async (db: Db) => {
      const [es] = await db.insert(s.esercizi).values({ workspaceId: ws, condominioId: condId!, anno: anno!, tipo: tipo!, stato: "confermato" }).returning();
      return es.id;
    };
    const crea: Operazione = async (db) => {
      await collega(db);
      // Senza conflitto si aggiunge all'esercizio già presente (es. letto da un PDF); "crea comunque" ne apre uno nuovo.
      await nuovaRiga(db, !rigaEsistente && esercizi[0] ? esercizi[0].id : await nuovoEsercizio(db));
    };
    let aggiorna: Operazione | null = null;
    if (rigaEsistente) {
      const vociEsistenti = p.voci.filter((v) => v.rigaId === rigaEsistente.id);
      el.conflitto = `Esiste già il ${tipo} ${anno} per questa unità: ${vociEsistenti.length} voci, totale ${euroC(rigaEsistente.totale ?? vociEsistenti.reduce((a, v) => a + v.importo, 0))}.`;
      el.seAggiorna.push(`Sostituisce le ${vociEsistenti.length} voci esistenti con le ${voci.length} del CSV`);
      aggiorna = async (db) => {
        await collega(db);
        await db.delete(s.vociRiparto).where(eq(s.vociRiparto.rigaId, rigaEsistente.id));
        await db.insert(s.vociRiparto).values(valoriVoci(rigaEsistente.id));
        await db.update(s.righeRiparto).set({ totale, abbinamentoConfermato: true }).where(eq(s.righeRiparto.id, rigaEsistente.id));
        const altre = p.righe.filter((r) => r.esercizioId === rigaEsistente.esercizioId && r.id !== rigaEsistente.id && !r.abbinamentoConfermato);
        if (!altre.length) await db.update(s.esercizi).set({ stato: "confermato" }).where(inArray(s.esercizi.id, [rigaEsistente.esercizioId]));
      };
    }
    chiudi(el, rs);
    return { el, crea, aggiorna };
  });
}

// ------------------------------------------------------------------ Inquilini

type Inquilino = Portafoglio["inquilini"][number];

function trovaInquilino(p: Portafoglio, testo: string): Inquilino | "ambiguo" | null {
  const codice = soloCodice(testo);
  const perCodice = p.inquilini.filter((x) => [x.codiceFiscale, x.partitaIva].some((c) => c && soloCodice(c) === codice));
  if (perCodice.length === 1) return perCodice[0];
  if (perCodice.length > 1) return "ambiguo";
  const perNome = p.inquilini.filter((x) => norm(x.nome) === norm(testo));
  if (perNome.length === 1) return perNome[0];
  if (perNome.length > 1) {
    const attivi = perNome.filter((x) => !x.archiviatoIl);
    return attivi.length === 1 ? attivi[0] : "ambiguo";
  }
  return null;
}

const TIPI_SOGGETTO = { persona: ["persona fisica", "privato"], societa: ["società", "srl", "spa", "ditta", "impresa"] } satisfies Record<string, string[]>;

function analizzaInquilini(c: Ctx, righe: Riga[]): Piano[] {
  const { p, ws } = c;
  const visti = new Map<string, number>();
  return righe.map((r) => {
    const v = {
      nome: r.req("inquilino") ?? "",
      tipo: r.scelta("tipo", TIPI_SOGGETTO, "persona")!,
      codiceFiscale: r.s("codice_fiscale") ? soloCodice(r.s("codice_fiscale")) : null,
      partitaIva: r.s("partita_iva") ? soloCodice(r.s("partita_iva")) : null,
      nascita: r.s("nascita"),
      residenza: r.s("residenza"),
      email: r.s("email")?.toLowerCase() ?? null,
      telefono: r.s("telefono"),
      iban: r.s("iban") ? soloCodice(r.s("iban")) : null,
      legaleRappresentante: r.s("legale_rappresentante"),
    };
    if (v.codiceFiscale && v.tipo === "persona" && !/^[A-Z0-9]{16}$/.test(v.codiceFiscale)) r.avvisi.push(`codice fiscale «${v.codiceFiscale}» non sembra valido (16 caratteri)`);
    const chiave = v.codiceFiscale ?? v.partitaIva ?? norm(v.nome);
    if (chiave && visti.has(chiave)) r.errori.push(`stesso inquilino della riga ${visti.get(chiave)}`);
    else if (chiave) visti.set(chiave, r.n);
    const el = elemento(`inq:${r.n}`, v.nome || `Riga ${r.n}`, [r]);
    el.dettagli.push([et(v.tipo), v.codiceFiscale && `C.F. ${v.codiceFiscale}`, v.partitaIva && `P. IVA ${v.partitaIva}`, v.residenza].filter(Boolean).join(" · "));
    if (v.email || v.telefono) el.dettagli.push([v.email, v.telefono].filter(Boolean).join(" · "));
    const crea: Operazione = async (db) => void (await db.insert(s.inquilini).values({ workspaceId: ws, ...v }));
    let aggiorna: Operazione | null = null;
    const trovato = [v.codiceFiscale, v.partitaIva, v.nome].filter((x): x is string => !!x).map((x) => trovaInquilino(p, x)).find((x) => x);
    if (trovato === "ambiguo") {
      el.conflitto = `Nell'app ci sono più inquilini che corrispondono a «${v.nome}».`;
      el.aggiornaNo = "non so quale aggiornare: correggilo a mano dopo l'importazione";
    } else if (trovato) {
      el.conflitto = `Esiste già «${trovato.nome}»${trovato.codiceFiscale ? ` (C.F. ${trovato.codiceFiscale})` : ""}${trovato.archiviatoIl ? ", archiviato" : ""}.`;
      const nuovi = Object.fromEntries(Object.entries(v).filter(([k, x]) => x && k !== "tipo"));
      if (r.s("tipo")) nuovi.tipo = v.tipo;
      const cambi = Object.entries(nuovi).filter(([k, x]) => diverso((trovato as Record<string, unknown>)[k], x));
      el.seAggiorna.push(cambi.length ? cambi.map(([k, x]) => `${nc(k)}: «${(trovato as Record<string, unknown>)[k] ?? "–"}» → «${x}»`).join("; ") : "Nessuna differenza");
      aggiorna = async (db) => void (cambi.length && (await db.update(s.inquilini).set(Object.fromEntries(cambi)).where(eq(s.inquilini.id, trovato.id))));
    }
    chiudi(el, [r]);
    return { el, crea, aggiorna };
  });
}

// ------------------------------------------------------------------ Contratti

const PROFILI = { lungo: ["abitativo", "lungo termine", "residenziale", "4+4", "3+2", "transitorio"], commerciale: ["ufficio", "negozio", "6+6", "uso diverso"], breve: ["turistico", "affitto breve", "breve termine", "locazione turistica"] } satisfies Record<(typeof s.PROFILI_CONTRATTO)[number], string[]>;
const REGIMI = { cedolare: ["cedolare secca"], ordinario: ["irpef", "ires"], iva: ["con iva"] } satisfies Record<string, string[]>;
const CAUSALI = { istat: ["aggiornamento istat"], rinegoziazione: [], riduzione: [], altro: [] } satisfies Record<string, string[]>;
const TIPI_GARANZIA = { deposito: ["deposito cauzionale", "cauzione"], fideiussione_bancaria: ["fideiussione banca"], fideiussione_assicurativa: ["polizza", "fideiussione assicurazione"], garante: [] } satisfies Record<string, string[]>;

function opzioniUnita(p: Portafoglio): [string, string][] {
  return p.unita
    .map((u) => ({ u, i: p.immobili.find((x) => x.id === u.immobileId) }))
    .filter((x) => x.i && !x.i.archiviatoIl)
    .sort((a, b) => a.i!.nome.localeCompare(b.i!.nome) || a.u.etichetta.localeCompare(b.u.etichetta))
    .map(({ u, i }) => [u.id, p.unita.filter((x) => x.immobileId === i!.id).length > 1 ? `${i!.nome} · ${u.etichetta}` : i!.nome]);
}

/** Unità proposta dalle colonne facoltative «immobile» e «unita» (per nome o indirizzo); non blocca mai. */
function proponiUnita(p: Portafoglio, r: Riga): string | null {
  const testo = r.s("immobile");
  if (!testo) return null;
  const attivi = p.immobili.filter((i) => !i.archiviatoIl);
  let c = attivi.filter((i) => norm(i.nome) === norm(testo));
  if (!c.length) c = attivi.filter((i) => norm(i.indirizzo) === norm(testo) || norm(`${i.indirizzo} ${i.comune}`) === norm(testo.replace(/,/g, " ")));
  if (!c.length) c = attivi.filter((i) => norm(testo).includes(norm(i.indirizzo)) || norm(i.nome).includes(norm(testo)));
  if (c.length !== 1) {
    r.avvisi.push(c.length ? `«${testo}» corrisponde a più immobili: sceglilo dal menu` : `immobile «${testo}» non riconosciuto: sceglilo dal menu`);
    return null;
  }
  const us = p.unita.filter((u) => u.immobileId === c[0].id);
  const etichetta = r.s("unita");
  const u = etichetta ? us.filter((x) => norm(x.etichetta) === norm(etichetta)) : us.length === 1 ? us : us.filter((x) => !/box|cantina|posto|garage|soffitta/i.test(x.etichetta));
  if (u.length === 1) return u[0].id;
  r.avvisi.push(`«${c[0].nome}» ha più unità: scegli quella giusta dal menu`);
  return null;
}

function analizzaContratti(c: Ctx, righe: Riga[]): Piano[] {
  const { p, ws } = c;
  const visti = new Map<string, number>();
  const tuttiContratti = [...p.contratti, ...p.daAssegnare.contratti];
  const tuttePersone = [...p.contrattiInquilini, ...p.daAssegnare.persone];
  const tuttiCanoni = [...p.canoni, ...p.daAssegnare.canoni];
  return righe.map((r) => {
    const profilo = r.scelta("profilo", PROFILI) ?? (r.req("profilo"), "lungo");
    const breve = profilo === "breve";
    const v = {
      profilo,
      tipo: r.req("tipo") ?? "",
      dataInizio: r.data("data_inizio", true) ?? "",
      dataFine: r.data("data_fine", !breve) ?? (breve ? "2099-12-31" : ""),
      regime: (r.req("regime") ? r.scelta("regime", REGIMI) : null) ?? "cedolare",
      aliquotaCedolare: r.num("aliquota_cedolare"),
      istat: r.bool("istat"),
      istatPercentuale: r.num("istat_percentuale"),
      giornoPagamento: r.num("giorno_pagamento") ?? 5,
      estremiRegistrazione: r.s("estremi_registrazione"),
      dataRegistrazione: r.data("data_registrazione"),
      cin: r.s("cin"),
      note: r.s("note"),
    };
    if (v.dataFine && v.dataInizio && v.dataFine <= v.dataInizio) r.errori.push("«data_fine» deve essere dopo «data_inizio»");
    if (!Number.isInteger(v.giornoPagamento) || v.giornoPagamento < 1 || v.giornoPagamento > 31) r.errori.push("«giorno_pagamento» deve essere un numero da 1 a 31");
    if (v.regime === "cedolare" && v.aliquotaCedolare === null) v.aliquotaCedolare = 21;
    if (v.regime !== "cedolare" && r.s("aliquota_cedolare")) r.avvisi.push("aliquota cedolare ignorata: il regime non è la cedolare");
    if (v.regime !== "cedolare") v.aliquotaCedolare = null;

    const canoneIniziale = r.num("canone_iniziale", { obbligatorio: !breve, euro: true });
    const canoneAttuale = r.num("canone_attuale", { euro: true });
    const attualeDal = r.data("canone_attuale_dal", canoneAttuale !== null);
    const causale = r.scelta("causale_canone_attuale", CAUSALI, "istat")!;
    if (canoneAttuale !== null && canoneIniziale === null) r.errori.push("c'è «canone_attuale» ma manca «canone_iniziale»");
    if (attualeDal && v.dataInizio && attualeDal <= v.dataInizio) r.errori.push("«canone_attuale_dal» deve essere dopo «data_inizio»");
    if (canoneAttuale === null && attualeDal) r.avvisi.push("«canone_attuale_dal» senza «canone_attuale»: ignorata");

    // Persone: devono esistere tra gli inquilini.
    const persone: { id: string; nome: string; ruolo: "conduttore" | "co_conduttore" | "garante" }[] = [];
    const cerca = (col: string, ruolo: "conduttore" | "co_conduttore" | "garante", obbl = false) => {
      const t = obbl ? r.req(col) : r.s(col);
      if (!t) return;
      const i = trovaInquilino(p, t);
      if (i === "ambiguo") r.errori.push(`«${col}»: più inquilini corrispondono a «${t}», usa il codice fiscale`);
      else if (!i) r.errori.push(`«${col}»: inquilino «${t}» non trovato (importa prima gli inquilini)`);
      else if (persone.some((x) => x.id === i.id)) r.errori.push(`«${col}»: «${i.nome}» è già indicato in un'altra colonna`);
      else persone.push({ id: i.id, nome: i.nome, ruolo });
    };
    cerca("conduttore_1", "conduttore", !breve);
    cerca("conduttore_2", "co_conduttore");
    cerca("conduttore_3", "co_conduttore");
    cerca("garante", "garante");
    if (!r.s("conduttore_1") && (r.s("conduttore_2") || r.s("conduttore_3"))) r.errori.push("indica prima «conduttore_1»");

    const tipoG = r.scelta("garanzia_tipo", TIPI_GARANZIA);
    const garanzia = tipoG
      ? {
          tipo: tipoG, importo: r.num("garanzia_importo", { euro: true }), versataIl: r.data("garanzia_versata_il"), scadenza: r.data("garanzia_scadenza"),
          descrizione: r.s("garanzia_descrizione"),
          inquilinoId: (tipoG === "garante" ? persone.find((x) => x.ruolo === "garante") : persone.find((x) => x.ruolo === "conduttore"))?.id ?? null,
        }
      : null;
    if (!tipoG && ["garanzia_importo", "garanzia_versata_il", "garanzia_scadenza", "garanzia_descrizione"].some((k) => r.s(k))) r.errori.push("dati della garanzia senza «garanzia_tipo»");

    const conduttore = persone.find((x) => x.ruolo === "conduttore");
    const k = `${conduttore?.id ?? ""}|${v.dataInizio}|${norm(v.tipo)}`;
    if (conduttore && visti.has(k)) r.errori.push(`contratto uguale alla riga ${visti.get(k)}`);
    else visti.set(k, r.n);

    const el = elemento(`ctr:${r.n}`, `${v.tipo || "Contratto"} · ${persone.filter((x) => x.ruolo !== "garante").map((x) => x.nome).join(", ") || (breve ? "affitto breve" : "?")}`, [r]);
    el.unita = { proposta: proponiUnita(p, r) };
    el.dettagli.push(`${et(v.profilo)} · dal ${data(v.dataInizio)}${breve ? "" : ` al ${data(v.dataFine)}`} · ${et(v.regime)}${v.aliquotaCedolare ? ` ${numero(v.aliquotaCedolare)}%` : ""}${v.istat ? ` · ISTAT ${numero(v.istatPercentuale ?? 75)}%` : ""}`);
    if (canoneIniziale !== null) el.dettagli.push(`Canone ${euroC(canoneIniziale)}/mese${canoneAttuale !== null ? `, poi ${euroC(canoneAttuale)} dal ${data(attualeDal)} (${causale})` : ""}`);
    if (persone.some((x) => x.ruolo === "garante")) el.dettagli.push(`Garante: ${persone.find((x) => x.ruolo === "garante")!.nome}`);
    if (garanzia) el.dettagli.push(`${et(garanzia.tipo)}${garanzia.importo !== null ? ` ${euroC(garanzia.importo)}` : ""}${garanzia.scadenza ? ` · scade ${data(garanzia.scadenza)}` : ""}`);
    if (v.estremiRegistrazione || v.dataRegistrazione) el.dettagli.push(`Registrazione: ${[v.estremiRegistrazione, v.dataRegistrazione && data(v.dataRegistrazione)].filter(Boolean).join(" · ")}`);

    const canoni = (contrattoId: string) => {
      if (canoneIniziale === null) return [];
      const fineIniziale = canoneAttuale !== null && attualeDal ? aggiungiGiorni(attualeDal, -1) : null;
      return [
        { workspaceId: ws, contrattoId, importoMensile: canoneIniziale, causale: "iniziale" as const, dal: v.dataInizio, al: fineIniziale },
        ...(canoneAttuale !== null && attualeDal ? [{ workspaceId: ws, contrattoId, importoMensile: canoneAttuale, causale, dal: attualeDal, al: null }] : []),
      ];
    };
    const unitaScelta = (esito: Esito) => {
      const u = esito.unita[el.chiave];
      if (u && !p.unita.some((x) => x.id === u)) throw new Error(`Unità scelta per «${el.titolo}» non trovata: rifai l'anteprima.`);
      return u || null;
    };
    const crea: Operazione = async (db, esito) => {
      const [k] = await db.insert(s.contratti).values({ workspaceId: ws, unitaId: unitaScelta(esito), ...v }).returning();
      const cs = canoni(k.id);
      if (cs.length) await db.insert(s.versioniCanone).values(cs);
      if (persone.length) await db.insert(s.contrattiInquilini).values(persone.map((x) => ({ workspaceId: ws, contrattoId: k.id, inquilinoId: x.id, ruolo: x.ruolo, dal: v.dataInizio })));
      if (garanzia) await db.insert(s.garanzie).values({ workspaceId: ws, contrattoId: k.id, ...garanzia });
      if (k.unitaId) esito.nuoviContratti.push(k.id);
    };

    // Già presente: stesso conduttore principale e stessa data di inizio.
    let aggiorna: Operazione | null = null;
    const esistente = conduttore && tuttiContratti.find((x) => x.dataInizio === v.dataInizio && tuttePersone.some((y) => y.contrattoId === x.id && y.inquilinoId === conduttore.id && y.ruolo === "conduttore"));
    if (esistente) {
      const ex = esistente as Record<string, unknown>;
      const assegnata = esistente.unitaId ? nomeUnita(p, esistente.unitaId) : "da assegnare";
      el.conflitto = `Esiste già un contratto ${esistente.tipo} di ${conduttore.nome} dal ${data(esistente.dataInizio)} (${assegnata}).`;
      // Solo i campi indicati nel CSV (i valori predefiniti non sovrascrivono quelli in app).
      const indicati: Record<string, string> = { istat: "istat", giornoPagamento: "giorno_pagamento", aliquotaCedolare: "aliquota_cedolare", dataFine: "data_fine" };
      const cambi = Object.entries(v).filter(([k, x]) => x !== null && (!indicati[k] || r.s(indicati[k])) && diverso(ex[k], x));
      el.seAggiorna.push(cambi.length ? `Condizioni: ${cambi.map(([k, x]) => `${nc(k)} ${ex[k] ?? "–"} → ${x}`).join("; ")}` : "Condizioni invariate");
      const ultimo = tuttiCanoni.filter((x) => x.contrattoId === esistente.id).sort((a, b) => b.dal.localeCompare(a.dal))[0];
      const nuovoCanone = canoneAttuale !== null && attualeDal && (!ultimo || ultimo.dal < attualeDal || ultimo.importoMensile !== canoneAttuale) ? { importo: canoneAttuale, dal: attualeDal } : null;
      if (nuovoCanone) el.seAggiorna.push(`Canone ${euroC(nuovoCanone.importo)} dal ${data(nuovoCanone.dal)} (il precedente resta nello storico)`);
      el.seAggiorna.push(esistente.unitaId ? "Immobile invariato (si cambia dalla scheda del contratto)" : "Immobile: quello scelto nel menu, se indicato");
      el.seAggiorna.push("Persone e garanzie non vengono toccate");
      aggiorna = async (db, esito) => {
        const set: Record<string, unknown> = Object.fromEntries(cambi.map(([k, x]) => [k, x]));
        const u = unitaScelta(esito);
        if (!esistente.unitaId && u) set.unitaId = u;
        if (Object.keys(set).length) await db.update(s.contratti).set(set).where(eq(s.contratti.id, esistente.id));
        if (nuovoCanone) {
          await nuovaVersione(db, s.versioniCanone, eq(s.versioniCanone.contrattoId, esistente.id), ws, { contrattoId: esistente.id, importoMensile: nuovoCanone.importo, causale }, nuovoCanone.dal);
        }
      };
    }
    chiudi(el, [r]);
    return { el, crea, aggiorna };
  });
}
