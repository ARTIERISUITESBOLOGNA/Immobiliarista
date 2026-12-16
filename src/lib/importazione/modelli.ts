/** Modelli CSV per l'importazione: colonne, esempi e istruzioni da dare a un LLM. Usato sia dal server sia dal browser. */

export type IdModello = "immobili" | "condomini" | "rate" | "riparti";

export type Colonna = { nome: string; obbligatoria?: boolean; descrizione: string; valori?: string[] };

export type Modello = {
  id: IdModello;
  titolo: string;
  riga: string;
  descrizione: string;
  colonne: Colonna[];
  esempio: Record<string, string>[];
  note: string[];
};

const titolari = Array.from({ length: 4 }, (_, i) => i + 1).flatMap((n): Colonna[] => [
  { nome: `titolare_${n}`, descrizione: `Titolare ${n}: codice fiscale / partita IVA oppure nome esatto come in Titolari${n === 1 ? "" : " (vuoto se non c'è)"}` },
  { nome: `diritto_${n}`, descrizione: "Diritto del titolare (vuoto = proprietà)", valori: ["proprieta", "nuda_proprieta", "usufrutto", "abitazione"] },
  { nome: `quota_${n}`, descrizione: "Percentuale, es. 50 (vuota = 100 se c'è un solo titolare)" },
  { nome: `abitazione_principale_${n}`, descrizione: "È l'abitazione principale di questo titolare?", valori: ["si", "no"] },
]);

export const MODELLI: Record<IdModello, Modello> = {
  immobili: {
    id: "immobili",
    titolo: "Immobili e catasto",
    riga: "Una riga per unità catastale. Più righe con lo stesso «immobile» diventano unità dello stesso immobile (es. appartamento + box).",
    descrizione: "Anagrafica, dati catastali, titolari e quote.",
    colonne: [
      { nome: "immobile", obbligatoria: true, descrizione: "Nome breve dell'immobile, es. «Via Roma 10 - App. 3». Uguale su tutte le righe dello stesso immobile" },
      { nome: "indirizzo", obbligatoria: true, descrizione: "Via e numero civico" },
      { nome: "comune", obbligatoria: true, descrizione: "Comune" },
      { nome: "provincia", descrizione: "Sigla, es. MI" },
      { nome: "cap", descrizione: "CAP" },
      { nome: "tipologia", descrizione: "Es. Appartamento, Box, Negozio, Ufficio" },
      { nome: "superficie_mq", descrizione: "Superficie commerciale in m²" },
      { nome: "data_acquisto", obbligatoria: true, descrizione: "Data del rogito" },
      { nome: "stato", descrizione: "Uso attuale dalla data di acquisto (vuoto = da inserire poi nei Periodi)", valori: ["locato", "breve", "sfitto", "uso_proprio", "ristrutturazione"] },
      { nome: "prezzo_acquisto", descrizione: "Prezzo dell'atto in euro" },
      { nome: "note_immobile", descrizione: "Note libere" },
      { nome: "unita", descrizione: "Nome dell'unità, es. Appartamento, Box (vuoto = tipologia)" },
      { nome: "scala", descrizione: "Scala" },
      { nome: "interno", descrizione: "Interno" },
      { nome: "comune_catastale", descrizione: "Codice o nome del comune catastale, es. F205" },
      { nome: "sezione", descrizione: "Sezione urbana" },
      { nome: "foglio", descrizione: "Foglio" },
      { nome: "particella", descrizione: "Particella (mappale)" },
      { nome: "subalterno", descrizione: "Subalterno" },
      { nome: "categoria", obbligatoria: true, descrizione: "Categoria catastale, es. A/2, C/6, C/1" },
      { nome: "classe", descrizione: "Classe" },
      { nome: "consistenza", descrizione: "Es. 5 vani, 18 m²" },
      { nome: "rendita", obbligatoria: true, descrizione: "Rendita catastale in euro (non rivalutata)" },
      { nome: "superficie_catastale", descrizione: "Superficie catastale in m²" },
      { nome: "catasto_dal", descrizione: "Da quando valgono questi dati catastali (vuoto = data di acquisto)" },
      ...titolari,
      { nome: "quote_dal", descrizione: "Da quando valgono queste quote (vuoto = data di acquisto)" },
    ],
    esempio: [
      { immobile: "Via Roma 10 - App. 3", indirizzo: "Via Roma 10", comune: "Milano", provincia: "MI", cap: "20121", tipologia: "Appartamento", superficie_mq: "85", data_acquisto: "2019-05-14", stato: "locato", prezzo_acquisto: "320000", unita: "Appartamento", scala: "B", interno: "3", comune_catastale: "F205", foglio: "435", particella: "112", subalterno: "7", categoria: "A/2", classe: "4", consistenza: "4,5 vani", rendita: "1278.23", titolare_1: "RSSMRA70A01F205X", quota_1: "50", titolare_2: "Laura Bianchi", quota_2: "50" },
      { immobile: "Via Roma 10 - App. 3", indirizzo: "Via Roma 10", comune: "Milano", provincia: "MI", data_acquisto: "2019-05-14", unita: "Box", comune_catastale: "F205", foglio: "435", particella: "112", subalterno: "21", categoria: "C/6", classe: "7", consistenza: "14 m²", rendita: "152.10", titolare_1: "RSSMRA70A01F205X", quota_1: "50", titolare_2: "Laura Bianchi", quota_2: "50" },
    ],
    note: [
      "I titolari non presenti nell'app non vengono creati: l'unità viene importata senza quote e la titolarità va inserita a mano dopo l'importazione.",
      "Le quote di proprietà più nuda proprietà di ogni unità devono sommare a 100.",
    ],
  },
  condomini: {
    id: "condomini",
    titolo: "Condomini e amministratori",
    riga: "Una riga per ogni tua unità nel condominio (una riga sola senza immobile se vuoi solo l'anagrafica).",
    descrizione: "Anagrafica del condominio, amministratore in carica, unità collegate e millesimi.",
    colonne: [
      { nome: "condominio", obbligatoria: true, descrizione: "Nome del condominio, es. Condominio Via Roma 10" },
      { nome: "codice_fiscale", descrizione: "Codice fiscale del condominio" },
      { nome: "indirizzo", descrizione: "Indirizzo" },
      { nome: "note", descrizione: "Note libere" },
      { nome: "amministratore", descrizione: "Nome dello studio o dell'amministratore" },
      { nome: "email", descrizione: "Email dell'amministratore (serve a riconoscere le sue comunicazioni)" },
      { nome: "pec", descrizione: "PEC dell'amministratore" },
      { nome: "telefono", descrizione: "Telefono" },
      { nome: "iban", descrizione: "IBAN del condominio per le rate" },
      { nome: "amministratore_dal", descrizione: "Data di nomina (vuoto = oggi; obbligatoria se cambia amministratore)" },
      { nome: "immobile", descrizione: "Nome dell'immobile come in app" },
      { nome: "unita", descrizione: "Nome dell'unità dell'immobile (vuoto se l'immobile ha una sola unità)" },
      { nome: "millesimi", descrizione: "Millesimi di proprietà dell'unità" },
    ],
    esempio: [
      { condominio: "Condominio Via Roma 10", codice_fiscale: "97123450158", indirizzo: "Via Roma 10, Milano", amministratore: "Studio Verdi Amministrazioni", email: "info@studioverdi.example", pec: "studioverdi@pec.example", telefono: "02 1234567", iban: "IT60X0542811101000000123456", amministratore_dal: "2022-01-01", immobile: "Via Roma 10 - App. 3", unita: "Appartamento", millesimi: "42,5" },
      { condominio: "Condominio Via Roma 10", immobile: "Via Roma 10 - App. 3", unita: "Box", millesimi: "3,2" },
    ],
    note: ["Gli immobili devono già esistere nell'app (importa prima gli immobili)."],
  },
  rate: {
    id: "rate",
    titolo: "Rate condominiali",
    riga: "Una riga per rata.",
    descrizione: "Rate ordinarie, straordinarie e conguagli con scadenza e pagamento.",
    colonne: [
      { nome: "condominio", obbligatoria: true, descrizione: "Nome del condominio come in app" },
      { nome: "immobile", descrizione: "Immobile a cui si riferisce la rata (vuoto = rata del condominio non legata a un'unità)" },
      { nome: "unita", descrizione: "Unità dell'immobile (vuoto se l'immobile ha una sola unità)" },
      { nome: "tipo", descrizione: "Tipo di rata (vuoto = ordinaria)", valori: ["ordinaria", "straordinaria", "conguaglio"] },
      { nome: "descrizione", obbligatoria: true, descrizione: "Es. Rata 1/4 esercizio 2025" },
      { nome: "importo", obbligatoria: true, descrizione: "Importo in euro" },
      { nome: "scadenza", obbligatoria: true, descrizione: "Data di scadenza" },
      { nome: "pagata_il", descrizione: "Data di pagamento (vuoto = da pagare)" },
      { nome: "quota_inquilino", descrizione: "Parte a carico dell'inquilino in euro" },
      { nome: "iban", descrizione: "IBAN per il pagamento, se diverso da quello del condominio" },
    ],
    esempio: [
      { condominio: "Condominio Via Roma 10", immobile: "Via Roma 10 - App. 3", unita: "Appartamento", tipo: "ordinaria", descrizione: "Rata 1/4 esercizio 2026", importo: "450", scadenza: "2026-01-31", pagata_il: "2026-01-28", quota_inquilino: "120" },
      { condominio: "Condominio Via Roma 10", immobile: "Via Roma 10 - App. 3", unita: "Appartamento", tipo: "straordinaria", descrizione: "Rifacimento facciata 1/2", importo: "1850,00", scadenza: "2026-03-31" },
    ],
    note: ["Il condominio deve già esistere nell'app."],
  },
  riparti: {
    id: "riparti",
    titolo: "Riparti per voce (spese della tua unità)",
    riga: "Una riga per voce di spesa. Le righe con stesso condominio, anno, tipo e unità formano un riparto.",
    descrizione: "Le spese della tua unità divise per voce, da preventivo o consuntivo.",
    colonne: [
      { nome: "condominio", obbligatoria: true, descrizione: "Nome del condominio come in app" },
      { nome: "anno", obbligatoria: true, descrizione: "Anno dell'esercizio, es. 2025 (per esercizi a cavallo usa l'anno di inizio)" },
      { nome: "tipo", obbligatoria: true, descrizione: "Preventivo o consuntivo", valori: ["preventivo", "consuntivo"] },
      { nome: "immobile", obbligatoria: true, descrizione: "Nome dell'immobile come in app" },
      { nome: "unita", descrizione: "Unità dell'immobile (vuoto se l'immobile ha una sola unità)" },
      { nome: "voce", obbligatoria: true, descrizione: "Voce di spesa, es. Pulizie scale, Riscaldamento, Ascensore" },
      { nome: "importo", obbligatoria: true, descrizione: "Importo della voce per la tua unità, in euro" },
      { nome: "tabella", descrizione: "Tabella millesimale, es. A - Proprietà" },
      { nome: "millesimi", descrizione: "Millesimi della tua unità per questa voce" },
    ],
    esempio: [
      { condominio: "Condominio Via Roma 10", anno: "2025", tipo: "consuntivo", immobile: "Via Roma 10 - App. 3", unita: "Appartamento", voce: "Pulizie scale", importo: "210,40", tabella: "B - Scale", millesimi: "38,2" },
      { condominio: "Condominio Via Roma 10", anno: "2025", tipo: "consuntivo", immobile: "Via Roma 10 - App. 3", unita: "Appartamento", voce: "Riscaldamento", importo: "980", tabella: "C - Riscaldamento", millesimi: "41" },
    ],
    note: ["Il condominio deve già esistere; se l'unità non è ancora collegata al condominio viene collegata."],
  },
};

export const ELENCO_MODELLI: Modello[] = [MODELLI.immobili, MODELLI.condomini, MODELLI.rate, MODELLI.riparti];

function cella(v: string): string {
  return /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** Testo CSV (separatore ;) con intestazione ed eventualmente le righe di esempio. */
export function csvModello(m: Modello, conEsempio: boolean): string {
  const righe = [m.colonne.map((c) => c.nome).join(";")];
  if (conEsempio) for (const e of m.esempio) righe.push(m.colonne.map((c) => cella(e[c.nome] ?? "")).join(";"));
  return righe.join("\r\n") + "\r\n";
}

/** Istruzioni da incollare in un LLM insieme ai documenti, per ottenere un CSV pronto da importare. */
export function istruzioniLlm(m: Modello): string {
  const colonne = m.colonne
    .map((c) => `- ${c.nome}${c.obbligatoria ? " (obbligatoria)" : ""}: ${c.descrizione}${c.valori ? `. Valori ammessi: ${c.valori.join(", ")}` : ""}`)
    .join("\n");
  return `Compila un file CSV «${m.titolo}» per il mio gestionale immobiliare, usando SOLO i dati presenti nei documenti che ti fornisco.

Regole:
- ${m.riga}
- Prima riga: esattamente queste intestazioni, in quest'ordine, separate da punto e virgola (;):
${m.colonne.map((c) => c.nome).join(";")}
- Separatore di campo: punto e virgola (;). Metti tra virgolette i valori che contengono ; o a capo.
- Date nel formato AAAA-MM-GG (es. 2024-03-31).
- Numeri senza separatore delle migliaia e senza simbolo €; decimali con la virgola o con il punto (es. 1250,50).
- Se un dato non è nei documenti lascia la cella vuota: non inventare e non stimare.
- Per le colonne con valori ammessi usa solo quei valori.
${m.note.map((n) => `- ${n}`).join("\n")}

Colonne:
${colonne}

Esempio:
${csvModello(m, true).trim()}

Rispondi con il CSV dentro un unico blocco di codice (\`\`\`csv ... \`\`\`). Dopo il blocco, fuori dal codice, elenca i dati che non hai trovato o di cui non sei sicuro.`;
}
