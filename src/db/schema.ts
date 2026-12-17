/**
 * Modello dati.
 *
 * Regole generali:
 * - Ogni tabella ha `workspaceId`: i dati di ogni cliente restano separati.
 * - Le tabelle che descrivono una situazione che cambia nel tempo hanno `dal` / `al`
 *   (al = null significa "situazione attuale"). Un cambiamento non sovrascrive:
 *   chiude la versione aperta e ne crea una nuova (vedi src/lib/storico.ts).
 * - Immobili e inquilini usciti si archiviano (`archiviatoIl`), non si cancellano.
 * - Importi in euro con 2 decimali, date come stringhe ISO YYYY-MM-DD.
 */
import {
  pgTable,
  text,
  integer,
  boolean,
  numeric,
  date,
  timestamp,
  jsonb,
  doublePrecision,
  uniqueIndex,
  index,
  bigserial,
  primaryKey,
} from "drizzle-orm/pg-core";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const ws = () =>
  text("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" });
const euro = (name: string) => numeric(name, { precision: 14, scale: 2, mode: "number" });
const giorno = (name: string) => date(name, { mode: "string" });
const creato = () => timestamp("creato_il", { withTimezone: true }).notNull().defaultNow();
/** Numero progressivo di inserimento: serve a ordinare gli elenchi "per inserimento". */
const seq = () => bigserial("seq", { mode: "number" }).notNull();

// ---------------------------------------------------------------- Accesso

export const workspaces = pgTable("workspaces", {
  id: id(),
  nome: text("nome").notNull(),
  creatoIl: creato(),
});

export const utenti = pgTable(
  "utenti",
  {
    id: id(),
    workspaceId: ws(),
    email: text("email").notNull(),
    nome: text("nome").notNull(),
    passwordHash: text("password_hash").notNull(),
    ruolo: text("ruolo", { enum: ["admin", "editor", "lettura", "commercialista"] })
      .notNull()
      .default("admin"),
    creatoIl: creato(),
  },
  (t) => [uniqueIndex("utenti_email_idx").on(t.email)],
);

export const sessioni = pgTable("sessioni", {
  id: text("id").primaryKey(),
  utenteId: text("utente_id")
    .notNull()
    .references(() => utenti.id, { onDelete: "cascade" }),
  scadeIl: timestamp("scade_il", { withTimezone: true }).notNull(),
});

// ---------------------------------------------------------------- Titolari

export const soggetti = pgTable("soggetti", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  tipo: text("tipo", { enum: ["persona", "societa"] }).notNull(),
  nome: text("nome").notNull(),
  codiceFiscale: text("codice_fiscale"),
  partitaIva: text("partita_iva"),
  regimeFiscale: text("regime_fiscale"),
  /** Residenza o sede legale (serve nelle lettere, es. disdetta). */
  indirizzo: text("indirizzo"),
  pec: text("pec"),
  legaleRappresentante: text("legale_rappresentante"),
  note: text("note"),
  creatoIl: creato(),
});

/** Nomi con cui un titolare compare nei documenti (es. "Rossi M.", "Eredi Rossi"). */
export const aliasSoggetti = pgTable("alias_soggetti", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  soggettoId: text("soggetto_id")
    .notNull()
    .references(() => soggetti.id, { onDelete: "cascade" }),
  alias: text("alias").notNull(),
});

// ---------------------------------------------------------------- Immobili e catasto

export const immobili = pgTable("immobili", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  nome: text("nome").notNull(),
  indirizzo: text("indirizzo").notNull(),
  comune: text("comune").notNull(),
  provincia: text("provincia"),
  cap: text("cap"),
  tipologia: text("tipologia"),
  superficieMq: doublePrecision("superficie_mq"),
  zonaOmi: text("zona_omi"),
  dataAcquisto: giorno("data_acquisto"),
  latitudine: doublePrecision("latitudine"),
  longitudine: doublePrecision("longitudine"),
  /** Come è stata trovata la posizione: "osm" (da indirizzo), "manuale" (spostata a mano), "non_trovata". */
  posizioneFonte: text("posizione_fonte", { enum: ["osm", "manuale", "non_trovata"] }),
  note: text("note"),
  archiviatoIl: giorno("archiviato_il"),
  creatoIl: creato(),
});

export const STATI_IMMOBILE = ["locato", "breve", "sfitto", "uso_proprio", "ristrutturazione"] as const;

export const statiImmobile = pgTable("stati_immobile", {
  id: id(),
  workspaceId: ws(),
  immobileId: text("immobile_id")
    .notNull()
    .references(() => immobili.id, { onDelete: "cascade" }),
  stato: text("stato", { enum: STATI_IMMOBILE }).notNull(),
  dal: giorno("dal").notNull(),
  al: giorno("al"),
});

/** Unità catastale: identificativo stabile; i dati catastali sono versionati. */
export const unita = pgTable("unita", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  immobileId: text("immobile_id")
    .notNull()
    .references(() => immobili.id, { onDelete: "cascade" }),
  etichetta: text("etichetta").notNull(),
  scala: text("scala"),
  interno: text("interno"),
  creatoIl: creato(),
});

export const versioniCatastali = pgTable("versioni_catastali", {
  id: id(),
  workspaceId: ws(),
  unitaId: text("unita_id")
    .notNull()
    .references(() => unita.id, { onDelete: "cascade" }),
  comuneCatastale: text("comune_catastale"),
  sezione: text("sezione"),
  foglio: text("foglio"),
  particella: text("particella"),
  subalterno: text("subalterno"),
  categoria: text("categoria").notNull(),
  classe: text("classe"),
  consistenza: text("consistenza"),
  rendita: euro("rendita").notNull(),
  superficieCatastale: doublePrecision("superficie_catastale"),
  causale: text("causale"),
  dal: giorno("dal").notNull(),
  al: giorno("al"),
});

export const DIRITTI = ["proprieta", "usufrutto", "nuda_proprieta", "abitazione"] as const;

export const quote = pgTable("quote", {
  id: id(),
  workspaceId: ws(),
  unitaId: text("unita_id")
    .notNull()
    .references(() => unita.id, { onDelete: "cascade" }),
  soggettoId: text("soggetto_id")
    .notNull()
    .references(() => soggetti.id),
  diritto: text("diritto", { enum: DIRITTI }).notNull().default("proprieta"),
  percentuale: numeric("percentuale", { precision: 7, scale: 4, mode: "number" }).notNull(),
  abitazionePrincipale: boolean("abitazione_principale").notNull().default(false),
  causale: text("causale"),
  dal: giorno("dal").notNull(),
  al: giorno("al"),
});

export const mutui = pgTable("mutui", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  immobileId: text("immobile_id")
    .notNull()
    .references(() => immobili.id, { onDelete: "cascade" }),
  soggettoId: text("soggetto_id").references(() => soggetti.id),
  banca: text("banca").notNull(),
  importoIniziale: euro("importo_iniziale"),
  rataMensile: euro("rata_mensile").notNull(),
  giornoRata: integer("giorno_rata").notNull().default(1),
  dataInizio: giorno("data_inizio").notNull(),
  dataFine: giorno("data_fine").notNull(),
});

// ---------------------------------------------------------------- Costi e valore

export const VOCI_ACQUISTO = [
  "prezzo",
  "imposta_registro",
  "iva",
  "ipotecaria_catastale",
  "notaio",
  "agenzia",
  "mutuo",
  "lavori_iniziali",
  "altro",
] as const;

export const costiAcquisto = pgTable("costi_acquisto", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  immobileId: text("immobile_id")
    .notNull()
    .references(() => immobili.id, { onDelete: "cascade" }),
  soggettoId: text("soggetto_id").references(() => soggetti.id),
  voce: text("voce", { enum: VOCI_ACQUISTO }).notNull(),
  descrizione: text("descrizione"),
  importo: euro("importo").notNull(),
  data: giorno("data").notNull(),
  fornitore: text("fornitore"),
  documentoId: text("documento_id"),
});

export const manutenzioni = pgTable("manutenzioni", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  immobileId: text("immobile_id")
    .notNull()
    .references(() => immobili.id, { onDelete: "cascade" }),
  data: giorno("data").notNull(),
  descrizione: text("descrizione").notNull(),
  fornitore: text("fornitore"),
  importo: euro("importo").notNull(),
  straordinaria: boolean("straordinaria").notNull().default(false),
  aCarico: text("a_carico", { enum: ["proprietario", "inquilino", "condominio"] })
    .notNull()
    .default("proprietario"),
  capitalizzata: boolean("capitalizzata").notNull().default(false),
  bonus: text("bonus"),
  prossimaScadenza: giorno("prossima_scadenza"),
  documentoId: text("documento_id"),
});

export const valutazioni = pgTable("valutazioni", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  immobileId: text("immobile_id")
    .notNull()
    .references(() => immobili.id, { onDelete: "cascade" }),
  data: giorno("data").notNull(),
  fonte: text("fonte", { enum: ["manuale", "perizia", "omi", "acquisto"] }).notNull(),
  valore: euro("valore").notNull(),
  valoreMin: euro("valore_min"),
  valoreMax: euro("valore_max"),
  riferimento: boolean("riferimento").notNull().default(false),
  note: text("note"),
  documentoId: text("documento_id"),
});

/** Quotazioni OMI importate (dati pubblici, non legati a un workspace). Fase 2. */
export const quotazioniOmi = pgTable("quotazioni_omi", {
  id: id(),
  semestre: text("semestre").notNull(),
  comune: text("comune").notNull(),
  zona: text("zona").notNull(),
  tipologia: text("tipologia").notNull(),
  statoConservativo: text("stato_conservativo"),
  eurMqMin: euro("eur_mq_min").notNull(),
  eurMqMax: euro("eur_mq_max").notNull(),
});

// ---------------------------------------------------------------- Condominio

export const condomini = pgTable("condomini", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  nome: text("nome").notNull(),
  codiceFiscale: text("codice_fiscale"),
  indirizzo: text("indirizzo"),
  note: text("note"),
  creatoIl: creato(),
});

/** Collega le unità del cliente al condominio, con i millesimi di proprietà. */
export const unitaCondominio = pgTable("unita_condominio", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  condominioId: text("condominio_id")
    .notNull()
    .references(() => condomini.id, { onDelete: "cascade" }),
  unitaId: text("unita_id")
    .notNull()
    .references(() => unita.id, { onDelete: "cascade" }),
  millesimi: numeric("millesimi", { precision: 9, scale: 3, mode: "number" }),
});

export const amministratori = pgTable("amministratori", {
  id: id(),
  workspaceId: ws(),
  condominioId: text("condominio_id")
    .notNull()
    .references(() => condomini.id, { onDelete: "cascade" }),
  studio: text("studio").notNull(),
  email: text("email"),
  pec: text("pec"),
  telefono: text("telefono"),
  iban: text("iban"),
  dal: giorno("dal").notNull(),
  al: giorno("al"),
});

export const rateCondominiali = pgTable("rate_condominiali", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  condominioId: text("condominio_id")
    .notNull()
    .references(() => condomini.id, { onDelete: "cascade" }),
  unitaId: text("unita_id").references(() => unita.id),
  tipo: text("tipo", { enum: ["ordinaria", "straordinaria", "conguaglio"] }).notNull(),
  descrizione: text("descrizione").notNull(),
  importo: euro("importo").notNull(),
  scadenza: giorno("scadenza").notNull(),
  pagataIl: giorno("pagata_il"),
  quotaInquilino: euro("quota_inquilino"),
  iban: text("iban"),
  esercizioId: text("esercizio_id"),
  documentoId: text("documento_id"),
  comunicazioneId: text("comunicazione_id"),
});

export const esercizi = pgTable("esercizi", {
  id: id(),
  workspaceId: ws(),
  condominioId: text("condominio_id")
    .notNull()
    .references(() => condomini.id, { onDelete: "cascade" }),
  anno: integer("anno").notNull(),
  tipo: text("tipo", { enum: ["preventivo", "consuntivo"] }).notNull(),
  approvatoIl: giorno("approvato_il"),
  stato: text("stato", { enum: ["da_verificare", "confermato"] }).notNull().default("da_verificare"),
  documentoId: text("documento_id"),
});

export const righeRiparto = pgTable("righe_riparto", {
  id: id(),
  workspaceId: ws(),
  esercizioId: text("esercizio_id")
    .notNull()
    .references(() => esercizi.id, { onDelete: "cascade" }),
  nome: text("nome").notNull(),
  scala: text("scala"),
  interno: text("interno"),
  millesimi: numeric("millesimi", { precision: 9, scale: 3, mode: "number" }),
  totale: euro("totale"),
  unitaId: text("unita_id").references(() => unita.id),
  abbinamentoConfermato: boolean("abbinamento_confermato").notNull().default(false),
});

export const vociRiparto = pgTable("voci_riparto", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  rigaId: text("riga_id")
    .notNull()
    .references(() => righeRiparto.id, { onDelete: "cascade" }),
  voce: text("voce").notNull(),
  tabella: text("tabella"),
  millesimi: numeric("millesimi", { precision: 9, scale: 3, mode: "number" }),
  importo: euro("importo").notNull(),
  pagina: integer("pagina"),
});

// ---------------------------------------------------------------- Locazioni

export const inquilini = pgTable("inquilini", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  tipo: text("tipo", { enum: ["persona", "societa"] }).notNull().default("persona"),
  nome: text("nome").notNull(),
  codiceFiscale: text("codice_fiscale"),
  partitaIva: text("partita_iva"),
  nascita: text("nascita"),
  residenza: text("residenza"),
  email: text("email"),
  pec: text("pec"),
  telefono: text("telefono"),
  iban: text("iban"),
  legaleRappresentante: text("legale_rappresentante"),
  archiviatoIl: giorno("archiviato_il"),
  creatoIl: creato(),
});

export const PROFILI_CONTRATTO = ["lungo", "commerciale", "breve"] as const;

export const contratti = pgTable("contratti", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  /** Vuota = contratto importato ancora da assegnare a un immobile (escluso da calcoli e scadenze). */
  unitaId: text("unita_id").references(() => unita.id),
  profilo: text("profilo", { enum: PROFILI_CONTRATTO }).notNull(),
  tipo: text("tipo").notNull(),
  dataInizio: giorno("data_inizio").notNull(),
  dataFine: giorno("data_fine").notNull(),
  regime: text("regime", { enum: ["cedolare", "ordinario", "iva"] }).notNull(),
  aliquotaCedolare: numeric("aliquota_cedolare", { precision: 5, scale: 2, mode: "number" }),
  estremiRegistrazione: text("estremi_registrazione"),
  dataRegistrazione: giorno("data_registrazione"),
  istat: boolean("istat").notNull().default(false),
  istatPercentuale: numeric("istat_percentuale", { precision: 5, scale: 2, mode: "number" }),
  giornoPagamento: integer("giorno_pagamento").notNull().default(5),
  cin: text("cin"),
  /** Durata in mesi dei rinnovi taciti successivi (vuota = dalla regola del tipo; 0 = nessun rinnovo tacito). */
  rinnovoMesi: integer("rinnovo_mesi"),
  /** Mesi di preavviso per la disdetta (vuota = dalla regola del tipo). */
  preavvisoMesi: integer("preavviso_mesi"),
  stato: text("stato", { enum: ["attivo", "cessato"] }).notNull().default("attivo"),
  cessatoIl: giorno("cessato_il"),
  note: text("note"),
  documentoId: text("documento_id"),
  creatoIl: creato(),
});

export const contrattiInquilini = pgTable("contratti_inquilini", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  contrattoId: text("contratto_id")
    .notNull()
    .references(() => contratti.id, { onDelete: "cascade" }),
  inquilinoId: text("inquilino_id")
    .notNull()
    .references(() => inquilini.id),
  ruolo: text("ruolo", { enum: ["conduttore", "co_conduttore", "garante", "occupante"] })
    .notNull()
    .default("conduttore"),
  dal: giorno("dal").notNull(),
  al: giorno("al"),
});

export const versioniCanone = pgTable("versioni_canone", {
  id: id(),
  workspaceId: ws(),
  contrattoId: text("contratto_id")
    .notNull()
    .references(() => contratti.id, { onDelete: "cascade" }),
  importoMensile: euro("importo_mensile").notNull(),
  causale: text("causale", { enum: ["iniziale", "istat", "rinegoziazione", "riduzione", "altro"] }).notNull(),
  dal: giorno("dal").notNull(),
  al: giorno("al"),
});

export const garanzie = pgTable("garanzie", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  contrattoId: text("contratto_id").references(() => contratti.id, { onDelete: "cascade" }),
  inquilinoId: text("inquilino_id").references(() => inquilini.id),
  tipo: text("tipo", { enum: ["deposito", "fideiussione_bancaria", "fideiussione_assicurativa", "garante"] }).notNull(),
  importo: euro("importo"),
  descrizione: text("descrizione"),
  versataIl: giorno("versata_il"),
  scadenza: giorno("scadenza"),
  restituitaIl: giorno("restituita_il"),
  documentoId: text("documento_id"),
});

export const noteInquilini = pgTable("note_inquilini", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  inquilinoId: text("inquilino_id")
    .notNull()
    .references(() => inquilini.id, { onDelete: "cascade" }),
  data: giorno("data").notNull(),
  canale: text("canale").notNull(),
  testo: text("testo").notNull(),
  autore: text("autore"),
  richiestaIntervento: boolean("richiesta_intervento").notNull().default(false),
  comunicazioneId: text("comunicazione_id"),
  creatoIl: creato(),
});

export const prenotazioni = pgTable("prenotazioni", {
  id: id(),
  workspaceId: ws(),
  unitaId: text("unita_id")
    .notNull()
    .references(() => unita.id),
  canale: text("canale").notNull(),
  ospite: text("ospite"),
  arrivo: giorno("arrivo").notNull(),
  partenza: giorno("partenza").notNull(),
  lordo: euro("lordo").notNull(),
  commissione: euro("commissione"),
  tassaSoggiorno: euro("tassa_soggiorno"),
});

// ---------------------------------------------------------------- Denaro e scadenze

/**
 * Registro unico del denaro. I canoni e le rate generano voci "previste" calcolate al volo;
 * un Movimento è ciò che è avvenuto davvero (incasso, pagamento).
 */
export const movimenti = pgTable(
  "movimenti",
  {
    id: id(),
    workspaceId: ws(),
    data: giorno("data").notNull(),
    importo: euro("importo").notNull(),
    direzione: text("direzione", { enum: ["entrata", "uscita"] }).notNull(),
    categoria: text("categoria").notNull(),
    descrizione: text("descrizione"),
    immobileId: text("immobile_id").references(() => immobili.id),
    soggettoId: text("soggetto_id").references(() => soggetti.id),
    origineTipo: text("origine_tipo"),
    origineId: text("origine_id"),
    competenza: text("competenza"),
    creatoIl: creato(),
  },
  (t) => [index("movimenti_origine_idx").on(t.origineTipo, t.origineId, t.competenza)],
);

/** Scadenze inserite a mano. Le altre (canoni, rate, garanzie, documenti, imposte) sono calcolate. */
export const scadenze = pgTable("scadenze", {
  id: id(),
  workspaceId: ws(),
  data: giorno("data").notNull(),
  titolo: text("titolo").notNull(),
  categoria: text("categoria").notNull(),
  importo: euro("importo"),
  immobileId: text("immobile_id").references(() => immobili.id),
  fattaIl: giorno("fatta_il"),
  note: text("note"),
  comunicazioneId: text("comunicazione_id"),
});

/** Scadenze calcolate segnate come fatte (chiave = tipo:id:periodo). */
export const scadenzeChiuse = pgTable(
  "scadenze_chiuse",
  {
    id: id(),
    workspaceId: ws(),
    chiave: text("chiave").notNull(),
    chiusaIl: giorno("chiusa_il").notNull(),
  },
  (t) => [uniqueIndex("scadenze_chiuse_idx").on(t.workspaceId, t.chiave)],
);

export const parametriFiscali = pgTable("parametri_fiscali", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  anno: integer("anno").notNull(),
  comune: text("comune"),
  aliquotaImuPerMille: numeric("aliquota_imu_per_mille", { precision: 6, scale: 3, mode: "number" }).notNull(),
  note: text("note"),
});

// ---------------------------------------------------------------- Documenti e posta

export const documenti = pgTable("documenti", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  nomeFile: text("nome_file").notNull(),
  mime: text("mime").notNull(),
  percorso: text("percorso").notNull(),
  dimensione: integer("dimensione").notNull(),
  tipo: text("tipo"),
  immobileId: text("immobile_id").references(() => immobili.id),
  contrattoId: text("contratto_id").references(() => contratti.id),
  inquilinoId: text("inquilino_id").references(() => inquilini.id),
  condominioId: text("condominio_id").references(() => condomini.id),
  comunicazioneId: text("comunicazione_id"),
  scadenza: giorno("scadenza"),
  statoEstrazione: text("stato_estrazione", {
    enum: ["nessuna", "in_corso", "da_confermare", "confermata", "scartata", "errore"],
  })
    .notNull()
    .default("nessuna"),
  estrazione: jsonb("estrazione"),
  erroreEstrazione: text("errore_estrazione"),
  creatoIl: creato(),
});

export const casellePosta = pgTable("caselle_posta", {
  id: id(),
  seq: seq(),
  workspaceId: ws(),
  nome: text("nome").notNull(),
  tipo: text("tipo", { enum: ["pec", "gmail", "imap"] }).notNull(),
  host: text("host").notNull(),
  porta: integer("porta").notNull().default(993),
  utente: text("utente").notNull(),
  passwordCifrata: text("password_cifrata").notNull(),
  cartella: text("cartella").notNull().default("INBOX"),
  filtroMittenti: boolean("filtro_mittenti").notNull().default(true),
  ultimoUid: integer("ultimo_uid"),
  ultimaSync: timestamp("ultima_sync", { withTimezone: true }),
  ultimoErrore: text("ultimo_errore"),
});

export const comunicazioni = pgTable(
  "comunicazioni",
  {
    id: id(),
    workspaceId: ws(),
    casellaId: text("casella_id").references(() => casellePosta.id, { onDelete: "set null" }),
    canale: text("canale", { enum: ["pec", "gmail", "email", "upload"] }).notNull(),
    messageId: text("message_id"),
    mittente: text("mittente").notNull(),
    oggetto: text("oggetto").notNull(),
    testo: text("testo"),
    ricevutaIl: timestamp("ricevuta_il", { withTimezone: true }).notNull(),
    condominioId: text("condominio_id").references(() => condomini.id),
    inquilinoId: text("inquilino_id").references(() => inquilini.id),
    stato: text("stato", { enum: ["nuova", "confermata", "scartata"] }).notNull().default("nuova"),
  },
  (t) => [uniqueIndex("comunicazioni_msg_idx").on(t.workspaceId, t.messageId)],
);

// ---------------------------------------------------------------- Preferenze di visualizzazione

export const MODI_ORDINE = ["predefinito", "alfabetico", "inserimento", "manuale"] as const;

/** Come è ordinato ogni elenco (es. "costi:<immobileId>"); con "manuale" l'ordine trascinato degli id. */
export const ordinamenti = pgTable(
  "ordinamenti",
  {
    workspaceId: ws(),
    lista: text("lista").notNull(),
    modo: text("modo", { enum: MODI_ORDINE }).notNull().default("predefinito"),
    ordine: jsonb("ordine").$type<string[]>().notNull().default([]),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.lista] })],
);
