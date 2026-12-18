import { describe, it, expect, beforeAll } from "vitest";
import path from "node:path";
import { eq } from "drizzle-orm";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as s from "@/db/schema";
import type { Db } from "@/db";
import { seed } from "@/db/seed";
import { caricaPortafoglio, type Portafoglio } from "./portafoglio";
import {
  moltiplicatoreImu, imuAnno, mesiPossessoImu, inizioPossesso, catastoAl, quoteAl, statoAl, canoneAl, canoniMese, scadenzeTra, cashFlow, proponiAbbinamento,
  cedolareAnno, amministratoreAl, quotaReddito,
} from "./calcoli";
import { nuovaVersione } from "./storico";
import { eliminaPeriodo, inserisciPeriodo, modificaPeriodo } from "./periodi";
import { aggiungiMesi, giornoNelMese, mesi, versioneAl } from "./date";
import { cifra, decifra, hashPassword, verificaPassword } from "./sicurezza";

process.env.OGGI = "2026-12-14";
let db: Db;
let ws: string;
let p: Portafoglio;
const imm = (nome: string) => p.immobili.find((i) => i.nome === nome)!;
const unitaDi = (nome: string) => p.unita.find((u) => u.immobileId === imm(nome).id)!;

beforeAll(async () => {
  const client = new PGlite("memory://");
  db = drizzle(client, { schema: s }) as unknown as Db;
  await migrate(db as never, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  await seed(db);
  ws = (await db.select().from(s.workspaces))[0].id;
  p = await caricaPortafoglio(db, ws);
}, 60_000);

describe("date", () => {
  it("aggiunge mesi senza sforare a fine mese", () => {
    expect(aggiungiMesi("2026-01-31", 1)).toBe("2026-02-28");
    expect(aggiungiMesi("2024-01-31", 1)).toBe("2024-02-29");
    expect(aggiungiMesi("2026-11-15", 3)).toBe("2027-02-15");
  });
  it("elenca i mesi e limita il giorno", () => {
    expect(mesi("2026-11", "2027-02")).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
    expect(giornoNelMese("2027-02", 31)).toBe("2027-02-28");
  });
  it("sceglie la versione valida alla data", () => {
    const v = [{ dal: "2020-01-01", al: "2022-12-31", x: 1 }, { dal: "2023-01-01", al: null, x: 2 }];
    expect(versioneAl(v, "2022-06-01")?.x).toBe(1);
    expect(versioneAl(v, "2026-06-01")?.x).toBe(2);
    expect(versioneAl(v, "2019-06-01")).toBeUndefined();
  });
});

describe("sicurezza", () => {
  it("verifica le password", () => {
    const h = hashPassword("segreta123");
    expect(verificaPassword("segreta123", h)).toBe(true);
    expect(verificaPassword("sbagliata", h)).toBe(false);
  });
  it("cifra e decifra", () => {
    process.env.APP_SECRET = "chiave-di-test";
    expect(decifra(cifra("password IMAP"))).toBe("password IMAP");
  });
});

describe("IMU", () => {
  it("usa i moltiplicatori catastali", () => {
    expect(moltiplicatoreImu("A/2")).toBe(160);
    expect(moltiplicatoreImu("A/10")).toBe(80);
    expect(moltiplicatoreImu("C/1")).toBe(55);
    expect(moltiplicatoreImu("C/6")).toBe(160);
    expect(moltiplicatoreImu("B/1")).toBe(140);
    expect(moltiplicatoreImu("D/5")).toBe(80);
    expect(moltiplicatoreImu("D/7")).toBe(65);
  });
  it("calcola per quota e esenta l'abitazione principale", () => {
    const righe = imuAnno(p, 2026);
    const ventura = righe.find((r) => r.immobileId === imm("Via Ventura 12").id)!;
    // 1420 × 1,05 × 160 × 10,6‰ = 2528,74
    expect(ventura.importo).toBeCloseTo(2528.74, 2);
    const tasso = righe.filter((r) => r.immobileId === imm("Via Tasso 8").id);
    expect(tasso).toHaveLength(2);
    expect(tasso[0].importo).toBeCloseTo(860 * 1.05 * 160 * 0.0106 * 0.5, 2);
    const villa = righe.find((r) => r.immobileId === imm("Via Borgovico 30").id)!;
    expect(villa.esente).toBe(true);
    expect(villa.importo).toBe(0);
  });
});

describe("storico delle situazioni", () => {
  it("restituisce i dati catastali alla data", () => {
    const u = unitaDi("Via Zamboni 40");
    expect(catastoAl(p, u.id, "2022-07-01")?.categoria).toBe("A/4");
    expect(catastoAl(p, u.id, "2023-01-01")?.categoria).toBe("A/3");
  });
  it("restituisce la titolarità alla data", () => {
    const u = unitaDi("Via Padova 88");
    expect(quoteAl(p, u.id, "2020-01-01")).toHaveLength(1);
    expect(quoteAl(p, u.id, "2022-01-01")).toHaveLength(2);
    const laura = p.soggetti.find((x) => x.nome === "Laura Bianchi")!;
    expect(quotaReddito(p, u.id, laura.id, "2020-01-01")).toBe(0);
    expect(quotaReddito(p, u.id, laura.id, "2022-01-01")).toBe(0.5);
  });
  it("restituisce stato e amministratore alla data", () => {
    expect(statoAl(p, imm("Via Po 21").id, "2024-01-01")?.stato).toBe("locato");
    expect(statoAl(p, imm("Via Po 21").id, "2026-07-01")?.stato).toBe("sfitto");
    const cond = p.unitaCondominio.find((uc) => uc.unitaId === unitaDi("Via Padova 88").id)!.condominioId;
    expect(amministratoreAl(p, cond, "2025-01-01")?.studio).toBe("Studio Neri");
    expect(amministratoreAl(p, cond, "2026-01-01")?.studio).toBe("Studio Rossi Amministrazioni");
  });
  it("nuovaVersione chiude la versione aperta e corregge con la stessa data", async () => {
    const id = imm("Via Ventura 12").id;
    const serie = eq(s.statiImmobile.immobileId, id);
    expect(await nuovaVersione(db, s.statiImmobile, serie, ws, { immobileId: id, stato: "sfitto" }, "2027-03-01")).toBe("creata");
    expect(await nuovaVersione(db, s.statiImmobile, serie, ws, { immobileId: id, stato: "ristrutturazione" }, "2027-03-01")).toBe("corretta");
    const righe = (await db.select().from(s.statiImmobile).where(serie)).sort((a, b) => a.dal.localeCompare(b.dal));
    expect(righe.at(-2)!.al).toBe("2027-02-28");
    expect(righe.at(-1)).toMatchObject({ stato: "ristrutturazione", dal: "2027-03-01", al: null });
  });
  it("nuovaVersione inserita nel passato termina prima della successiva", async () => {
    const id = imm("Via Ventura 12").id;
    const serie = eq(s.statiImmobile.immobileId, id);
    await nuovaVersione(db, s.statiImmobile, serie, ws, { immobileId: id, stato: "sfitto" }, "2027-01-01");
    const righe = (await db.select().from(s.statiImmobile).where(serie)).sort((a, b) => a.dal.localeCompare(b.dal));
    const nuova = righe.find((r) => r.dal === "2027-01-01")!;
    expect(nuova.al).toBe("2027-02-28");
  });
});

describe("canoni, cedolare, scadenze, cash flow", () => {
  it("usa il canone in vigore nel mese", () => {
    const c = p.contratti.find((x) => x.unitaId === unitaDi("Via Padova 88").id)!;
    expect(canoneAl(p, c.id, "2022-06-01")).toBe(820);
    expect(canoneAl(p, c.id, "2026-06-01")).toBe(850);
    expect(canoniMese(p, c, "2021-12")).toBe(0);
  });
  it("calcola la cedolare per quota", () => {
    const ced = cedolareAnno(p, 2026).filter((r) => r.contrattoId === p.contratti.find((x) => x.unitaId === unitaDi("Via Tasso 8").id)!.id);
    expect(ced).toHaveLength(2);
    expect(ced[0].imposta).toBeCloseTo(780 * 12 * 0.5 * 0.1, 2);
  });
  it("segnala il canone non incassato e le rate", () => {
    const sc = scadenzeTra(p, "2026-12-01", "2026-12-31");
    const villa = sc.find((x) => x.categoria === "Canoni" && x.titolo.includes("Villa"))!;
    expect(villa.fatta).toBe(false);
    const ferri = sc.find((x) => x.categoria === "Canoni" && x.titolo.includes("Ferri"))!;
    expect(ferri.fatta).toBe(true);
    expect(sc.some((x) => x.chiave === "imu:2026:saldo")).toBe(true);
  });
  it("produce un cash flow con entrate e uscite", () => {
    const cf = cashFlow(p, "2027-01", "2027-12");
    expect(cf).toHaveLength(12);
    expect(cf[0].entratePreviste).toBeGreaterThan(0);
    expect(cf.find((m) => m.mese === "2027-06")!.dettaglio.some((d) => d.voce === "IMU")).toBe(true);
  });
});

describe("abbinamento del riparto", () => {
  it("riconosce l'unità per alias e interno", () => {
    const uc = p.unitaCondominio.find((x) => x.unitaId === unitaDi("Via Ventura 12").id)!;
    const r = proponiAbbinamento(p, uc.condominioId, { nome: "Rossi M.", scala: "A", interno: "14", millesimi: 50.6 }, "2026-12-31");
    expect(r?.unitaId).toBe(uc.unitaId);
    expect(r!.punteggio).toBeGreaterThanOrEqual(0.9);
  });
  it("non abbina un altro condòmino", () => {
    const uc = p.unitaCondominio.find((x) => x.unitaId === unitaDi("Via Ventura 12").id)!;
    expect(proponiAbbinamento(p, uc.condominioId, { nome: "Verdi Giuseppe", scala: "B", interno: "3", millesimi: 22 }, "2026-12-31")).toBeNull();
  });
});

describe("periodi di stato (inserimento manuale)", () => {
  const leggi = async (id: string) =>
    (await db.select().from(s.statiImmobile).where(eq(s.statiImmobile.immobileId, id)))
      .sort((a, b) => a.dal.localeCompare(b.dal))
      .map((r) => `${r.stato} ${r.dal}→${r.al ?? "…"}`);
  let id: string;
  beforeAll(async () => {
    const [imm] = await db.insert(s.immobili).values({ workspaceId: ws, nome: "Prova periodi", indirizzo: "Via Prova 1", comune: "Bologna" }).returning();
    id = imm.id;
    await inserisciPeriodo(db, ws, id, "sfitto", "2020-01-01", null);
  });
  it("spezza un periodo quando se ne inserisce uno nel mezzo", async () => {
    await inserisciPeriodo(db, ws, id, "locato", "2021-03-01", "2023-02-28");
    expect(await leggi(id)).toEqual(["sfitto 2020-01-01→2021-02-28", "locato 2021-03-01→2023-02-28", "sfitto 2023-03-01→…"]);
  });
  it("con fine vuota arriva fino al periodo successivo", async () => {
    await inserisciPeriodo(db, ws, id, "ristrutturazione", "2020-06-01", null);
    expect(await leggi(id)).toEqual(["sfitto 2020-01-01→2020-05-31", "ristrutturazione 2020-06-01→2021-02-28", "locato 2021-03-01→2023-02-28", "sfitto 2023-03-01→…"]);
  });
  it("sostituisce i periodi coperti e unisce quelli uguali adiacenti", async () => {
    await inserisciPeriodo(db, ws, id, "locato", "2020-06-01", "2021-02-28");
    expect(await leggi(id)).toEqual(["sfitto 2020-01-01→2020-05-31", "locato 2020-06-01→2023-02-28", "sfitto 2023-03-01→…"]);
  });
  it("modifica ed elimina", async () => {
    const r = (await db.select().from(s.statiImmobile).where(eq(s.statiImmobile.immobileId, id))).find((x) => x.stato === "locato")!;
    await modificaPeriodo(db, ws, r.id, "breve", "2020-06-01", "2022-12-31");
    expect(await leggi(id)).toEqual(["sfitto 2020-01-01→2020-05-31", "breve 2020-06-01→2022-12-31", "sfitto 2023-03-01→…"]);
    const b = (await db.select().from(s.statiImmobile).where(eq(s.statiImmobile.immobileId, id))).find((x) => x.stato === "breve")!;
    await eliminaPeriodo(db, ws, b.id);
    expect(await leggi(id)).toEqual(["sfitto 2020-01-01→2020-05-31", "sfitto 2023-03-01→…"]);
  });
  it("rifiuta una fine precedente all'inizio", async () => {
    await expect(inserisciPeriodo(db, ws, id, "sfitto", "2024-01-01", "2023-01-01")).rejects.toThrow();
  });
});

describe("conteggi dal mese successivo all'acquisto", () => {
  it("mesi di possesso IMU", () => {
    expect(mesiPossessoImu(2026, "2020-01-01", null)).toBe(12);
    expect(mesiPossessoImu(2026, "2026-06-15", null)).toBe(7); // giugno: 16 giorni su 30, all'acquirente
    expect(mesiPossessoImu(2026, "2026-06-16", null)).toBe(7); // 15 su 30: a parità resta all'acquirente
    expect(mesiPossessoImu(2026, "2026-06-17", null)).toBe(6);
    expect(mesiPossessoImu(2026, "2020-01-01", "2026-03-15")).toBe(2); // marzo: 15 su 31, al venditore no
  });
  it("canoni, scadenze e IMU partono dal mese dopo l'acquisto", () => {
    const c = p.contratti.find((x) => x.unitaId === unitaDi("Via Padova 88").id)!;
    const i = imm("Via Padova 88");
    const prima = i.dataAcquisto;
    const q = p.quote.filter((x) => x.unitaId === unitaDi("Via Padova 88").id);
    const dalPrima = q.map((x) => x.dal);
    i.dataAcquisto = "2026-03-10";
    try {
      expect(inizioPossesso(p, i.id)).toBe("2026-04-01");
      expect(canoniMese(p, c, "2026-03")).toBe(0);
      expect(canoniMese(p, c, "2026-04")).toBe(850);
      const sc = scadenzeTra(p, "2026-01-01", "2026-12-31").filter((s) => s.link === `/contratti/${c.id}`);
      expect(sc.every((s) => s.data >= "2026-04-01")).toBe(true);
      expect(sc.some((s) => s.chiave === `canone:${c.id}:2026-04`)).toBe(true);
      const imu = imuAnno(p, 2026).filter((r) => r.immobileId === i.id);
      expect(imu.every((r) => r.mesi === 10)).toBe(true); // marzo: 22 giorni su 31
    } finally {
      i.dataAcquisto = prima;
      q.forEach((x, n) => (x.dal = dalPrima[n]));
    }
  });
});
