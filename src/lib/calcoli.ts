/**
 * Logica di dominio pura: situazione a una data, imposte, scadenze, cash flow.
 * Nessun accesso al database: riceve un Portafoglio già caricato.
 *
 * ATTENZIONE: le regole fiscali qui sono semplificate e vanno validate con il commercialista
 * (vedi README, sezione "Calcoli fiscali").
 */
import type { Portafoglio } from "./portafoglio";
import { fineContratto, tappeContratto, regolaRinnovo } from "./rinnovi";
import { oggi as oggiIso } from "./date";
import { data as dataIt } from "./formato";
import {
  aggiungiGiorni,
  aggiungiMesi,
  giorniTra,
  giornoNelMese,
  limitiMese,
  mesi,
  validaAl,
  versioneAl,
} from "./date";

type P = Portafoglio;
type Contratto = P["contratti"][number];
type Unita = P["unita"][number];

// ---------------------------------------------------------------- Situazione a una data

export function catastoAl(p: P, unitaId: string, data: string) {
  return versioneAl(p.catasto.filter((v) => v.unitaId === unitaId), data);
}

export function quoteAl(p: P, unitaId: string, data: string) {
  return p.quote.filter((q) => q.unitaId === unitaId && validaAl(q, data));
}

export function statoAl(p: P, immobileId: string, data: string) {
  return versioneAl(p.stati.filter((v) => v.immobileId === immobileId), data);
}

export function amministratoreAl(p: P, condominioId: string, data: string) {
  return versioneAl(p.amministratori.filter((v) => v.condominioId === condominioId), data);
}

export function unitaDi(p: P, immobileId: string): Unita[] {
  return p.unita.filter((u) => u.immobileId === immobileId);
}

export function immobileDiUnita(p: P, unitaId: string) {
  const u = p.unita.find((x) => x.id === unitaId);
  return u ? p.immobili.find((i) => i.id === u.immobileId) : undefined;
}

/** Quota economica del soggetto sull'unità alla data (proprietà e usufrutto contano per i redditi). */
export function quotaReddito(p: P, unitaId: string, soggettoId: string | null, data: string): number {
  if (!soggettoId) return 1;
  return quoteAl(p, unitaId, data)
    .filter((q) => q.soggettoId === soggettoId && q.diritto !== "nuda_proprieta")
    .reduce((s, q) => s + q.percentuale / 100, 0);
}

export function quotaImmobile(p: P, immobileId: string, soggettoId: string | null, data: string): number {
  if (!soggettoId) return 1;
  const us = unitaDi(p, immobileId);
  if (!us.length) return 0;
  return Math.max(...us.map((u) => quotaReddito(p, u.id, soggettoId, data)));
}

/** Primo giorno da cui l'immobile entra nei conteggi: il 1° del mese successivo a quello di acquisto (null se la data non è indicata). */
export function inizioPossesso(p: P, immobileId: string): string | null {
  const imm = p.immobili.find((i) => i.id === immobileId);
  return imm?.dataAcquisto ? aggiungiMesi(`${imm.dataAcquisto.slice(0, 7)}-01`, 1) : null;
}

/** Come inizioPossesso, partendo dall'unità. */
export function inizioPossessoUnita(p: P, unitaId: string): string | null {
  const imm = immobileDiUnita(p, unitaId);
  return imm ? inizioPossesso(p, imm.id) : null;
}

export function soggettiImmobile(p: P, immobileId: string, data: string) {
  const ids = new Set(unitaDi(p, immobileId).flatMap((u) => quoteAl(p, u.id, data).map((q) => q.soggettoId)));
  return p.soggetti.filter((s) => ids.has(s.id));
}

export function canoneAl(p: P, contrattoId: string, data: string): number {
  return versioneAl(p.canoni.filter((c) => c.contrattoId === contrattoId), data)?.importoMensile ?? 0;
}

export function contrattoAttivoAl(c: Contratto, data: string): boolean {
  return c.dataInizio <= data && fineContratto(c) >= data;
}

export function inquiliniDiContratto(p: P, contrattoId: string, data?: string) {
  return p.contrattiInquilini
    .filter((ci) => ci.contrattoId === contrattoId && (!data || validaAl(ci, data)))
    .map((ci) => ({ ...ci, inquilino: p.inquilini.find((i) => i.id === ci.inquilinoId)! }))
    .filter((x) => x.inquilino);
}

export function contrattiDiImmobile(p: P, immobileId: string) {
  const ids = new Set(unitaDi(p, immobileId).map((u) => u.id));
  return p.contratti.filter((c) => ids.has(c.unitaId));
}

// ---------------------------------------------------------------- Valore e costi

export function valoreRiferimento(p: P, immobileId: string) {
  const vs = p.valutazioni.filter((v) => v.immobileId === immobileId).sort((a, b) => a.data.localeCompare(b.data));
  return vs.filter((v) => v.riferimento).at(-1) ?? vs.filter((v) => v.fonte !== "omi").at(-1) ?? vs.at(-1);
}

export function costoInvestito(p: P, immobileId: string) {
  const acquisto = p.costi.filter((c) => c.immobileId === immobileId).reduce((s, c) => s + c.importo, 0);
  const capitalizzate = p.manutenzioni
    .filter((m) => m.immobileId === immobileId && m.capitalizzata)
    .reduce((s, m) => s + m.importo, 0);
  return { acquisto, capitalizzate, totale: acquisto + capitalizzate };
}

// ---------------------------------------------------------------- IMU

/** Moltiplicatori catastali IMU (L. 160/2019). */
export function moltiplicatoreImu(categoria: string): number {
  const c = categoria.toUpperCase().replace(/\s/g, "");
  if (c === "A/10") return 80;
  if (c.startsWith("A") || ["C/2", "C/6", "C/7"].includes(c)) return 160;
  if (c.startsWith("B") || ["C/3", "C/4", "C/5"].includes(c)) return 140;
  if (c === "D/5") return 80;
  if (c.startsWith("D")) return 65;
  if (c === "C/1") return 55;
  return 160;
}

export function aliquotaImu(p: P, anno: number, comune: string): number {
  const perComune = p.parametri.find((x) => x.anno === anno && x.comune?.toLowerCase() === comune.toLowerCase());
  const generale = p.parametri.find((x) => x.anno === anno && !x.comune);
  return (perComune ?? generale)?.aliquotaImuPerMille ?? 10.6;
}

export type RigaImu = {
  unitaId: string;
  immobileId: string;
  soggettoId: string;
  categoria: string;
  rendita: number;
  base: number;
  quota: number;
  aliquotaPerMille: number;
  esente: boolean;
  importo: number;
  /** Mesi di possesso nell'anno (12 = anno intero). */
  mesi: number;
};

/**
 * IMU annua per unità e soggetto, con la situazione al 31/12 dell'anno (semplificazione:
 * non pesa i mesi di possesso). Paga il proprietario o l'usufruttuario, non il nudo proprietario.
 * Esente l'abitazione principale non di lusso (A/1, A/8, A/9 restano soggette).
 */
/**
 * Mesi di possesso nell'anno ai fini IMU (L. 160/2019, c. 761): conta il mese posseduto per più della metà dei giorni;
 * il giorno del trasferimento è dell'acquirente, che tiene il mese anche a parità di giorni.
 */
export function mesiPossessoImu(anno: number, da: string, a: string | null): number {
  let n = 0;
  for (let m = 1; m <= 12; m++) {
    const [inizio, fine] = limitiMese(`${anno}-${String(m).padStart(2, "0")}`);
    const ini = da > inizio ? da : inizio;
    const fin = a && a < fine ? a : fine;
    if (fin < ini) continue;
    const giorni = giorniTra(ini, fin) + 1;
    const lunghezza = giorniTra(inizio, fine) + 1;
    const acquistoNelMese = da > inizio && da <= fine;
    if (giorni * 2 > lunghezza || (acquistoNelMese && giorni * 2 === lunghezza)) n++;
  }
  return n;
}

export function imuAnno(p: P, anno: number, soggettoId?: string | null): RigaImu[] {
  const inizioAnno = `${anno}-01-01`;
  const fineAnno = `${anno}-12-31`;
  const out: RigaImu[] = [];
  for (const u of p.unita) {
    const imm = p.immobili.find((i) => i.id === u.immobileId);
    if (!imm || (imm.archiviatoIl && imm.archiviatoIl < inizioAnno)) continue;
    if (imm.dataAcquisto && imm.dataAcquisto > fineAnno) continue;
    for (const q of p.quote) {
      if (q.unitaId !== u.id || q.dal > fineAnno || (q.al && q.al < inizioAnno)) continue;
      if (q.diritto === "nuda_proprieta") continue;
      if (soggettoId && q.soggettoId !== soggettoId) continue;
      // Possesso: dalla quota (non prima dell'acquisto) fino alla sua chiusura o all'archiviazione dell'immobile.
      const da = imm.dataAcquisto && imm.dataAcquisto > q.dal ? imm.dataAcquisto : q.dal;
      const fineQ = [q.al, imm.archiviatoIl].filter((x): x is string => !!x).sort()[0] ?? null;
      const mesiPossesso = mesiPossessoImu(anno, da, fineQ);
      if (!mesiPossesso) continue;
      const alCatasto = fineQ && fineQ < fineAnno ? fineQ : fineAnno;
      const cat = catastoAl(p, u.id, alCatasto);
      if (!cat) continue;
      const base = cat.rendita * 1.05 * moltiplicatoreImu(cat.categoria);
      const lusso = ["A/1", "A/8", "A/9"].includes(cat.categoria);
      const esente = q.abitazionePrincipale && !lusso;
      const aliquota = aliquotaImu(p, anno, imm.comune);
      const importo = esente ? 0 : Math.round(base * (aliquota / 1000) * (q.percentuale / 100) * (mesiPossesso / 12) * 100) / 100;
      out.push({
        unitaId: u.id, immobileId: imm.id, soggettoId: q.soggettoId, categoria: cat.categoria,
        rendita: cat.rendita, base, quota: q.percentuale, aliquotaPerMille: aliquota, esente, importo, mesi: mesiPossesso,
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------- Canoni e cedolare

export function canoniMese(p: P, c: Contratto, mese: string): number {
  const [inizio, fine] = limitiMese(mese);
  if (c.dataInizio > fine || fineContratto(c) < inizio) return 0;
  // I canoni prima dell'acquisto spettano al proprietario di allora.
  const possesso = inizioPossessoUnita(p, c.unitaId);
  if (possesso && fine < possesso) return 0;
  return canoneAl(p, c.id, c.dataInizio > inizio ? c.dataInizio : inizio);
}

export type RigaCedolare = { contrattoId: string; soggettoId: string; canoniAnno: number; aliquota: number; imposta: number };

/** Cedolare secca stimata: canoni di competenza dell'anno × aliquota × quota del soggetto. */
export function cedolareAnno(p: P, anno: number, soggettoId?: string | null): RigaCedolare[] {
  const out: RigaCedolare[] = [];
  for (const c of p.contratti) {
    if (c.regime !== "cedolare" || c.profilo === "breve") continue;
    const tot = mesi(`${anno}-01`, `${anno}-12`).reduce((s, m) => s + canoniMese(p, c, m), 0);
    if (!tot) continue;
    const aliquota = c.aliquotaCedolare ?? 21;
    for (const q of quoteAl(p, c.unitaId, `${anno}-12-31`)) {
      if (q.diritto === "nuda_proprieta") continue;
      if (soggettoId && q.soggettoId !== soggettoId) continue;
      const quota = q.percentuale / 100;
      out.push({ contrattoId: c.id, soggettoId: q.soggettoId, canoniAnno: tot * quota, aliquota, imposta: Math.round(tot * quota * aliquota) / 100 });
    }
  }
  return out;
}

/** Redditi da locazione dell'anno per soggetto (canoni + affitti brevi netti di commissioni). */
export function redditiAnno(p: P, anno: number, soggettoId: string) {
  let canoni = 0;
  for (const c of p.contratti) {
    if (c.profilo === "breve") continue;
    const q = quotaReddito(p, c.unitaId, soggettoId, `${anno}-12-31`);
    if (!q) continue;
    canoni += mesi(`${anno}-01`, `${anno}-12`).reduce((s, m) => s + canoniMese(p, c, m), 0) * q;
  }
  let brevi = 0;
  for (const b of p.prenotazioni) {
    if (!b.arrivo.startsWith(String(anno))) continue;
    const q = quotaReddito(p, b.unitaId, soggettoId, b.arrivo);
    brevi += (b.lordo - (b.commissione ?? 0)) * q;
  }
  return { canoni, brevi };
}

// ---------------------------------------------------------------- Scadenze

export type Scadenza = {
  chiave: string;
  data: string;
  titolo: string;
  categoria: "Canoni" | "Condominio" | "Fisco" | "Locazioni" | "Inquilini" | "Documenti" | "Manutenzioni" | "Mutui" | "Altro";
  importo: number | null;
  entrata: boolean;
  immobileId: string | null;
  link: string | null;
  fatta: boolean;
  /** Scadenza inserita a mano (tabella scadenze) */
  manuale?: boolean;
};

/** Tutte le scadenze nell'intervallo [da, a], calcolate dai dati. */
export function scadenzeTra(p: P, da: string, a: string): Scadenza[] {
  const chiuse = new Set(p.scadenzeChiuse.map((x) => x.chiave));
  const out: Scadenza[] = [];
  const aggiungi = (x: Omit<Scadenza, "fatta">, fatta?: boolean) => {
    if (x.data < da || x.data > a) return;
    out.push({ ...x, fatta: fatta ?? chiuse.has(x.chiave) });
  };
  /** Le voci legate a un'unità contano solo dal mese successivo all'acquisto. */
  const add = (x: Omit<Scadenza, "fatta">, fatta?: boolean, unitaId?: string | null) => {
    const possesso = unitaId ? inizioPossessoUnita(p, unitaId) : null;
    if (possesso && x.data < possesso) return;
    aggiungi(x, fatta);
  };
  const immDiUnita = (unitaId: string) => immobileDiUnita(p, unitaId);

  // Canoni attesi, mese per mese
  for (const c of p.contratti) {
    if (c.profilo === "breve") continue;
    const imm = immDiUnita(c.unitaId);
    const fine = fineContratto(c);
    const ultimo = fine < a ? fine : a;
    const possesso = inizioPossessoUnita(p, c.unitaId);
    const add = (x: Omit<Scadenza, "fatta">, fatta?: boolean) => {
      if (possesso && x.data < possesso) return;
      aggiungi(x, fatta);
    };
    const nomi = inquiliniDiContratto(p, c.id).filter((x) => x.ruolo === "conduttore").map((x) => x.inquilino.nome);
    for (const m of mesi(c.dataInizio.slice(0, 7), ultimo.slice(0, 7))) {
      const importo = canoniMese(p, c, m);
      if (!importo) continue;
      const chiave = `canone:${c.id}:${m}`;
      const incassato = p.movimenti.some((mv) => mv.origineTipo === "canone" && mv.origineId === c.id && mv.competenza === m);
      add(
        {
          chiave, data: giornoNelMese(m, c.giornoPagamento), titolo: `Canone ${m.slice(5)}/${m.slice(0, 4)}${nomi.length ? " · " + nomi.join(", ") : ""}`,
          categoria: "Canoni", importo, entrata: true, immobileId: imm?.id ?? null, link: `/contratti/${c.id}`,
        },
        incassato || chiuse.has(chiave),
      );
    }
    // Fine contratto e disdetta
    if (c.stato === "attivo") {
      // Scadenze con i rinnovi taciti: quelle fino alla data di fine scritta e quelle future (i rinnovi già avvenuti non servono più).
      const regola = regolaRinnovo(c);
      const comune = { categoria: "Locazioni", importo: null, entrata: false, immobileId: imm?.id ?? null, link: `/contratti/${c.id}` } as const;
      for (const t of tappeContratto(c, a, regola)) {
        if (t.data > c.dataFine && t.data < oggiIso()) continue;
        const quando = `${regola.preavvisoMesi} mesi prima della scadenza del ${dataIt(t.data)}`;
        if (t.tipo === "prima") add({ ...comune, chiave: `disdetta:${c.id}:${t.data}`, data: t.entro, titolo: `Termine per l'eventuale diniego di rinnovo alla prima scadenza, solo per i motivi di legge (${quando})` });
        else if (t.tipo === "libera") add({ ...comune, chiave: `disdetta:${c.id}:${t.data}`, data: t.entro, titolo: `Termine per l'eventuale disdetta (${quando}); altrimenti rinnovo tacito` });
        add({ ...comune, chiave: `fine:${c.id}:${t.data}`, data: t.data, titolo: t.tipo === "finale" ? "Scadenza contratto: fine (nessun rinnovo tacito)" : `Scadenza contratto${t.stimata ? " (stimata)" : ""}: si rinnova tacitamente se non disdetto` });
      }
      // Anniversari: ISTAT e registro annuale
      for (let anno = Number(da.slice(0, 4)); anno <= Number(a.slice(0, 4)); anno++) {
        const anniv = `${anno}${c.dataInizio.slice(4)}`;
        if (anniv <= c.dataInizio || anniv > fine) continue;
        if (c.istat && c.regime !== "cedolare") {
          add({ chiave: `istat:${c.id}:${anno}`, data: anniv, titolo: `Aggiornamento ISTAT del canone (${c.istatPercentuale ?? 75}%)`, categoria: "Locazioni", importo: null, entrata: false, immobileId: imm?.id ?? null, link: `/contratti/${c.id}` });
        }
        if (c.regime !== "cedolare") {
          const imposta = Math.max(67, Math.round(canoneAl(p, c.id, anniv) * 12 * 0.02 * 100) / 100);
          add({ chiave: `registro:${c.id}:${anno}`, data: aggiungiGiorni(anniv, 30), titolo: "Imposta di registro annuale (2%)", categoria: "Fisco", importo: imposta, entrata: false, immobileId: imm?.id ?? null, link: `/contratti/${c.id}` });
        }
      }
    }
  }

  // Rate condominiali
  for (const r of p.rate) {
    const cond = p.condomini.find((x) => x.id === r.condominioId);
    const imm = r.unitaId ? immDiUnita(r.unitaId) : undefined;
    add({ chiave: `rata:${r.id}`, data: r.scadenza, titolo: `${r.descrizione}${cond ? " · " + cond.nome : ""}`, categoria: "Condominio", importo: r.importo, entrata: false, immobileId: imm?.id ?? null, link: `/condomini/${r.condominioId}` }, !!r.pagataIl || chiuse.has(`rata:${r.id}`), r.unitaId);
  }

  // Garanzie in scadenza (non restituite)
  for (const g of p.garanzie) {
    if (!g.scadenza || g.restituitaIl) continue;
    const c = p.contratti.find((x) => x.id === g.contrattoId);
    const imm = c ? immDiUnita(c.unitaId) : undefined;
    const inq = p.inquilini.find((i) => i.id === g.inquilinoId);
    add({ chiave: `garanzia:${g.id}:${g.scadenza}`, data: g.scadenza, titolo: `Scadenza ${g.tipo.replace("_", " ")}${inq ? " · " + inq.nome : ""}`, categoria: "Inquilini", importo: null, entrata: false, immobileId: imm?.id ?? null, link: inq ? `/inquilini/${inq.id}` : null }, undefined, c?.unitaId);
  }

  // Documenti con scadenza
  for (const d of p.documenti) {
    if (!d.scadenza) continue;
    const inq = d.inquilinoId ? p.inquilini.find((i) => i.id === d.inquilinoId) : undefined;
    add({ chiave: `doc:${d.id}:${d.scadenza}`, data: d.scadenza, titolo: `Scadenza ${d.tipo ?? "documento"}: ${d.nomeFile}${inq ? " · " + inq.nome : ""}`, categoria: "Documenti", importo: null, entrata: false, immobileId: d.immobileId, link: inq ? `/inquilini/${inq.id}` : d.immobileId ? `/immobili/${d.immobileId}?tab=documenti` : "/documenti" });
  }

  // Manutenzioni programmate
  for (const m of p.manutenzioni) {
    if (!m.prossimaScadenza) continue;
    add({ chiave: `manut:${m.id}:${m.prossimaScadenza}`, data: m.prossimaScadenza, titolo: `Manutenzione: ${m.descrizione}`, categoria: "Manutenzioni", importo: null, entrata: false, immobileId: m.immobileId, link: `/immobili/${m.immobileId}?tab=costi` });
  }

  // IMU: acconto 16 giugno, saldo 16 dicembre
  for (let anno = Number(da.slice(0, 4)); anno <= Number(a.slice(0, 4)); anno++) {
    const tot = imuAnno(p, anno).reduce((s, r) => s + r.importo, 0);
    if (!tot) continue;
    const metà = Math.round((tot / 2) * 100) / 100;
    add({ chiave: `imu:${anno}:acconto`, data: `${anno}-06-16`, titolo: `IMU ${anno}, acconto`, categoria: "Fisco", importo: metà, entrata: false, immobileId: null, link: "/fisco" });
    add({ chiave: `imu:${anno}:saldo`, data: `${anno}-12-16`, titolo: `IMU ${anno}, saldo`, categoria: "Fisco", importo: metà, entrata: false, immobileId: null, link: "/fisco" });
  }

  // Scadenze inserite a mano
  for (const s of p.scadenze) {
    add({ chiave: `manuale:${s.id}`, data: s.data, titolo: s.titolo, categoria: (s.categoria as Scadenza["categoria"]) ?? "Altro", importo: s.importo, entrata: false, immobileId: s.immobileId, link: s.immobileId ? `/immobili/${s.immobileId}` : null, manuale: true }, !!s.fattaIl);
  }

  return out.sort((x, y) => x.data.localeCompare(y.data) || x.titolo.localeCompare(y.titolo));
}

/** Filtra le scadenze sugli immobili di un titolare (le voci globali restano). */
export function filtraPerSoggetto(p: P, sc: Scadenza[], soggettoId: string | null, data: string): Scadenza[] {
  if (!soggettoId) return sc;
  return sc.filter((s) => !s.immobileId || quotaImmobile(p, s.immobileId, soggettoId, data) > 0);
}

// ---------------------------------------------------------------- Cash flow

export type MeseCashFlow = {
  mese: string;
  entratePreviste: number;
  uscitePreviste: number;
  entrateRegistrate: number;
  usciteRegistrate: number;
  dettaglio: { voce: string; importo: number; entrata: boolean }[];
};

/**
 * Cash flow previsionale per mese, per la quota del soggetto (o totale).
 * Entrate: canoni da contratto, affitti brevi netti. Uscite: rate condominiali, IMU, rate dei mutui,
 * scadenze manuali con importo, manutenzioni registrate.
 */
export function cashFlow(p: P, da: string, a: string, soggettoId: string | null = null): MeseCashFlow[] {
  const out = mesi(da, a).map<MeseCashFlow>((mese) => ({ mese, entratePreviste: 0, uscitePreviste: 0, entrateRegistrate: 0, usciteRegistrate: 0, dettaglio: [] }));
  const byMese = new Map(out.map((m) => [m.mese, m]));
  const voce = (mese: string, nome: string, importo: number, entrata: boolean) => {
    const m = byMese.get(mese);
    if (!m || !importo) return;
    if (entrata) m.entratePreviste += importo;
    else m.uscitePreviste += importo;
    m.dettaglio.push({ voce: nome, importo, entrata });
  };

  for (const c of p.contratti) {
    if (c.profilo === "breve") continue;
    for (const m of out) {
      const q = quotaReddito(p, c.unitaId, soggettoId, limitiMese(m.mese)[0]);
      voce(m.mese, "Canoni", canoniMese(p, c, m.mese) * q, true);
    }
  }
  for (const b of p.prenotazioni) {
    voce(b.arrivo.slice(0, 7), "Affitti brevi", (b.lordo - (b.commissione ?? 0)) * quotaReddito(p, b.unitaId, soggettoId, b.arrivo), true);
  }
  for (const r of p.rate) {
    const possesso = r.unitaId ? inizioPossessoUnita(p, r.unitaId) : null;
    if (possesso && r.scadenza < possesso) continue;
    const q = r.unitaId ? quotaReddito(p, r.unitaId, soggettoId, r.scadenza) : soggettoId ? 0 : 1;
    voce(r.scadenza.slice(0, 7), "Condominio", r.importo * q, false);
  }
  const anni = new Set(out.map((m) => Number(m.mese.slice(0, 4))));
  for (const anno of anni) {
    const tot = imuAnno(p, anno, soggettoId).reduce((s, r) => s + r.importo, 0);
    voce(`${anno}-06`, "IMU", tot / 2, false);
    voce(`${anno}-12`, "IMU", tot / 2, false);
  }
  for (const mu of p.mutui) {
    if (soggettoId && mu.soggettoId && mu.soggettoId !== soggettoId) continue;
    for (const m of out) {
      const giorno = giornoNelMese(m.mese, mu.giornoRata);
      if (giorno >= mu.dataInizio && giorno <= mu.dataFine) voce(m.mese, "Mutuo", mu.rataMensile, false);
    }
  }
  for (const s of p.scadenze) {
    if (s.importo && (!soggettoId || !s.immobileId || quotaImmobile(p, s.immobileId, soggettoId, s.data) > 0)) voce(s.data.slice(0, 7), s.categoria, s.importo, false);
  }
  for (const mt of p.manutenzioni) {
    if (mt.aCarico !== "proprietario") continue;
    voce(mt.data.slice(0, 7), "Manutenzioni", mt.importo * quotaImmobile(p, mt.immobileId, soggettoId, mt.data), false);
  }
  for (const mv of p.movimenti) {
    const m = byMese.get(mv.data.slice(0, 7));
    if (!m) continue;
    if (soggettoId && mv.soggettoId && mv.soggettoId !== soggettoId) continue;
    const q = soggettoId && mv.immobileId && !mv.soggettoId ? quotaImmobile(p, mv.immobileId, soggettoId, mv.data) : 1;
    if (mv.direzione === "entrata") m.entrateRegistrate += mv.importo * q;
    else m.usciteRegistrate += mv.importo * q;
  }
  return out;
}

/** Rendimento annuo stimato di un immobile sui 12 mesi successivi alla data. */
export function rendimento(p: P, immobileId: string, data: string, soggettoId: string | null = null) {
  const fine = aggiungiMesi(data, 11);
  const contr = contrattiDiImmobile(p, immobileId);
  let entrate = 0;
  for (const c of contr) {
    if (c.profilo === "breve") continue;
    for (const m of mesi(data.slice(0, 7), fine.slice(0, 7))) entrate += canoniMese(p, c, m) * quotaReddito(p, c.unitaId, soggettoId, data);
  }
  const unitaIds = new Set(unitaDi(p, immobileId).map((u) => u.id));
  const annoPrima = `${Number(data.slice(0, 4)) - 1}`;
  for (const b of p.prenotazioni) if (unitaIds.has(b.unitaId) && b.arrivo.startsWith(annoPrima)) entrate += (b.lordo - (b.commissione ?? 0)) * quotaReddito(p, b.unitaId, soggettoId, b.arrivo);
  const possesso = inizioPossesso(p, immobileId);
  const condominio = p.rate.filter((r) => r.unitaId && unitaIds.has(r.unitaId) && r.scadenza >= data && r.scadenza <= fine && (!possesso || r.scadenza >= possesso)).reduce((s, r) => s + r.importo, 0);
  const imu = imuAnno(p, Number(data.slice(0, 4)), soggettoId).filter((r) => r.immobileId === immobileId).reduce((s, r) => s + r.importo, 0);
  const costi = condominio * quotaImmobile(p, immobileId, soggettoId, data) + imu;
  const valore = valoreRiferimento(p, immobileId)?.valore ?? 0;
  const investito = costoInvestito(p, immobileId).totale;
  const q = quotaImmobile(p, immobileId, soggettoId, data);
  return {
    entrate,
    costi,
    netto: entrate - costi,
    suValore: valore ? ((entrate - costi) / (valore * q)) * 100 : null,
    suCosto: investito ? ((entrate - costi) / (investito * q)) * 100 : null,
  };
}

// ---------------------------------------------------------------- Abbinamento riparto

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

/**
 * Propone l'unità a cui appartiene una riga di riparto, confrontando nome (con alias dei titolari)
 * e unità (scala/interno/millesimi). Restituisce un punteggio 0-1.
 */
export function proponiAbbinamento(
  p: P,
  condominioId: string,
  riga: { nome: string; scala?: string | null; interno?: string | null; millesimi?: number | null },
  data: string,
): { unitaId: string; punteggio: number; motivi: string[] } | null {
  const candidate = p.unitaCondominio.filter((uc) => uc.condominioId === condominioId);
  let migliore: { unitaId: string; punteggio: number; motivi: string[] } | null = null;
  const nomeRiga = norm(riga.nome);
  for (const uc of candidate) {
    const u = p.unita.find((x) => x.id === uc.unitaId);
    if (!u) continue;
    const motivi: string[] = [];
    let punti = 0;
    const nomi = quoteAl(p, u.id, data).flatMap((q) => {
      const s = p.soggetti.find((x) => x.id === q.soggettoId);
      return s ? [s.nome, ...p.alias.filter((a) => a.soggettoId === s.id).map((a) => a.alias)] : [];
    });
    if (nomi.some((n) => norm(n) === nomeRiga)) {
      punti += 0.5;
      motivi.push("nome identico");
    } else if (nomi.some((n) => norm(n).split(" ").some((parola) => parola.length > 2 && nomeRiga.includes(parola)))) {
      punti += 0.25;
      motivi.push("nome simile");
    }
    if (riga.interno && u.interno && norm(riga.interno) === norm(u.interno)) {
      punti += 0.2;
      motivi.push("stesso interno");
    }
    if (riga.scala && u.scala && norm(riga.scala) === norm(u.scala)) {
      punti += 0.1;
      motivi.push("stessa scala");
    }
    if (riga.millesimi && uc.millesimi && Math.abs(riga.millesimi - uc.millesimi) < 0.01) {
      punti += 0.2;
      motivi.push("stessi millesimi");
    }
    if (punti > 0 && (!migliore || punti > migliore.punteggio)) migliore = { unitaId: u.id, punteggio: Math.min(1, punti), motivi };
  }
  return migliore;
}

/** Totale delle voci di una riga confrontato con il totale dichiarato nel riparto. */
export function verificaRiga(p: P, rigaId: string) {
  const riga = p.righe.find((r) => r.id === rigaId);
  const somma = p.voci.filter((v) => v.rigaId === rigaId).reduce((s, v) => s + v.importo, 0);
  const ok = riga?.totale == null || Math.abs(somma - riga.totale) < 0.05;
  return { somma, totale: riga?.totale ?? null, ok };
}
