const MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const MESI_LUNGHI = [
  "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
  "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre",
];

const eur0 = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0, useGrouping: "always" } as Intl.NumberFormatOptions);
const eur2 = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", useGrouping: "always" } as Intl.NumberFormatOptions);
const num = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 3, useGrouping: "always" } as Intl.NumberFormatOptions);

export const euro = (n: number | null | undefined) => (n == null ? "–" : eur0.format(n));
export const euroC = (n: number | null | undefined) => (n == null ? "–" : eur2.format(n));
export const numero = (n: number | null | undefined) => (n == null ? "–" : num.format(n));

export function data(s: string | null | undefined): string {
  if (!s) return "–";
  const [y, m, d] = s.split("-").map(Number);
  return `${d} ${MESI[m - 1]} ${y}`;
}

export function dataBreve(s: string): { giorno: number; mese: string } {
  const [, m, d] = s.split("-").map(Number);
  return { giorno: d, mese: MESI[m - 1] };
}

export function nomeMese(mese: string): string {
  const [y, m] = mese.split("-").map(Number);
  return `${MESI_LUNGHI[m - 1]} ${y}`;
}

export function meseBreve(mese: string): string {
  return MESI[Number(mese.slice(5, 7)) - 1];
}

export const ETICHETTE: Record<string, string> = {
  locato: "Locato",
  breve: "Affitto breve",
  sfitto: "Sfitto",
  uso_proprio: "Uso proprio",
  ristrutturazione: "In ristrutturazione",
  proprieta: "Proprietà",
  usufrutto: "Usufrutto",
  nuda_proprieta: "Nuda proprietà",
  abitazione: "Diritto di abitazione",
  lungo: "Lungo termine",
  commerciale: "Commerciale",
  cedolare: "Cedolare secca",
  ordinario: "Regime ordinario",
  iva: "Con IVA",
  persona: "Persona fisica",
  societa: "Società",
  deposito: "Deposito cauzionale",
  fideiussione_bancaria: "Fideiussione bancaria",
  fideiussione_assicurativa: "Fideiussione assicurativa",
  garante: "Garante",
  conduttore: "Conduttore",
  co_conduttore: "Co-conduttore",
  occupante: "Occupante",
  ordinaria: "Ordinaria",
  straordinaria: "Straordinaria",
  conguaglio: "Conguaglio",
  preventivo: "Preventivo",
  consuntivo: "Consuntivo",
  prezzo: "Prezzo",
  imposta_registro: "Imposta di registro",
  ipotecaria_catastale: "Imposte ipotecaria e catastale",
  notaio: "Notaio",
  agenzia: "Agenzia",
  mutuo: "Spese del mutuo",
  lavori_iniziali: "Lavori iniziali",
  altro: "Altro",
  manuale: "Stima manuale",
  perizia: "Perizia",
  omi: "Stima OMI",
  acquisto: "Prezzo di acquisto",
  iniziale: "Canone iniziale",
  istat: "Aggiornamento ISTAT",
  rinegoziazione: "Rinegoziazione",
  riduzione: "Riduzione",
  proprietario: "Proprietario",
  inquilino: "Inquilino",
  condominio: "Condominio",
  pec: "PEC",
  gmail: "Gmail",
  email: "Email",
  upload: "Caricamento",
  imap: "IMAP",
};

export const et = (k: string | null | undefined) => (k ? ETICHETTE[k] ?? k : "–");

const numCampo = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 6 });

/** Valore precompilato di una casella numerica: "1.278,23" (virgola decimale, punto migliaia). */
export function numIt(v: number | string | null | undefined): string {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "string") return v;
  return Number.isFinite(v) ? numCampo.format(v) : "";
}
