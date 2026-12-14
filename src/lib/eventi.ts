/** Storico leggibile di un immobile, ricostruito dalle versioni "dal / al" e dagli eventi registrati. */
import type { Portafoglio } from "./portafoglio";
import { unitaDi, inquiliniDiContratto } from "./calcoli";
import { euro, et, data as fd } from "./formato";

export type Evento = { data: string; tipo: string; testo: string };

export function eventiImmobile(p: Portafoglio, immobileId: string): Evento[] {
  const out: Evento[] = [];
  const unita = unitaDi(p, immobileId);
  const ids = new Set(unita.map((u) => u.id));
  const nome = (id: string) => p.soggetti.find((s) => s.id === id)?.nome ?? "?";

  for (const u of unita) {
    const versioni = p.catasto.filter((v) => v.unitaId === u.id).sort((a, b) => a.dal.localeCompare(b.dal));
    versioni.forEach((v, i) => {
      const prima = versioni[i - 1];
      const desc = `${v.categoria}${v.classe ? " classe " + v.classe : ""}, rendita ${euro(v.rendita)}`;
      out.push({
        data: v.dal, tipo: "Catasto",
        testo: prima
          ? `${u.etichetta}: variazione da ${prima.categoria}${prima.classe ? " classe " + prima.classe : ""}, rendita ${euro(prima.rendita)}, a ${desc}${v.causale ? ` (${v.causale})` : ""}`
          : `${u.etichetta}: ${desc}${v.causale ? ` (${v.causale})` : ""}`,
      });
    });
    const date = [...new Set(p.quote.filter((q) => q.unitaId === u.id).map((q) => q.dal))].sort();
    for (const d of date) {
      const qs = p.quote.filter((q) => q.unitaId === u.id && q.dal === d);
      out.push({
        data: d, tipo: "Titolarità",
        testo: `${u.etichetta}: ${qs.map((q) => `${nome(q.soggettoId)} ${q.percentuale}% ${et(q.diritto).toLowerCase()}`).join(", ")}${qs[0]?.causale ? ` (${qs[0].causale})` : ""}`,
      });
    }
  }
  const stati = p.stati.filter((s) => s.immobileId === immobileId).sort((a, b) => a.dal.localeCompare(b.dal));
  stati.forEach((s, i) => out.push({ data: s.dal, tipo: "Stato", testo: i ? `Da ${et(stati[i - 1].stato).toLowerCase()} a ${et(s.stato).toLowerCase()}` : `Stato iniziale: ${et(s.stato).toLowerCase()}` }));

  for (const c of p.contratti.filter((c) => ids.has(c.unitaId))) {
    const inq = inquiliniDiContratto(p, c.id).filter((x) => x.ruolo !== "garante").map((x) => x.inquilino.nome).join(", ");
    const canoni = p.canoni.filter((v) => v.contrattoId === c.id).sort((a, b) => a.dal.localeCompare(b.dal));
    out.push({ data: c.dataInizio, tipo: "Contratto", testo: `Inizio contratto ${c.tipo}${inq ? " con " + inq : ""}${canoni[0] ? `, canone ${euro(canoni[0].importoMensile)}` : ""}, ${et(c.regime).toLowerCase()}` });
    canoni.slice(1).forEach((v, i) => out.push({ data: v.dal, tipo: "Canone", testo: `${et(v.causale)}: da ${euro(canoni[i].importoMensile)} a ${euro(v.importoMensile)}` }));
    if (c.cessatoIl) out.push({ data: c.cessatoIl, tipo: "Contratto", testo: `Fine contratto${inq ? " " + inq : ""}` });
  }
  const condIds = new Set(p.unitaCondominio.filter((uc) => ids.has(uc.unitaId)).map((uc) => uc.condominioId));
  for (const cid of condIds) {
    const amm = p.amministratori.filter((a) => a.condominioId === cid).sort((a, b) => a.dal.localeCompare(b.dal));
    amm.slice(1).forEach((a, i) => out.push({ data: a.dal, tipo: "Condominio", testo: `Cambio amministratore: da ${amm[i].studio} a ${a.studio}${a.iban !== amm[i].iban ? ", nuovo IBAN" : ""}` }));
  }
  for (const m of p.manutenzioni.filter((m) => m.immobileId === immobileId && m.straordinaria)) {
    out.push({ data: m.data, tipo: "Lavori", testo: `${m.descrizione}, ${euro(m.importo)}${m.bonus ? ` · ${m.bonus}` : ""}` });
  }
  for (const v of p.valutazioni.filter((v) => v.immobileId === immobileId)) {
    out.push({ data: v.data, tipo: "Valore", testo: `${et(v.fonte)}: ${euro(v.valore)}${v.note ? ` (${v.note})` : ""}` });
  }
  const imm = p.immobili.find((i) => i.id === immobileId);
  if (imm?.archiviatoIl) out.push({ data: imm.archiviatoIl, tipo: "Stato", testo: `Immobile archiviato (venduto o uscito dal portafoglio) il ${fd(imm.archiviatoIl)}` });
  return out.sort((a, b) => b.data.localeCompare(a.data) || a.tipo.localeCompare(b.tipo));
}
