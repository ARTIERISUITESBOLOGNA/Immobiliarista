/**
 * Dati di esempio per la prova. Si caricano solo se il database è vuoto e SEED_DEMO != "false".
 * Accesso: demo@immobiliarista.local / demo1234
 */
import type { Db } from "./index";
import * as s from "./schema";
import { hashPassword } from "@/lib/sicurezza";
import { aggiungiMesi, mesi, giornoNelMese, oggi } from "@/lib/date";

export const DEMO_EMAIL = "demo@immobiliarista.local";
export const DEMO_PASSWORD = "demo1234";

export async function seedSeVuoto(db: Db) {
  const esistenti = await db.select({ id: s.workspaces.id }).from(s.workspaces).limit(1);
  if (esistenti.length) return;
  await seed(db);
}

type ImmDemo = {
  nome: string; indirizzo: string; comune: string; prov: string; mq: number; tipologia: string;
  cat: string; classe: string; consistenza: string; rendita: number; fg: string; part: string; sub: string;
  titolari: [string, number, (typeof s.DIRITTI)[number]?][]; stato: (typeof s.STATI_IMMOBILE)[number];
  acquisto: string; prezzo: number; valore: number; condominio?: string; amm?: string; condoAnno?: number;
  scala?: string; interno?: string; millesimi?: number; abitazionePrincipale?: boolean;
};

export async function seed(db: Db) {
  const OGGI = oggi();
  const [w] = await db.insert(s.workspaces).values({ nome: "Portafoglio di prova" }).returning();
  const W = w.id;
  await db.insert(s.utenti).values({ workspaceId: W, email: DEMO_EMAIL, nome: "Utente di prova", passwordHash: hashPassword(DEMO_PASSWORD), ruolo: "admin" });

  // Titolari
  const [pf] = await db.insert(s.soggetti).values({ workspaceId: W, tipo: "persona", nome: "Mario Rossi", codiceFiscale: "RSSMRA70A01F205X", regimeFiscale: "IRPEF" }).returning();
  const [lb] = await db.insert(s.soggetti).values({ workspaceId: W, tipo: "persona", nome: "Laura Bianchi", codiceFiscale: "BNCLRA72B41F205Y", regimeFiscale: "IRPEF" }).returning();
  const [srl] = await db.insert(s.soggetti).values({ workspaceId: W, tipo: "societa", nome: "Immobiliare Esempio Srl", partitaIva: "01234567890", regimeFiscale: "IRES" }).returning();
  await db.insert(s.aliasSoggetti).values([
    { workspaceId: W, soggettoId: pf.id, alias: "Rossi M." },
    { workspaceId: W, soggettoId: pf.id, alias: "Rossi Mario" },
    { workspaceId: W, soggettoId: srl.id, alias: "Immobiliare Esempio" },
  ]);
  const T: Record<string, string> = { pf: pf.id, lb: lb.id, srl: srl.id };

  await db.insert(s.parametriFiscali).values([
    { workspaceId: W, anno: 2026, aliquotaImuPerMille: 10.6, note: "Aliquota generale di esempio" },
    { workspaceId: W, anno: 2027, aliquotaImuPerMille: 10.6, note: "Aliquota generale di esempio" },
  ]);

  const dati: ImmDemo[] = [
    { nome: "Via Ventura 12", indirizzo: "Via Ventura 12", comune: "Milano", prov: "MI", mq: 92, tipologia: "Appartamento", cat: "A/2", classe: "3", consistenza: "5 vani", rendita: 1420, fg: "178", part: "342", sub: "14", titolari: [["pf", 100]], stato: "locato", acquisto: "2018-05-14", prezzo: 280000, valore: 390000, condominio: "Condominio Ventura 12", amm: "Studio Rossi Amministrazioni", condoAnno: 2520, scala: "A", interno: "14", millesimi: 50.6 },
    { nome: "Corso Lodi 45 int. 3", indirizzo: "Corso Lodi 45", comune: "Milano", prov: "MI", mq: 58, tipologia: "Appartamento", cat: "A/3", classe: "2", consistenza: "3 vani", rendita: 690, fg: "557", part: "88", sub: "7", titolari: [["pf", 100]], stato: "breve", acquisto: "2016-09-30", prezzo: 185000, valore: 260000, condominio: "Condominio Lodi 45", amm: "Gestioni Condominiali Lodi", condoAnno: 1680, scala: "B", interno: "3", millesimi: 31.9 },
    { nome: "Via Tasso 8", indirizzo: "Via Tasso 8", comune: "Bergamo", prov: "BG", mq: 85, tipologia: "Appartamento", cat: "A/2", classe: "2", consistenza: "4,5 vani", rendita: 860, fg: "24", part: "1203", sub: "5", titolari: [["pf", 50], ["lb", 50]], stato: "locato", acquisto: "2020-02-11", prezzo: 150000, valore: 210000, condominio: "Condominio Tasso 8", amm: "Amministrazioni Orobie", condoAnno: 1440, scala: "A", interno: "5", millesimi: 46.75 },
    { nome: "Via Merulana 110", indirizzo: "Via Merulana 110", comune: "Roma", prov: "RM", mq: 76, tipologia: "Appartamento", cat: "A/2", classe: "4", consistenza: "4 vani", rendita: 1640, fg: "512", part: "66", sub: "9", titolari: [["pf", 50], ["lb", 50]], stato: "breve", acquisto: "2019-06-20", prezzo: 300000, valore: 420000, condominio: "Condominio Merulana 110", amm: "Amministrazione Merulana", condoAnno: 2100, scala: "B", interno: "9", millesimi: 41.8 },
    { nome: "Via Ostiense 200", indirizzo: "Via Ostiense 200", comune: "Roma", prov: "RM", mq: 64, tipologia: "Negozio", cat: "C/1", classe: "6", consistenza: "64 mq", rendita: 3180, fg: "830", part: "410", sub: "2", titolari: [["srl", 100]], stato: "locato", acquisto: "2015-03-02", prezzo: 345000, valore: 480000, condominio: "Condominio Ostiense 200", amm: "Amministrazione Merulana", condoAnno: 1920, interno: "negozio", millesimi: 35.2 },
    { nome: "Via Po 21", indirizzo: "Via Po 21", comune: "Torino", prov: "TO", mq: 64, tipologia: "Appartamento", cat: "A/3", classe: "3", consistenza: "3,5 vani", rendita: 610, fg: "1246", part: "57", sub: "21", titolari: [["pf", 100]], stato: "sfitto", acquisto: "2021-11-18", prezzo: 125000, valore: 175000, condominio: "Condominio Po 21", amm: "Studio Gallo", condoAnno: 1560, scala: "C", interno: "21", millesimi: 35.2 },
    { nome: "Via Borgovico 30", indirizzo: "Via Borgovico 30", comune: "Como", prov: "CO", mq: 160, tipologia: "Villa", cat: "A/7", classe: "2", consistenza: "7 vani", rendita: 1980, fg: "9", part: "771", sub: "1", titolari: [["pf", 100]], stato: "uso_proprio", acquisto: "2012-07-01", prezzo: 460000, valore: 640000, abitazionePrincipale: true },
    { nome: "Via Italia 5", indirizzo: "Via Italia 5", comune: "Monza", prov: "MB", mq: 80, tipologia: "Ufficio", cat: "A/10", classe: "2", consistenza: "4 vani", rendita: 2240, fg: "63", part: "205", sub: "11", titolari: [["srl", 100]], stato: "locato", acquisto: "2017-04-10", prezzo: 215000, valore: 300000, condominio: "Condominio Italia 5", amm: "Studio Rossi Amministrazioni", condoAnno: 1800, scala: "A", interno: "11", millesimi: 44 },
    { nome: "Via Zamboni 40", indirizzo: "Via Zamboni 40", comune: "Bologna", prov: "BO", mq: 118, tipologia: "Appartamento", cat: "A/3", classe: "3", consistenza: "6 vani", rendita: 1210, fg: "180", part: "12", sub: "8", titolari: [["pf", 100]], stato: "locato", acquisto: "2022-06-15", prezzo: 260000, valore: 360000, condominio: "Condominio Zamboni 40", amm: "Amministrazioni Felsinee", condoAnno: 2280, scala: "A", interno: "8", millesimi: 64.9 },
    { nome: "Via Padova 88", indirizzo: "Via Padova 88", comune: "Milano", prov: "MI", mq: 55, tipologia: "Appartamento", cat: "A/3", classe: "2", consistenza: "3 vani", rendita: 540, fg: "271", part: "94", sub: "16", titolari: [["pf", 50], ["lb", 50]], stato: "locato", acquisto: "2014-12-09", prezzo: 165000, valore: 230000, condominio: "Condominio Padova 88", amm: "Studio Rossi Amministrazioni", condoAnno: 1320, scala: "B", interno: "16", millesimi: 30.25 },
  ];

  // Coordinate approssimative per la mappa demo.
  const POS: Record<string, [number, number]> = {
    "Via Ventura 12": [45.4846, 9.2368], "Corso Lodi 45 int. 3": [45.4489, 9.2105], "Via Tasso 8": [45.6955, 9.6738],
    "Via Merulana 110": [41.8935, 12.5036], "Via Ostiense 200": [41.8642, 12.4787], "Via Po 21": [45.069, 7.69],
    "Via Borgovico 30": [45.8176, 9.0748], "Via Italia 5": [45.5838, 9.274], "Via Zamboni 40": [44.4966, 11.3517], "Via Padova 88": [45.499, 9.2235],
  };
  const ids: Record<string, { imm: string; unita: string; cond?: string }> = {};
  for (const d of dati) {
    const [imm] = await db.insert(s.immobili).values({ workspaceId: W, nome: d.nome, indirizzo: d.indirizzo, comune: d.comune, provincia: d.prov, tipologia: d.tipologia, superficieMq: d.mq, dataAcquisto: d.acquisto, latitudine: POS[d.nome]?.[0], longitudine: POS[d.nome]?.[1], posizioneFonte: POS[d.nome] ? "manuale" : null }).returning();
    const [u] = await db.insert(s.unita).values({ workspaceId: W, immobileId: imm.id, etichetta: d.tipologia, scala: d.scala, interno: d.interno }).returning();
    await db.insert(s.versioniCatastali).values({ workspaceId: W, unitaId: u.id, comuneCatastale: d.comune, foglio: d.fg, particella: d.part, subalterno: d.sub, categoria: d.cat, classe: d.classe, consistenza: d.consistenza, rendita: d.rendita, superficieCatastale: d.mq, causale: "Situazione al rogito", dal: d.acquisto });
    for (const [t, perc, diritto] of d.titolari) {
      await db.insert(s.quote).values({ workspaceId: W, unitaId: u.id, soggettoId: T[t], diritto: diritto ?? "proprieta", percentuale: perc, abitazionePrincipale: !!d.abitazionePrincipale, causale: "Acquisto", dal: d.acquisto });
    }
    await db.insert(s.statiImmobile).values({ workspaceId: W, immobileId: imm.id, stato: d.stato, dal: d.acquisto });
    // Costi di acquisto
    const vc = d.rendita * 1.05 * 120;
    await db.insert(s.costiAcquisto).values([
      { workspaceId: W, immobileId: imm.id, voce: "prezzo", importo: d.prezzo, data: d.acquisto },
      { workspaceId: W, immobileId: imm.id, voce: "imposta_registro", importo: Math.max(1000, Math.round(vc * 0.09)), data: d.acquisto },
      { workspaceId: W, immobileId: imm.id, voce: "ipotecaria_catastale", importo: 100, data: d.acquisto },
      { workspaceId: W, immobileId: imm.id, voce: "notaio", importo: 2400, data: d.acquisto, fornitore: "Studio notarile di esempio" },
      { workspaceId: W, immobileId: imm.id, voce: "agenzia", importo: Math.round(d.prezzo * 0.03), data: d.acquisto },
    ]);
    // Valutazioni
    await db.insert(s.valutazioni).values([
      { workspaceId: W, immobileId: imm.id, data: d.acquisto, fonte: "acquisto", valore: d.prezzo },
      { workspaceId: W, immobileId: imm.id, data: "2026-10-01", fonte: "manuale", valore: d.valore, riferimento: true, note: "Stima personale" },
    ]);
    ids[d.nome] = { imm: imm.id, unita: u.id };
    // Condominio
    if (d.condominio) {
      const [c] = await db.insert(s.condomini).values({ workspaceId: W, nome: d.condominio, indirizzo: `${d.indirizzo}, ${d.comune}` }).returning();
      await db.insert(s.unitaCondominio).values({ workspaceId: W, condominioId: c.id, unitaId: u.id, millesimi: d.millesimi });
      await db.insert(s.amministratori).values({ workspaceId: W, condominioId: c.id, studio: d.amm!, email: `info@${d.amm!.toLowerCase().replace(/[^a-z]/g, "")}.example`, iban: "IT60X0542811101000000123456", dal: d.acquisto });
      ids[d.nome].cond = c.id;
      // Rate trimestrali 2026 e 2027
      const rata = Math.round(d.condoAnno! / 4);
      for (const anno of [2026, 2027]) {
        for (const [i, scad] of ["01-31", "04-30", "07-31", "10-31"].entries()) {
          const data = `${anno}-${scad}`;
          await db.insert(s.rateCondominiali).values({ workspaceId: W, condominioId: c.id, unitaId: u.id, tipo: "ordinaria", descrizione: `Rata ${i + 1}/4 preventivo ${anno}`, importo: rata, scadenza: data, pagataIl: data < OGGI ? data : null });
        }
      }
      // Riparto per voce: consuntivo 2025 e preventivo 2026
      const proprietari = d.titolari.map(([t]) => (t === "pf" ? "Rossi M." : t === "lb" ? "Bianchi L." : "Immobiliare Esempio Srl"));
      const nomeRiga = d.nome === "Via Merulana 110" ? "Bianchi Laura e altri" : proprietari.join(" - ");
      const VOCI: [string, string, number, number][] = [
        ["Spese generali", "A · Proprietà", 0.36, 1.03],
        ["Pulizia scale e parti comuni", "B · Scale", 0.1, 0.98],
        ["Ascensore", "C · Ascensore", 0.12, 1.07],
        ["Riscaldamento centralizzato", "D · Riscaldamento", 0.3, 0.94],
        ["Acqua", "E · Acqua", 0.06, 1.05],
        ["Assicurazione fabbricato", "A · Proprietà", 0.04, 1],
      ];
      for (const [anno, tipo, fattore] of [[2025, "consuntivo", 1], [2026, "preventivo", 0]] as const) {
        const confermato = d.nome !== "Via Merulana 110";
        const [es] = await db.insert(s.esercizi).values({ workspaceId: W, condominioId: c.id, anno, tipo, approvatoIl: anno === 2025 ? "2026-04-18" : "2026-01-15", stato: confermato ? "confermato" : "da_verificare" }).returning();
        const vociImporti = VOCI.map(([voce, tabella, p, f]) => ({ voce, tabella, importo: Math.round(d.condoAnno! * p * (fattore ? f : 1)) }));
        const totale = vociImporti.reduce((x, v) => x + v.importo, 0);
        const [riga] = await db.insert(s.righeRiparto).values({ workspaceId: W, esercizioId: es.id, nome: nomeRiga, scala: d.scala, interno: d.interno, millesimi: d.millesimi, totale, unitaId: u.id, abbinamentoConfermato: confermato }).returning();
        await db.insert(s.vociRiparto).values(vociImporti.map((v) => ({ workspaceId: W, rigaId: riga.id, voce: v.voce, tabella: v.tabella, millesimi: v.tabella.startsWith("A") ? d.millesimi : Math.round(d.millesimi! * 1.05 * 100) / 100, importo: v.importo, pagina: anno === 2025 ? 3 : 2 })));
      }
    }
  }

  // Storico: variazione catastale e cambio di quota
  {
    const z = ids["Via Zamboni 40"];
    await db.update(s.versioniCatastali).set({ categoria: "A/4", classe: "2", rendita: 780, causale: "Situazione al rogito" }).where(eqId(s.versioniCatastali, z.unita));
    await db.insert(s.versioniCatastali).values({ workspaceId: W, unitaId: z.unita, comuneCatastale: "Bologna", foglio: "180", particella: "12", subalterno: "8", categoria: "A/3", classe: "3", consistenza: "6 vani", rendita: 1210, superficieCatastale: 118, causale: "Variazione per ristrutturazione (DOCFA)", dal: "2022-08-30" });
    await chiudi(db, s.versioniCatastali, z.unita, "2022-08-29");
    const pd = ids["Via Padova 88"];
    await db.update(s.quote).set({ percentuale: 100, al: "2021-04-11" }).where(eqUnita(s.quote, pd.unita, pf.id));
    await db.delete(s.quote).where(eqUnita(s.quote, pd.unita, lb.id));
    await db.insert(s.quote).values([
      { workspaceId: W, unitaId: pd.unita, soggettoId: pf.id, diritto: "proprieta", percentuale: 50, causale: "Donazione del 50% a Laura Bianchi", dal: "2021-04-12" },
      { workspaceId: W, unitaId: pd.unita, soggettoId: lb.id, diritto: "proprieta", percentuale: 50, causale: "Donazione", dal: "2021-04-12" },
    ]);
    const po = ids["Via Po 21"];
    await db.update(s.statiImmobile).set({ stato: "locato", dal: "2022-01-01", al: "2026-05-31" }).where(eqImm(s.statiImmobile, po.imm));
    await db.insert(s.statiImmobile).values([
      { workspaceId: W, immobileId: po.imm, stato: "sfitto", dal: "2021-11-18", al: "2021-12-31" },
      { workspaceId: W, immobileId: po.imm, stato: "sfitto", dal: "2026-06-01" },
    ]);
    // Cambio amministratore
    const pdc = pd.cond!;
    await db.update(s.amministratori).set({ studio: "Studio Neri", al: "2025-06-30", iban: "IT11A0306903200100000011111" }).where(eqCond(s.amministratori, pdc));
    await db.insert(s.amministratori).values({ workspaceId: W, condominioId: pdc, studio: "Studio Rossi Amministrazioni", email: "info@studiorossi.example", pec: "studiorossi@pec.example", iban: "IT60X0542811101000000123456", dal: "2025-07-01" });
  }

  // Inquilini e contratti
  const inq = async (v: Partial<typeof s.inquilini.$inferInsert> & { nome: string }) => (await db.insert(s.inquilini).values({ workspaceId: W, ...v }).returning())[0];
  const contratto = async (
    nomeImm: string,
    v: Omit<typeof s.contratti.$inferInsert, "workspaceId" | "unitaId">,
    canoni: [number, string, (typeof s.versioniCanone.$inferInsert)["causale"]][],
    inquilini: [string, (typeof s.contrattiInquilini.$inferInsert)["ruolo"]][],
  ) => {
    const [c] = await db.insert(s.contratti).values({ workspaceId: W, unitaId: ids[nomeImm].unita, ...v }).returning();
    for (const [i, [importo, dal, causale]] of canoni.entries()) {
      const al = canoni[i + 1] ? prevDay(canoni[i + 1][1]) : null;
      await db.insert(s.versioniCanone).values({ workspaceId: W, contrattoId: c.id, importoMensile: importo, causale, dal, al });
    }
    const fine = v.cessatoIl ?? null;
    for (const [inquilinoId, ruolo] of inquilini) await db.insert(s.contrattiInquilini).values({ workspaceId: W, contrattoId: c.id, inquilinoId, ruolo, dal: v.dataInizio, al: fine });
    return c;
  };

  const galli = await inq({ nome: "Marco Galli", codiceFiscale: "GLLMRC80B15F205T", nascita: "Milano, 15/02/1980", residenza: "Varese", email: "marco.galli@example.com", telefono: "+39 02 555 0107", archiviatoIl: "2022-08-31" });
  const ferri = await inq({ nome: "Giulia Ferri", codiceFiscale: "FRRGLI90A41F205X", nascita: "Milano, 01/01/1990", residenza: "Via Ventura 12, Milano", email: "giulia.ferri@example.com", telefono: "+39 02 555 0101", iban: "IT40S0542811101000000111222" });
  const colombo = await inq({ nome: "Sara Colombo", codiceFiscale: "CLMSRA98M52A794K", nascita: "Bergamo, 12/08/1998", residenza: "Via Tasso 8, Bergamo", email: "sara.colombo@example.com", telefono: "+39 035 555 0102" });
  const garanteColombo = await inq({ nome: "Luigi Colombo", codiceFiscale: "CLMLGU66C01A794Q", nascita: "Bergamo, 01/03/1966", residenza: "Bergamo", telefono: "+39 035 555 0199" });
  const forno = await inq({ tipo: "societa", nome: "Forno Ostiense snc", partitaIva: "01234567891", legaleRappresentante: "Marco Bassi", residenza: "Via Ostiense 200, Roma", email: "amministrazione@fornoostiense.example", telefono: "+39 06 555 0103" });
  const villa = await inq({ tipo: "societa", nome: "Studio Tecnico Villa srl", partitaIva: "09876543210", legaleRappresentante: "Elena Villa", residenza: "Via Italia 5, Monza", email: "info@studiovilla.example", telefono: "+39 039 555 0104" });
  const marino = await inq({ nome: "Luca Marino", codiceFiscale: "MRNLCU04C10H501Z", nascita: "Roma, 10/03/2004", residenza: "Via Zamboni 40, Bologna", email: "luca.marino@example.com", telefono: "+39 051 555 0105" });
  const greco = await inq({ nome: "Anna Greco", codiceFiscale: "GRCNNA04D50F839L", nascita: "Napoli, 10/04/2004", residenza: "Via Zamboni 40, Bologna", email: "anna.greco@example.com" });
  const mancini = await inq({ nome: "Andrea Mancini", codiceFiscale: "MNCNDR85E20F205Q", nascita: "Milano, 20/05/1985", residenza: "Via Padova 88, Milano", email: "andrea.mancini@example.com", telefono: "+39 02 555 0106" });
  const neri = await inq({ nome: "Paolo Neri", codiceFiscale: "NREPLA77L03L219W", nascita: "Torino, 03/07/1977", residenza: "Asti", email: "paolo.neri@example.com", archiviatoIl: "2026-05-31" });

  const cGalli = await contratto("Via Ventura 12", { profilo: "lungo", tipo: "4+4 libero", dataInizio: "2018-09-01", dataFine: "2026-08-31", cessatoIl: "2022-08-31", stato: "cessato", regime: "cedolare", aliquotaCedolare: 21 }, [[1000, "2018-09-01", "iniziale"]], [[galli.id, "conduttore"]]);
  const cFerri = await contratto("Via Ventura 12", { profilo: "lungo", tipo: "4+4 libero", dataInizio: "2023-03-01", dataFine: "2027-02-28", regime: "cedolare", aliquotaCedolare: 21, estremiRegistrazione: "Serie 3T n. 1234/2023" }, [[1150, "2023-03-01", "iniziale"]], [[ferri.id, "conduttore"]]);
  const cColombo = await contratto("Via Tasso 8", { profilo: "lungo", tipo: "3+2 concordato", dataInizio: "2024-07-01", dataFine: "2027-06-30", regime: "cedolare", aliquotaCedolare: 10 }, [[780, "2024-07-01", "iniziale"]], [[colombo.id, "conduttore"], [garanteColombo.id, "garante"]]);
  const cForno = await contratto("Via Ostiense 200", { profilo: "commerciale", tipo: "6+6 commerciale", dataInizio: "2021-10-01", dataFine: "2027-09-30", regime: "ordinario", istat: true, istatPercentuale: 75 }, [[2250, "2021-10-01", "iniziale"], [2400, "2025-10-01", "istat"]], [[forno.id, "conduttore"]]);
  const cVilla = await contratto("Via Italia 5", { profilo: "commerciale", tipo: "6+6 ufficio", dataInizio: "2022-01-01", dataFine: "2027-12-31", regime: "ordinario", istat: true, istatPercentuale: 75 }, [[1300, "2022-01-01", "iniziale"]], [[villa.id, "conduttore"]]);
  const cMarino = await contratto("Via Zamboni 40", { profilo: "lungo", tipo: "Transitorio studenti", dataInizio: "2026-09-01", dataFine: "2027-08-31", regime: "cedolare", aliquotaCedolare: 10 }, [[1600, "2026-09-01", "iniziale"]], [[marino.id, "conduttore"], [greco.id, "co_conduttore"]]);
  const cMancini = await contratto("Via Padova 88", { profilo: "lungo", tipo: "4+4 libero", dataInizio: "2022-02-01", dataFine: "2030-01-31", regime: "ordinario", istat: true, istatPercentuale: 75, note: "Rinnovato automaticamente il 31/01/2026" }, [[820, "2022-02-01", "iniziale"], [835, "2023-02-01", "istat"], [850, "2024-02-01", "istat"]], [[mancini.id, "conduttore"]]);
  const cNeri = await contratto("Via Po 21", { profilo: "lungo", tipo: "4+4 libero", dataInizio: "2022-01-01", dataFine: "2029-12-31", cessatoIl: "2026-05-31", stato: "cessato", regime: "cedolare", aliquotaCedolare: 21 }, [[650, "2022-01-01", "iniziale"]], [[neri.id, "conduttore"]]);
  await db.insert(s.contratti).values([
    { workspaceId: W, unitaId: ids["Corso Lodi 45 int. 3"].unita, profilo: "breve", tipo: "Locazione turistica", dataInizio: "2024-04-01", dataFine: "2099-12-31", regime: "cedolare", aliquotaCedolare: 21, cin: "IT015146C2XXXXXXXX" },
    { workspaceId: W, unitaId: ids["Via Merulana 110"].unita, profilo: "breve", tipo: "Locazione turistica", dataInizio: "2019-09-01", dataFine: "2099-12-31", regime: "cedolare", aliquotaCedolare: 26, cin: "IT058091C2XXXXXXXX" },
  ]);

  // Garanzie
  await db.insert(s.garanzie).values([
    { workspaceId: W, contrattoId: cGalli.id, inquilinoId: galli.id, tipo: "deposito", importo: 2000, versataIl: "2018-09-01", restituitaIl: "2022-09-15" },
    { workspaceId: W, contrattoId: cFerri.id, inquilinoId: ferri.id, tipo: "deposito", importo: 2300, descrizione: "2 mensilità", versataIl: "2023-03-01" },
    { workspaceId: W, contrattoId: cColombo.id, inquilinoId: colombo.id, tipo: "deposito", importo: 1560, versataIl: "2024-07-01" },
    { workspaceId: W, contrattoId: cColombo.id, inquilinoId: garanteColombo.id, tipo: "garante", descrizione: "Il padre garantisce i canoni: documento e ultima dichiarazione dei redditi allegati" },
    { workspaceId: W, contrattoId: cForno.id, inquilinoId: forno.id, tipo: "fideiussione_bancaria", importo: 7200, descrizione: "3 mensilità", scadenza: "2027-09-30" },
    { workspaceId: W, contrattoId: cVilla.id, inquilinoId: villa.id, tipo: "fideiussione_assicurativa", importo: 3900, descrizione: "3 mensilità", scadenza: "2026-12-31" },
    { workspaceId: W, contrattoId: cMarino.id, inquilinoId: marino.id, tipo: "deposito", importo: 3200, descrizione: "Versato dai conduttori", versataIl: "2026-09-01" },
    { workspaceId: W, contrattoId: cMancini.id, inquilinoId: mancini.id, tipo: "deposito", importo: 1640, versataIl: "2022-02-01" },
    { workspaceId: W, contrattoId: cNeri.id, inquilinoId: neri.id, tipo: "deposito", importo: 1300, versataIl: "2022-01-01", restituitaIl: "2026-06-10" },
  ]);
  await db.insert(s.noteInquilini).values([
    { workspaceId: W, inquilinoId: ferri.id, data: "2026-10-03", canale: "Telefono", testo: "Segnala perdita sotto il lavello: inviato idraulico, risolto il 05/10.", richiestaIntervento: true },
    { workspaceId: W, inquilinoId: colombo.id, data: "2026-11-20", canale: "WhatsApp", testo: "Avvisa che il bonifico di novembre arriva con 3 giorni di ritardo." },
    { workspaceId: W, inquilinoId: villa.id, data: "2026-12-09", canale: "Email", testo: "Sollecito per il canone di dicembre non ancora ricevuto." },
    { workspaceId: W, inquilinoId: neri.id, data: "2026-03-01", canale: "Raccomandata", testo: "Disdetta con 3 mesi di preavviso." },
    { workspaceId: W, inquilinoId: galli.id, data: "2022-08-31", canale: "Di persona", testo: "Riconsegna senza danni, verbale firmato." },
  ]);

  // Incassi registrati dei canoni fino al mese corrente (tranne Studio Villa, in ritardo)
  const meseCorrente = OGGI.slice(0, 7);
  const ultimoIncassato = meseCorrente;
  const tutteVersioni = await db.select().from(s.versioniCanone);
  for (const c of [cFerri, cColombo, cForno, cVilla, cMarino, cMancini, cNeri, cGalli]) {
    const fine = (c.cessatoIl ?? c.dataFine).slice(0, 7);
    // Studio Villa non ha ancora pagato il mese corrente (sollecito nelle note)
    const limite = c.id === cVilla.id ? aggiungiMesi(`${meseCorrente}-01`, -1).slice(0, 7) : ultimoIncassato;
    const ultimo = fine < limite ? fine : limite;
    const da = c.dataInizio > "2026-01-01" ? c.dataInizio.slice(0, 7) : "2026-01";
    const imm = Object.values(ids).find((x) => x.unita === c.unitaId)!.imm;
    for (const m of mesi(da, ultimo)) {
      const v = tutteVersioni.filter((x) => x.contrattoId === c.id && x.dal <= `${m}-01`).sort((a, b) => b.dal.localeCompare(a.dal))[0];
      if (!v) continue;
      await db.insert(s.movimenti).values({ workspaceId: W, data: giornoNelMese(m, c.giornoPagamento), importo: v.importoMensile, direzione: "entrata", categoria: "Canoni", descrizione: "Canone incassato", immobileId: imm, origineTipo: "canone", origineId: c.id, competenza: m });
    }
  }

  // Affitti brevi: prenotazioni di esempio 2026
  const stag = [0.55, 0.6, 0.85, 1.05, 1.1, 1.25, 1.35, 1.3, 1.15, 0.95, 0.7, 0.9];
  for (const [nome, base] of [["Corso Lodi 45 int. 3", 2100], ["Via Merulana 110", 2600]] as const) {
    for (const m of mesi("2026-01", "2026-12")) {
      const lordo = Math.round(base * stag[Number(m.slice(5)) - 1]);
      await db.insert(s.prenotazioni).values({ workspaceId: W, unitaId: ids[nome].unita, canale: Number(m.slice(5)) % 2 ? "Airbnb" : "Booking", ospite: "Ospiti del mese (riepilogo)", arrivo: `${m}-05`, partenza: `${m}-25`, lordo, commissione: Math.round(lordo * 0.18), tassaSoggiorno: nome.includes("Merulana") ? 120 : 90 });
    }
  }

  // Manutenzioni
  await db.insert(s.manutenzioni).values([
    { workspaceId: W, immobileId: ids["Via Ventura 12"].imm, data: "2023-02-10", descrizione: "Rifacimento bagno", fornitore: "Edil Ventura srl", importo: 14800, straordinaria: true, capitalizzata: true, bonus: "Bonus ristrutturazione, 10 rate" },
    { workspaceId: W, immobileId: ids["Via Ventura 12"].imm, data: "2025-11-05", descrizione: "Sostituzione caldaia", fornitore: "Termoidraulica Rossi", importo: 3200, straordinaria: true, capitalizzata: true, bonus: "Bonus ristrutturazione, 10 rate" },
    { workspaceId: W, immobileId: ids["Via Ventura 12"].imm, data: "2026-10-12", descrizione: "Revisione annuale caldaia", fornitore: "Termoidraulica Rossi", importo: 120, aCarico: "inquilino", prossimaScadenza: "2027-10-12" },
    { workspaceId: W, immobileId: ids["Via Po 21"].imm, data: "2026-06-20", descrizione: "Tinteggiatura e piccole riparazioni dopo la riconsegna", fornitore: "Impresa Gallo", importo: 2100 },
    { workspaceId: W, immobileId: ids["Via Zamboni 40"].imm, data: "2022-08-30", descrizione: "Ristrutturazione completa", fornitore: "Felsinea Costruzioni", importo: 42000, straordinaria: true, capitalizzata: true, bonus: "Bonus ristrutturazione, 10 rate" },
    { workspaceId: W, immobileId: ids["Via Padova 88"].imm, data: "2024-05-14", descrizione: "Sostituzione infissi", fornitore: "Serramenti Lombardi", importo: 6800, straordinaria: true, capitalizzata: true, bonus: "Bonus ristrutturazione, 10 rate" },
  ]);
  await db.insert(s.mutui).values({ workspaceId: W, immobileId: ids["Via Zamboni 40"].imm, soggettoId: pf.id, banca: "Banca di esempio", importoIniziale: 180000, rataMensile: 890, giornoRata: 10, dataInizio: "2022-07-10", dataFine: "2047-06-10" });
  await db.insert(s.scadenze).values([
    { workspaceId: W, data: "2027-03-15", titolo: "Rinnovo assicurazione fabbricato", categoria: "Altro", importo: 240, immobileId: ids["Via Po 21"].imm },
    { workspaceId: W, data: "2027-01-16", titolo: "Tassa di soggiorno: versamento trimestre", categoria: "Fisco", importo: 360, immobileId: ids["Via Merulana 110"].imm },
  ]);

  // Comunicazioni di esempio da confermare (estrazione già fatta)
  const proposte = [
    { cond: "Via Ventura 12", mitt: "Studio Rossi Amministrazioni", canale: "pec" as const, ogg: "Convocazione assemblea straordinaria, Via Ventura 12", testo: "Si convoca l'assemblea straordinaria per il giorno 22/01/2027 alle ore 18:30.\nOrdine del giorno: rifacimento facciata, approvazione preventivo e piano di riparto.\nQuota stimata unità sub. 14: 4.860,00 euro in 4 rate.", ex: { tipoDocumento: "comunicazione_condominio", riepilogo: "Assemblea straordinaria il 22/01/2027 per il rifacimento della facciata", scadenze: [{ descrizione: "Assemblea straordinaria (rifacimento facciata)", data: "2027-01-22", importo: null, tipoRata: null }], importoTotale: 4860, iban: null } },
    { cond: "Corso Lodi 45 int. 3", mitt: "Gestioni Condominiali Lodi", canale: "pec" as const, ogg: "Conguaglio consuntivo 2026, Condominio Lodi 45", testo: "Gentili condomini,\nin allegato il consuntivo 2026. Il conguaglio a vostro carico è di 186,40 euro da versare entro il 28/02/2027.", ex: { tipoDocumento: "comunicazione_condominio", riepilogo: "Conguaglio consuntivo 2026", scadenze: [{ descrizione: "Conguaglio consuntivo 2026", data: "2027-02-28", importo: 186.4, tipoRata: "conguaglio" }], importoTotale: 186.4, iban: "IT60X0542811101000000123456" } },
  ];
  for (const pr of proposte) {
    const [com] = await db.insert(s.comunicazioni).values({ workspaceId: W, canale: pr.canale, mittente: pr.mitt, oggetto: pr.ogg, testo: pr.testo, ricevutaIl: new Date("2026-12-10T09:30:00"), condominioId: ids[pr.cond].cond, messageId: `demo-${pr.ogg}` }).returning();
    await db.insert(s.documenti).values({ workspaceId: W, nomeFile: `${pr.ogg}.txt`, mime: "text/plain", percorso: "", dimensione: pr.testo.length, tipo: "comunicazione condominio", condominioId: ids[pr.cond].cond, immobileId: ids[pr.cond].imm, comunicazioneId: com.id, statoEstrazione: "da_confermare", estrazione: { ...pr.ex, condominio: ids[pr.cond].cond ? `Condominio ${pr.cond}` : null, mittente: pr.mitt, scadenzaDocumento: null, riparto: null, contratto: null, catasto: null } });
  }

  // Le scadenze calcolate più vecchie di 15 giorni si considerano già gestite: restano in ritardo solo quelle recenti.
  const { caricaPortafoglio } = await import("@/lib/portafoglio");
  const { scadenzeTra } = await import("@/lib/calcoli");
  const portafoglio = await caricaPortafoglio(db, W);
  const vecchie = scadenzeTra(portafoglio, "2015-01-01", aggiungiGiorni(OGGI, -15)).filter((x) => !x.fatta && !x.manuale);
  if (vecchie.length) await db.insert(s.scadenzeChiuse).values(vecchie.map((x) => ({ workspaceId: W, chiave: x.chiave, chiusaIl: x.data }))).onConflictDoNothing();
}

// --- piccoli helper per il seed
import { and, eq } from "drizzle-orm";
import { aggiungiGiorni } from "@/lib/date";
const prevDay = (d: string) => aggiungiGiorni(d, -1);
const eqId = (t: typeof s.versioniCatastali, unitaId: string) => eq(t.unitaId, unitaId);
const eqUnita = (t: typeof s.quote, unitaId: string, soggettoId: string) => and(eq(t.unitaId, unitaId), eq(t.soggettoId, soggettoId));
const eqImm = (t: typeof s.statiImmobile, immobileId: string) => eq(t.immobileId, immobileId);
const eqCond = (t: typeof s.amministratori, condominioId: string) => eq(t.condominioId, condominioId);
async function chiudi(db: Db, t: typeof s.versioniCatastali, unitaId: string, al: string) {
  await db.update(t).set({ al }).where(and(eq(t.unitaId, unitaId), eq(t.categoria, "A/4")));
}
