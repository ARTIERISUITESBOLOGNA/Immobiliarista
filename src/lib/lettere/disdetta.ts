import { AlignmentType, Document, Packer, Paragraph, TextRun } from "docx";
import type { Portafoglio } from "../portafoglio";
import { canoneAl, catastoAl, immobileDiUnita, inquiliniDiContratto, quoteAl } from "../calcoli";
import { statoRinnovo, tappeContratto, type Tappa } from "../rinnovi";
import { aggiungiMesi } from "../date";
import { euroC } from "../formato";

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
/** Data per esteso, come si scrive in una lettera: 31 gennaio 2030. */
function data(s: string): string {
  const [a, m, g] = s.split("-");
  return `${Number(g)} ${MESI[Number(m) - 1]} ${a}`;
}

type P = Portafoglio;
type Contratto = P["contratti"][number];

/** Tipo di lettera: disdetta alla scadenza (libera o finale) o diniego di rinnovo motivato alla prima scadenza. */
export type TipoLettera = "disdetta" | "diniego";

/** Un pezzo di testo: semplice, in grassetto, o un dato che se manca diventa un segnaposto evidenziato. */
type Pezzo = string | { b: string } | { v: string | null | undefined; ph: string };
type Riga = Pezzo[];

const MOTIVI_ABITATIVO = [
  "a) destinare l'immobile ad uso abitativo, commerciale, artigianale o professionale proprio, del coniuge, dei genitori, dei figli o dei parenti entro il secondo grado;",
  "b) il locatore è persona giuridica, società o ente con finalità pubbliche, sociali, mutualistiche, cooperative, assistenziali, culturali o di culto, intende destinare l'immobile a tali attività e offre al conduttore altro immobile idoneo di cui ha la piena disponibilità;",
  "c) il conduttore ha la piena disponibilità di un alloggio libero e idoneo nello stesso comune;",
  "d) l'immobile è compreso in un edificio gravemente danneggiato che deve essere ricostruito o del quale deve essere assicurata la stabilità, e la permanenza del conduttore è di ostacolo ai lavori indispensabili;",
  "e) l'immobile si trova in uno stabile del quale è prevista l'integrale ristrutturazione, o si intende demolirlo o trasformarlo radicalmente per realizzare nuove costruzioni, o (ultimo piano) eseguire sopraelevazioni a norma di legge per le quali è indispensabile lo sgombero;",
  "f) il conduttore, senza che vi sia stata legittima successione nel contratto, non occupa continuativamente l'immobile senza giustificato motivo;",
  "g) il locatore intende vendere l'immobile a terzi e non ha la proprietà di altri immobili ad uso abitativo oltre a quello eventualmente adibito a propria abitazione (al conduttore spetta il diritto di prelazione).",
];

const MOTIVI_COMMERCIALE = [
  "a) adibire l'immobile ad abitazione propria o del coniuge o dei parenti entro il secondo grado in linea retta;",
  "b) adibire l'immobile all'esercizio, in proprio o da parte del coniuge o dei parenti entro il secondo grado in linea retta, di una delle attività indicate all'art. 27 L. 392/1978 (o, per enti pubblici, alle loro finalità istituzionali);",
  "c) demolire l'immobile per ricostruirlo, procedere alla sua integrale ristrutturazione o al completo restauro, o eseguire un intervento previsto da un programma comunale pluriennale di attuazione;",
  "d) ristrutturare l'immobile per rendere la superficie di vendita conforme alla normativa e ai piani comunali sul commercio.",
];

export type DatiLettera = {
  tipo: TipoLettera;
  tappa: Tappa;
  oggetto: string;
  righe: Riga[];
  firme: string[];
  mancanti: string[];
  nomeFile: string;
};

function indirizzoImmobile(p: P, c: Contratto) {
  const imm = immobileDiUnita(p, c.unitaId);
  const u = p.unita.find((x) => x.id === c.unitaId);
  const extra = [u?.scala && `scala ${u.scala}`, u?.interno && `interno ${u.interno}`].filter(Boolean).join(", ");
  return imm ? `${imm.indirizzo}${extra ? `, ${extra}` : ""}, ${imm.cap ? imm.cap + " " : ""}${imm.comune}${imm.provincia ? ` (${imm.provincia})` : ""}` : null;
}

/** Scadenza a cui si riferisce la lettera: quella richiesta, o la prima utile del tipo giusto. */
export function tappaPerLettera(c: Contratto, oggi: string, tipo: TipoLettera, scadenza?: string | null): Tappa | null {
  const tappe = tappeContratto(c, aggiungiMesi(oggi, 12 * 30));
  if (scadenza) return tappe.find((t) => t.data === scadenza && (tipo === "diniego" ? t.tipo === "prima" : t.tipo !== "prima")) ?? null;
  const s = statoRinnovo(c, oggi);
  if (tipo === "diniego") return s.utile?.tipo === "prima" ? s.utile : null;
  return s.libera ?? (s.prossima && s.prossima.tipo !== "prima" ? s.prossima : null);
}

/** Prepara il testo della lettera a partire dai dati di contratto, locatori e conduttori. */
export function preparaLettera(p: P, c: Contratto, oggi: string, tipo: TipoLettera, tappa: Tappa): DatiLettera {
  const s = statoRinnovo(c, oggi);
  const regola = s.regola;
  const commerciale = c.profilo === "commerciale";
  const mancanti: string[] = [];
  const dato = (v: string | null | undefined, ph: string): Pezzo => {
    if (!v) mancanti.push(ph);
    return { v, ph };
  };

  // Parte locatrice: titolari dell'unità alla data, escluso chi ha la sola nuda proprietà.
  const quote = quoteAl(p, c.unitaId, oggi).filter((q) => q.diritto !== "nuda_proprieta");
  const locatori = [...new Map(quote.map((q) => [q.soggettoId, p.soggetti.find((x) => x.id === q.soggettoId)])).values()].filter((x) => !!x);
  const persone = inquiliniDiContratto(p, c.id, oggi);
  const conduttori = persone.filter((x) => x.ruolo === "conduttore" || x.ruolo === "co_conduttore").map((x) => x.inquilino);
  const garanti = persone.filter((x) => x.ruolo === "garante").map((x) => x.inquilino);
  const indImm = indirizzoImmobile(p, c);
  const cat = catastoAl(p, c.unitaId, oggi);
  const deposito = p.garanzie.filter((g) => g.contrattoId === c.id && g.tipo === "deposito" && !g.restituitaIl).reduce((t, g) => t + (g.importo ?? 0), 0);

  const righe: Riga[] = [];
  // Mittente
  if (!locatori.length) righe.push([{ b: "Parte locatrice: " }, dato(null, "nome, codice fiscale e indirizzo del locatore")]);
  for (const l of locatori) {
    const r: Riga = [{ b: l.nome }];
    if (l.tipo === "societa") r.push(", P.IVA ", dato(l.partitaIva ?? l.codiceFiscale, `partita IVA di ${l.nome}`), ", con sede in ", dato(l.indirizzo, `sede di ${l.nome}`), ", in persona del legale rappresentante ", dato(l.legaleRappresentante, `legale rappresentante di ${l.nome}`));
    else r.push(", C.F. ", dato(l.codiceFiscale, `codice fiscale di ${l.nome}`), ", residente in ", dato(l.indirizzo, `residenza di ${l.nome}`));
    if (l.pec) r.push(`, PEC ${l.pec}`);
    righe.push(r);
  }
  righe.push([]);
  // Destinatari
  righe.push([{ b: "Spett.le parte conduttrice" }]);
  if (!conduttori.length) righe.push([dato(null, "nome e indirizzo del conduttore")]);
  for (const i of conduttori) {
    const r: Riga = [{ b: i.nome }];
    if (i.tipo === "societa") r.push(", P.IVA ", dato(i.partitaIva ?? i.codiceFiscale, `partita IVA di ${i.nome}`), i.legaleRappresentante ? `, in persona del legale rappresentante ${i.legaleRappresentante}` : "");
    else r.push(", C.F. ", dato(i.codiceFiscale, `codice fiscale di ${i.nome}`));
    r.push(", ", { v: i.residenza ?? indImm, ph: `indirizzo di ${i.nome}` });
    if (i.pec) r.push(`, PEC ${i.pec}`);
    righe.push(r);
  }
  if (garanti.length) righe.push(["e p.c. ", garanti.map((g) => g.nome + (g.residenza ? `, ${g.residenza}` : "")).join("; "), " (garante)"]);
  righe.push([]);
  const pec = conduttori.map((i) => i.pec).filter(Boolean).join(", ");
  righe.push([`Inviata a mezzo ☐ raccomandata A/R  ☐ PEC${pec ? ` (${pec})` : ""}  ☐ consegna a mano`]);
  righe.push([{ v: null, ph: "luogo" }, `, ${data(oggi)}`]);
  righe.push([]);

  const contesto: Riga = [
    "Con riferimento al contratto di locazione ", { b: c.tipo }, ` ${commerciale ? "ad uso diverso dall'abitativo" : "ad uso abitativo"} relativo all'immobile sito in `,
    dato(indImm, "indirizzo dell'immobile"),
  ];
  if (cat?.foglio || cat?.particella) {
    contesto.push(`, censito al Catasto Fabbricati${cat.comuneCatastale ? ` del Comune di ${cat.comuneCatastale}` : ""}${cat.sezione ? `, sezione ${cat.sezione}` : ""}, foglio ${cat.foglio ?? "–"}, particella ${cat.particella ?? "–"}${cat.subalterno ? `, subalterno ${cat.subalterno}` : ""}, categoria ${cat.categoria}`);
  }
  contesto.push(`, con decorrenza dal ${data(c.dataInizio)}, registrato `, dato(c.estremiRegistrazione, "estremi di registrazione (ufficio, serie, numero)"));
  contesto.push(c.dataRegistrazione ? ` in data ${data(c.dataRegistrazione)}` : "", ",");
  righe.push(contesto);

  const preavviso = regola.preavvisoMesi;
  let oggetto: string;
  if (tipo === "diniego") {
    const norma = commerciale ? "art. 29 L. 392/1978" : "art. 3, comma 1, L. 431/1998";
    oggetto = `Diniego di rinnovo del contratto di locazione alla prima scadenza del ${data(tappa.data)} (${norma})`;
    righe.push([
      "parte locatrice, con la presente, ai sensi dell'", norma, ", comunica il proprio ", { b: "diniego di rinnovo del contratto alla prima scadenza del " + data(tappa.data) },
      `, con preavviso di almeno ${preavviso} mesi, per il seguente motivo:`,
    ]);
    righe.push([{ v: null, ph: "lasciare solo il motivo che ricorre ed eliminare gli altri" }]);
    for (const m of commerciale ? MOTIVI_COMMERCIALE : MOTIVI_ABITATIVO) righe.push([m]);
    righe.push(["Circostanze che giustificano il motivo indicato: ", { v: null, ph: "descrivere i fatti in modo specifico (es. chi andrà ad abitare l'immobile e perché)" }, "."]);
    righe.push([`Il motivo deve essere indicato in modo specifico a pena di nullità della comunicazione.`]);
  } else if (tappa.tipo === "finale") {
    oggetto = `Comunicazione di cessazione del contratto di locazione alla scadenza del ${data(tappa.data)}`;
    righe.push(["parte locatrice ricorda che il contratto, non soggetto a rinnovo tacito, ", { b: `cesserà alla scadenza del ${data(tappa.data)}` }, " e conferma di non voler procedere a proroga o rinnovo."]);
  } else {
    const norma = commerciale ? "art. 28 L. 392/1978" : c.tipo.includes("3+2") ? "art. 2, comma 5, L. 431/1998" : "art. 2, comma 1, L. 431/1998";
    oggetto = `Disdetta del contratto di locazione per la scadenza del ${data(tappa.data)}`;
    righe.push([
      "parte locatrice, con la presente, comunica formale ", { b: `disdetta del contratto per la scadenza del ${data(tappa.data)}` },
      `, ai sensi dell'${norma} e del contratto, nel rispetto del termine di preavviso di ${preavviso} mesi, manifestando la volontà di non rinnovarlo.`,
    ]);
  }
  righe.push([
    "Parte conduttrice è pertanto invitata a rilasciare l'immobile, libero da persone e cose, nello stato in cui lo ha ricevuto salvo il deterioramento d'uso, ",
    { b: `entro il ${data(tappa.data)}` }, ", e a concordare data e ora della riconsegna delle chiavi e del verbale di rilascio.",
  ]);
  if (deposito > 0) righe.push([`Il deposito cauzionale di ${euroC(deposito)} sarà restituito nei termini di legge e di contratto, previa verifica dello stato dell'immobile e dell'adempimento di tutte le obbligazioni del conduttore.`]);
  const canone = canoneAl(p, c.id, oggi);
  if (canone > 0) righe.push([`Fino al rilascio restano dovuti il canone (attualmente ${euroC(canone)} mensili) e gli oneri accessori.`]);
  righe.push(["Distinti saluti."]);

  const firme = locatori.length ? locatori.map((l) => (l.tipo === "societa" ? `${l.nome} – il legale rappresentante ${l.legaleRappresentante ?? ""}`.trim() : l.nome)) : ["Parte locatrice"];
  const nome = (immobileDiUnita(p, c.unitaId)?.nome ?? "contratto").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-");
  return { tipo, tappa, oggetto, righe, firme, mancanti: [...new Set(mancanti)], nomeFile: `${tipo === "diniego" ? "diniego-rinnovo" : "disdetta"}-${nome}-${tappa.data}.docx` };
}

function run(x: Pezzo): TextRun {
  if (typeof x === "string") return new TextRun(x);
  if ("b" in x) return new TextRun({ text: x.b, bold: true });
  return x.v ? new TextRun(x.v) : new TextRun({ text: `[${x.ph}]`, highlight: "yellow" });
}

/** File Word (.docx) della lettera, pronto da rivedere: i dati mancanti sono evidenziati in giallo. */
export async function letteraDocx(l: DatiLettera): Promise<Buffer> {
  const par = (r: Riga, opz: { dopo?: number; allinea?: (typeof AlignmentType)[keyof typeof AlignmentType] } = {}) =>
    new Paragraph({ children: r.map(run), alignment: opz.allinea ?? AlignmentType.BOTH, spacing: { after: opz.dopo ?? 120 } });
  const children: Paragraph[] = [];
  for (const r of l.righe.slice(0, l.righe.findIndex((x) => x.length && typeof x[0] === "string" && x[0].startsWith("Con riferimento")))) children.push(par(r, { dopo: r.length ? 40 : 160, allinea: AlignmentType.LEFT }));
  children.push(par([{ b: "Oggetto: " }, { b: l.oggetto }], { dopo: 240, allinea: AlignmentType.LEFT }));
  const inizio = l.righe.findIndex((x) => x.length && typeof x[0] === "string" && x[0].startsWith("Con riferimento"));
  for (const r of l.righe.slice(inizio)) children.push(par(r));
  children.push(new Paragraph({ text: "", spacing: { after: 360 } }));
  for (const f of l.firme) {
    children.push(par([f], { dopo: 40, allinea: AlignmentType.RIGHT }));
    children.push(par(["______________________________"], { dopo: 240, allinea: AlignmentType.RIGHT }));
  }
  const doc = new Document({
    creator: "Immobiliarista",
    title: l.oggetto,
    styles: { default: { document: { run: { font: "Times New Roman", size: 24 } } } },
    sections: [{ properties: { page: { margin: { top: 1417, bottom: 1417, left: 1417, right: 1417 } } }, children }],
  });
  return Packer.toBuffer(doc);
}
