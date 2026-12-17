/** Modelli CSV per l'importazione: colonne, esempi e istruzioni da dare a un LLM. Usato sia dal server sia dal browser. */

export type IdModello = "immobili" | "condomini" | "rate" | "riparti" | "inquilini" | "contratti";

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
  inquilini: {
    id: "inquilini",
    titolo: "Inquilini (anagrafica)",
    riga: "Una riga per persona o società: conduttori, co-conduttori e garanti.",
    descrizione: "Dati anagrafici e recapiti di inquilini e garanti.",
    colonne: [
      { nome: "inquilino", obbligatoria: true, descrizione: "Nome e cognome, oppure ragione sociale" },
      { nome: "tipo", descrizione: "Persona fisica o società (vuoto = persona)", valori: ["persona", "societa"] },
      { nome: "codice_fiscale", descrizione: "Codice fiscale (serve a riconoscerlo nei contratti e a evitare doppioni)" },
      { nome: "partita_iva", descrizione: "Partita IVA (società o professionisti)" },
      { nome: "nascita", descrizione: "Luogo e data di nascita, es. Milano, 1985-03-12" },
      { nome: "residenza", descrizione: "Indirizzo di residenza o sede legale" },
      { nome: "email", descrizione: "Email (serve a riconoscere le sue comunicazioni nella posta)" },
      { nome: "telefono", descrizione: "Telefono" },
      { nome: "iban", descrizione: "IBAN da cui paga o per la restituzione del deposito" },
      { nome: "legale_rappresentante", descrizione: "Per le società: nome del legale rappresentante" },
    ],
    esempio: [
      { inquilino: "Marco Esposito", tipo: "persona", codice_fiscale: "SPSMRC85C12F205Z", nascita: "Milano, 1985-03-12", residenza: "Via Roma 10, Milano", email: "marco.esposito@example.com", telefono: "333 1234567" },
      { inquilino: "Alfa Consulting S.r.l.", tipo: "societa", partita_iva: "01234567890", residenza: "Corso Italia 5, Milano", email: "amministrazione@alfa.example", legale_rappresentante: "Giulia Neri" },
    ],
    note: ["Importa gli inquilini prima dei contratti: nei contratti si richiamano per codice fiscale, partita IVA o nome."],
  },
  contratti: {
    id: "contratti",
    titolo: "Contratti di locazione",
    riga: "Una riga per contratto.",
    descrizione: "Condizioni, conduttori, garante, canone iniziale e attuale, deposito o fideiussione, registrazione. L'immobile si sceglie nell'anteprima da un menu (o dopo, dalla pagina Contratti).",
    colonne: [
      { nome: "immobile", descrizione: "Facoltativa: nome o indirizzo dell'immobile come in app; serve solo a precompilare il menu dell'anteprima" },
      { nome: "unita", descrizione: "Facoltativa: unità dell'immobile, es. Appartamento" },
      { nome: "profilo", obbligatoria: true, descrizione: "Tipo di locazione", valori: ["lungo", "commerciale", "breve"] },
      { nome: "tipo", obbligatoria: true, descrizione: "Es. 4+4 libero, 3+2 concordato, Transitorio, 6+6 commerciale, Locazione turistica" },
      { nome: "data_inizio", obbligatoria: true, descrizione: "Decorrenza del contratto" },
      { nome: "data_fine", descrizione: "Scadenza del primo periodo (obbligatoria salvo profilo breve)" },
      { nome: "regime", obbligatoria: true, descrizione: "Regime fiscale", valori: ["cedolare", "ordinario", "iva"] },
      { nome: "aliquota_cedolare", descrizione: "Per la cedolare: 21 o 10" },
      { nome: "istat", descrizione: "Aggiornamento ISTAT previsto?", valori: ["si", "no"] },
      { nome: "istat_percentuale", descrizione: "Percentuale della variazione ISTAT applicata, es. 75 o 100" },
      { nome: "giorno_pagamento", descrizione: "Giorno del mese entro cui si paga il canone (vuoto = 5)" },
      { nome: "canone_iniziale", descrizione: "Canone mensile alla firma, in euro (obbligatorio salvo profilo breve)" },
      { nome: "canone_attuale", descrizione: "Canone mensile attuale, se diverso da quello iniziale" },
      { nome: "canone_attuale_dal", descrizione: "Da quando vale il canone attuale (obbligatoria se c'è canone_attuale)" },
      { nome: "causale_canone_attuale", descrizione: "Motivo del cambio (vuoto = istat)", valori: ["istat", "rinegoziazione", "riduzione", "altro"] },
      { nome: "conduttore_1", descrizione: "Conduttore principale: codice fiscale / partita IVA o nome come negli inquilini (obbligatorio salvo profilo breve)" },
      { nome: "conduttore_2", descrizione: "Co-conduttore (vuoto se non c'è)" },
      { nome: "conduttore_3", descrizione: "Altro co-conduttore (vuoto se non c'è)" },
      { nome: "garante", descrizione: "Garante: codice fiscale o nome come negli inquilini (vuoto se non c'è)" },
      { nome: "garanzia_tipo", descrizione: "Tipo di garanzia (vuoto = nessuna)", valori: ["deposito", "fideiussione_bancaria", "fideiussione_assicurativa", "garante"] },
      { nome: "garanzia_importo", descrizione: "Importo del deposito o della fideiussione in euro" },
      { nome: "garanzia_versata_il", descrizione: "Data di versamento o rilascio" },
      { nome: "garanzia_scadenza", descrizione: "Scadenza della fideiussione" },
      { nome: "garanzia_descrizione", descrizione: "Es. banca emittente, numero polizza, interessi" },
      { nome: "estremi_registrazione", descrizione: "Es. serie 3T n. 12345, ufficio di Milano" },
      { nome: "data_registrazione", descrizione: "Data di registrazione all'Agenzia delle Entrate" },
      { nome: "cin", descrizione: "Codice identificativo nazionale (affitti brevi)" },
      { nome: "note", descrizione: "Note libere" },
    ],
    esempio: [
      { immobile: "Via Roma 10 - App. 3", unita: "Appartamento", profilo: "lungo", tipo: "4+4 libero", data_inizio: "2023-02-01", data_fine: "2027-01-31", regime: "cedolare", aliquota_cedolare: "21", istat: "no", giorno_pagamento: "5", canone_iniziale: "1100", canone_attuale: "1150", canone_attuale_dal: "2025-02-01", causale_canone_attuale: "rinegoziazione", conduttore_1: "SPSMRC85C12F205Z", garanzia_tipo: "deposito", garanzia_importo: "3300", garanzia_versata_il: "2023-01-25", estremi_registrazione: "Serie 3T n. 1234", data_registrazione: "2023-02-20" },
      { profilo: "commerciale", tipo: "6+6 ufficio", data_inizio: "2022-09-01", data_fine: "2028-08-31", regime: "iva", istat: "si", istat_percentuale: "75", canone_iniziale: "2400", conduttore_1: "01234567890", garanzia_tipo: "fideiussione_bancaria", garanzia_importo: "7200", garanzia_scadenza: "2028-08-31", garanzia_descrizione: "Banca Esempio, n. 998877" },
    ],
    note: [
      "Conduttori e garante devono già esistere tra gli inquilini (importa prima gli inquilini).",
      "Nell'anteprima scegli l'immobile di ogni contratto da un menu; se lo lasci vuoto il contratto va in «Da assegnare» nella pagina Contratti e lo assegni dopo.",
    ],
  },
};

export const ELENCO_MODELLI: Modello[] = [MODELLI.immobili, MODELLI.condomini, MODELLI.rate, MODELLI.riparti, MODELLI.inquilini, MODELLI.contratti];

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
