import { aggiungiGiorni, aggiungiMesi, giorniTra } from "./date";

/** Dati del contratto che servono a stimare rinnovi e termini di disdetta. */
export type DatiRinnovo = {
  profilo: string;
  tipo: string;
  dataInizio: string;
  dataFine: string;
  stato: string;
  cessatoIl: string | null;
  rinnovoMesi: number | null;
  preavvisoMesi: number | null;
};

export type Regola = {
  /** Descrizione leggibile della regola applicata. */
  descrizione: string;
  /** Primo periodo e periodo di rinnovo/proroga "vincolato" (anni), se il tipo è del genere 4+4, 3+2, 6+6. */
  primo: number | null;
  secondo: number | null;
  /** Durata in mesi dei rinnovi taciti successivi; 0 = nessun rinnovo tacito; null = non riconosciuta. */
  rinnovoMesi: number | null;
  preavvisoMesi: number;
  /** true se alla prima scadenza il locatore può negare il rinnovo solo per i motivi di legge. */
  primaVincolata: boolean;
  /** Riferimento normativo per le lettere. */
  norma: string;
  nota?: string;
  /** Valori corretti a mano nel contratto. */
  corretta: boolean;
};

export type Tappa = {
  /** Data di scadenza (ultimo giorno del periodo). */
  data: string;
  /** "prima": alla prima scadenza il locatore può solo negare il rinnovo per motivi di legge;
   *  "libera": ciascuna parte può dare disdetta, altrimenti rinnovo tacito;
   *  "finale": il contratto finisce senza rinnovo tacito. */
  tipo: "prima" | "libera" | "finale";
  /** Termine entro cui la comunicazione deve arrivare all'altra parte. */
  entro: string;
  /** true se la data è calcolata (non è la data di fine scritta nel contratto). */
  stimata: boolean;
  /** 0 = periodo iniziale, 1 = dopo il primo rinnovo/proroga, ecc. */
  n: number;
};

export type StatoRinnovo = {
  regola: Regola;
  /** Prossima scadenza (oggi compreso). */
  prossima: Tappa | null;
  /** Prima scadenza in cui c'è ancora tempo per comunicare (entro >= oggi). */
  utile: Tappa | null;
  /** Prima scadenza a disdetta libera (o finale) con termine non ancora passato. */
  libera: Tappa | null;
  /** Contratto senza rinnovo tacito già oltre la data di fine ma non chiuso. */
  scaduto: boolean;
};

const anni = (t: string) => t.match(/(\d+)\s*\+\s*(\d+)/);

/** Regola di rinnovo dedotta dal tipo di contratto, con le eventuali correzioni manuali. */
export function regolaRinnovo(c: DatiRinnovo): Regola {
  const t = c.tipo.toLowerCase();
  const m = anni(t);
  let r: Regola;
  if (c.profilo === "breve" || /turist|comodato/.test(t)) {
    r = { descrizione: "Nessun rinnovo tacito", primo: null, secondo: null, rinnovoMesi: 0, preavvisoMesi: 0, primaVincolata: false, norma: "", corretta: false };
  } else if (/student/.test(t)) {
    const durata = Math.max(1, Math.round(giorniTra(c.dataInizio, aggiungiGiorni(c.dataFine, 1)) / 30.44));
    r = {
      descrizione: "Studenti universitari: rinnovo per uguale periodo", primo: null, secondo: null, rinnovoMesi: durata, preavvisoMesi: 1, primaVincolata: false,
      norma: "art. 5, comma 2, L. 431/1998",
      nota: "Il contratto tipo per studenti si rinnova per uguale periodo se il conduttore non dà disdetta (da 1 a 3 mesi prima). Verifica nel contratto cosa è previsto per il locatore.",
      corretta: false,
    };
  } else if (/transitori/.test(t)) {
    r = { descrizione: "Transitorio: nessun rinnovo tacito", primo: null, secondo: null, rinnovoMesi: 0, preavvisoMesi: 0, primaVincolata: false, norma: "art. 5, comma 1, L. 431/1998", corretta: false };
  } else if (m) {
    const a = Number(m[1]), b = Number(m[2]);
    const commerciale = c.profilo === "commerciale" || a >= 6;
    if (commerciale) {
      const albergo = /albergh/.test(t);
      r = {
        descrizione: `${a}+${b}: rinnovo di ${a} anni in ${a} anni`, primo: a, secondo: b, rinnovoMesi: a * 12, preavvisoMesi: albergo ? 18 : 12, primaVincolata: true,
        norma: "artt. 28 e 29 L. 392/1978", corretta: false,
      };
    } else if (a === 3 && b === 2) {
      r = {
        descrizione: "3+2 concordato: proroga di 2 anni, poi rinnovo tacito", primo: 3, secondo: 2, rinnovoMesi: 24, preavvisoMesi: 6, primaVincolata: true,
        norma: "artt. 2, comma 5, e 3 L. 431/1998",
        nota: "Dopo i primi 5 anni le interpretazioni sulla durata del rinnovo tacito divergono (2 anni o di nuovo 3+2): qui si usano 2 anni, correggi se il contratto o il tuo consulente indicano diversamente.",
        corretta: false,
      };
    } else {
      r = {
        descrizione: `${a}+${b}: rinnovo di ${b} anni, poi rinnovo tacito di ${a} anni`, primo: a, secondo: b, rinnovoMesi: a * 12, preavvisoMesi: 6, primaVincolata: true,
        norma: "artt. 2, comma 1, e 3 L. 431/1998", corretta: false,
      };
    }
  } else {
    r = {
      descrizione: "Tipo non riconosciuto", primo: null, secondo: null, rinnovoMesi: null, preavvisoMesi: c.profilo === "commerciale" ? 12 : 6, primaVincolata: false, norma: "",
      nota: "Indica nel contratto la durata del rinnovo tacito (0 se non si rinnova) per stimare le scadenze successive.",
      corretta: false,
    };
  }
  if (c.rinnovoMesi != null) r = { ...r, rinnovoMesi: c.rinnovoMesi, corretta: true };
  if (c.preavvisoMesi != null) r = { ...r, preavvisoMesi: c.preavvisoMesi, corretta: true };
  return r;
}

/** Ultimo giorno del periodo che inizia il giorno dopo `fine` e dura `mesi`. */
function finePeriodo(fine: string, mesi: number) {
  return aggiungiGiorni(aggiungiMesi(aggiungiGiorni(fine, 1), mesi), -1);
}

/** Tutte le scadenze del contratto, dalla prima fino a `limite` compreso. */
export function tappeContratto(c: DatiRinnovo, limite: string, regola = regolaRinnovo(c)): Tappa[] {
  if (c.profilo === "breve") return [];
  const entro = (d: string) => (regola.preavvisoMesi ? aggiungiMesi(d, -regola.preavvisoMesi) : d);
  const out: Tappa[] = [];
  const push = (data: string, tipo: Tappa["tipo"], stimata: boolean) => out.push({ data, tipo, entro: entro(data), stimata, n: out.length });
  const rinnova = (regola.rinnovoMesi ?? 0) > 0;
  let ultima: string;
  if (regola.primo != null && regola.secondo != null && regola.primaVincolata) {
    const fineP1 = finePeriodo(aggiungiGiorni(c.dataInizio, -1), regola.primo * 12);
    const fineTot = finePeriodo(fineP1, regola.secondo * 12);
    // La data di fine scritta può essere quella del primo periodo (caso usuale) o quella dopo il rinnovo (es. 8 anni per un 4+4).
    const fineScrittaETotale = Math.abs(giorniTra(c.dataFine, fineTot)) <= 31;
    const p1 = fineScrittaETotale ? fineP1 : c.dataFine;
    const p2 = fineScrittaETotale ? c.dataFine : finePeriodo(c.dataFine, regola.secondo * 12);
    push(p1, "prima", fineScrittaETotale);
    push(p2, rinnova ? "libera" : "finale", !fineScrittaETotale);
    ultima = p2;
  } else {
    push(c.dataFine, rinnova ? "libera" : "finale", false);
    ultima = c.dataFine;
  }
  if (rinnova) {
    for (let i = 0; i < 200 && ultima <= limite; i++) {
      ultima = finePeriodo(ultima, regola.rinnovoMesi!);
      push(ultima, "libera", true);
    }
  }
  return out;
}

/** Prossima scadenza stimata e termini utili per la disdetta, alla data `oggi`. */
export function statoRinnovo(c: DatiRinnovo, oggi: string): StatoRinnovo {
  const regola = regolaRinnovo(c);
  const vuoto = { regola, prossima: null, utile: null, libera: null, scaduto: false };
  if (c.profilo === "breve" || c.stato === "cessato" || c.cessatoIl) return vuoto;
  const tappe = tappeContratto(c, aggiungiMesi(oggi, 12 * 30), regola);
  const prossima = tappe.find((t) => t.data >= oggi) ?? null;
  const utile = tappe.find((t) => t.data >= oggi && t.entro >= oggi && t.tipo !== "finale") ?? null;
  const libera = tappe.find((t) => t.data >= oggi && t.entro >= oggi && t.tipo !== "prima") ?? null;
  const ultima = tappe.at(-1);
  return { regola, prossima, utile, libera, scaduto: !prossima && !!ultima && ultima.tipo === "finale" };
}

/** true se il contratto, salvo disdetta, continua oltre la data di fine scritta. */
export function siRinnova(c: DatiRinnovo): boolean {
  return c.profilo !== "breve" && (regolaRinnovo(c).rinnovoMesi ?? 0) > 0;
}

/** Ultimo giorno di validità: data di cessazione se c'è; per i contratti che si rinnovano tacitamente nessun limite finché non vengono chiusi. */
export function fineContratto(c: DatiRinnovo): string {
  if (c.cessatoIl) return c.cessatoIl;
  if (c.stato === "attivo" && siRinnova(c)) return "9999-12-31";
  return c.dataFine;
}
