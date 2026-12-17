import { describe, expect, it } from "vitest";
import { leggiCsv, leggiData, leggiNumero, leggiPercentuale, Riga } from "./csv";
import { csvModello, ELENCO_MODELLI } from "./modelli";

describe("lettura CSV", () => {
  it("riconosce il separatore e le virgolette", () => {
    expect(leggiCsv('a;b;c\n1;"x;y";3\n')).toEqual([["a", "b", "c"], ["1", "x;y", "3"]]);
    expect(leggiCsv("a,b\r\n1,2\r\n\r\n")).toEqual([["a", "b"], ["1", "2"]]);
    expect(leggiCsv('a\tb\n"di ""lui"""\t2')).toEqual([["a", "b"], ['di "lui"', "2"]]);
  });
  it("dalla risposta di un LLM tiene solo il blocco di codice", () => {
    const t = "Ecco il file:\n```csv\nnome;importo\nA;10\n```\nDati mancanti:\n- foglio della riga 2";
    expect(leggiCsv(t)).toEqual([["nome", "importo"], ["A", "10"]]);
  });
  it("ignora il BOM di Excel", () => {
    expect(leggiCsv("﻿a;b\n1;2")[0]).toEqual(["a", "b"]);
  });
  it("i modelli si rileggono identici", () => {
    for (const m of ELENCO_MODELLI) {
      const t = leggiCsv(csvModello(m, true));
      expect(t[0]).toEqual(m.colonne.map((c) => c.nome));
      expect(t.length).toBe(m.esempio.length + 1);
    }
  });
});

describe("valori", () => {
  it("date", () => {
    expect(leggiData("2024-03-05")).toBe("2024-03-05");
    expect(leggiData("5/3/2024")).toBe("2024-03-05");
    expect(leggiData("05.03.2024")).toBe("2024-03-05");
    expect(leggiData("31/02/2024")).toBeNull();
    expect(leggiData("marzo 2024")).toBeNull();
  });
  it("numeri", () => {
    expect(leggiNumero("1250,50")).toBe(1250.5);
    expect(leggiNumero("1.250,50 €")).toBe(1250.5);
    expect(leggiNumero("1,250.50")).toBe(1250.5);
    expect(leggiNumero("1278.23")).toBe(1278.23);
    expect(leggiNumero("45.123")).toBe(45.123);
    expect(leggiNumero("1.250", true)).toBe(1250);
    expect(leggiNumero("12.5", true)).toBe(12.5);
    expect(leggiNumero("1.234.567")).toBe(1234567);
    expect(leggiNumero("abc")).toBeNull();
  });
  it("percentuali", () => {
    expect(leggiPercentuale("50%")).toBe(50);
    expect(leggiPercentuale("1/3")).toBeCloseTo(33.333, 2);
    expect(leggiPercentuale("33,33")).toBe(33.33);
  });
  it("scelte con sinonimi e accenti", () => {
    const r = new Riga(2, { diritto: "Nuda proprietà", stato: "affitto breve", tipo: "boh" });
    expect(r.scelta("diritto", { proprieta: [], nuda_proprieta: [] })).toBe("nuda_proprieta");
    expect(r.scelta("stato", { breve: ["affitto breve"] })).toBe("breve");
    expect(r.scelta("tipo", { ordinaria: [] }, "ordinaria")).toBe("ordinaria");
    expect(r.errori).toHaveLength(1);
  });
});

import { leggiNumeroIt } from "../numeri";
describe("caselle numeriche", () => {
  it("punto sempre migliaia, virgola decimale", () => {
    expect(leggiNumeroIt("1.234,56")).toBe(1234.56);
    expect(leggiNumeroIt("1.234")).toBe(1234);
    expect(leggiNumeroIt("45,123")).toBe(45.123);
    expect(leggiNumeroIt("3.245 €")).toBe(3245);
    expect(leggiNumeroIt("1.250.000")).toBe(1250000);
    expect(leggiNumeroIt("21%")).toBe(21);
    expect(leggiNumeroIt("")).toBeNull();
    expect(() => leggiNumeroIt("1,2,3")).toThrow();
    expect(() => leggiNumeroIt("abc")).toThrow();
  });
});
