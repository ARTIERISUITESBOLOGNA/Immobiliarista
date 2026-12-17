import { describe, expect, it } from "vitest";
import { fineContratto, statoRinnovo, tappeContratto, type DatiRinnovo } from "./rinnovi";

const base: DatiRinnovo = { profilo: "lungo", tipo: "4+4 libero", dataInizio: "2023-02-01", dataFine: "2027-01-31", stato: "attivo", cessatoIl: null, rinnovoMesi: null, preavvisoMesi: null };

describe("rinnovi taciti", () => {
  it("4+4: prima scadenza vincolata, poi disdetta libera e rinnovi di 4 anni", () => {
    const t = tappeContratto(base, "2040-01-01");
    expect(t.slice(0, 3).map((x) => [x.data, x.tipo, x.entro])).toEqual([
      ["2027-01-31", "prima", "2026-07-31"],
      ["2031-01-31", "libera", "2030-07-31"],
      ["2035-01-31", "libera", "2034-07-31"],
    ]);
  });
  it("4+4 con data di fine a 8 anni: la prima scadenza è calcolata", () => {
    const t = tappeContratto({ ...base, dataFine: "2031-01-31" }, "2032-01-01");
    expect(t[0]).toMatchObject({ data: "2027-01-31", tipo: "prima", stimata: true });
    expect(t[1]).toMatchObject({ data: "2031-01-31", tipo: "libera", stimata: false });
  });
  it("stato a una data: termine utile e disdetta libera", () => {
    const s = statoRinnovo(base, "2026-09-01");
    expect(s.prossima?.data).toBe("2027-01-31");
    expect(s.utile?.data).toBe("2031-01-31"); // il termine per la prima è passato
    expect(s.libera?.data).toBe("2031-01-31");
    const s2 = statoRinnovo(base, "2026-01-01");
    expect(s2.utile).toMatchObject({ data: "2027-01-31", tipo: "prima" });
  });
  it("3+2 e 6+6", () => {
    const t = tappeContratto({ ...base, tipo: "3+2 concordato", dataInizio: "2024-03-01", dataFine: "2027-02-28" }, "2031-01-01");
    expect(t.map((x) => x.data).slice(0, 3)).toEqual(["2027-02-28", "2029-02-28", "2031-02-28"]);
    const c = tappeContratto({ ...base, profilo: "commerciale", tipo: "6+6 ufficio", dataInizio: "2022-09-01", dataFine: "2028-08-31" }, "2035-01-01");
    expect(c.slice(0, 2).map((x) => [x.data, x.entro])).toEqual([["2028-08-31", "2027-08-31"], ["2034-08-31", "2033-08-31"]]);
  });
  it("transitorio non si rinnova; correzioni manuali", () => {
    const tr = { ...base, tipo: "Transitorio", dataFine: "2023-12-31" };
    expect(fineContratto(tr)).toBe("2023-12-31");
    expect(statoRinnovo(tr, "2024-02-01").scaduto).toBe(true);
    expect(fineContratto(base)).toBe("9999-12-31");
    expect(fineContratto({ ...base, rinnovoMesi: 0 })).toBe("2027-01-31");
    expect(tappeContratto({ ...base, preavvisoMesi: 3 }, "2028-01-01")[0].entro).toBe("2026-10-31");
  });
});
