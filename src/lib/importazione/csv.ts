/** Lettura di file CSV scritti a mano, da Excel o da un LLM, e conversione dei valori all'italiana. */

export function norm(x: string | null | undefined): string {
  return (x ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** "Data di acquisto" → "data_di_acquisto". */
export function chiaveColonna(x: string): string {
  return norm(x).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

/** Righe e campi di un CSV. Riconosce il separatore (; , tab), le virgolette e dalle risposte degli LLM tiene solo il blocco ```. */
export function leggiCsv(testo: string): string[][] {
  let t = testo.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  // Risposta di un LLM: tiene solo il primo blocco ``` ... ``` (il resto sono commenti).
  const blocco = /^[ \t]*```[^\n]*\n([\s\S]*?)^[ \t]*```/m.exec(t);
  if (blocco) t = blocco[1];
  const prima = t.split("\n").find((l) => l.trim()) ?? "";
  const conta = (c: string) => {
    let n = 0;
    let q = false;
    for (const ch of prima) {
      if (ch === '"') q = !q;
      else if (!q && ch === c) n++;
    }
    return n;
  };
  const sep = [";", "\t", ","].sort((a, b) => conta(b) - conta(a))[0];
  const out: string[][] = [];
  let riga: string[] = [];
  let campo = "";
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') {
        if (t[i + 1] === '"') {
          campo += '"';
          i++;
        } else q = false;
      } else campo += ch;
      continue;
    }
    if (ch === '"' && campo.trim() === "") {
      q = true;
      campo = "";
    } else if (ch === sep) {
      riga.push(campo);
      campo = "";
    } else if (ch === "\n") {
      riga.push(campo);
      out.push(riga);
      riga = [];
      campo = "";
    } else if (ch !== "\r") campo += ch;
  }
  if (campo !== "" || riga.length) {
    riga.push(campo);
    out.push(riga);
  }
  return out.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ""));
}

/** AAAA-MM-GG oppure GG/MM/AAAA (anche con - o .). Restituisce la data ISO o null se non valida. */
export function leggiData(v: string): string | null {
  let y: number, m: number, d: number;
  let r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v.trim());
  if (r) [y, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else {
    r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v.trim());
    if (!r) return null;
    [d, m, y] = [Number(r[1]), Number(r[2]), Number(r[3])];
  }
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Numero scritto all'italiana o all'inglese. Con un solo tipo di separatore è il decimale,
 * tranne gli importi in euro con un punto seguito da tre cifre ("1.250" = 1250 €).
 */
export function leggiNumero(v: string, euro = false): number | null {
  let x = v.replace(/€|eur(o)?|\s/gi, "");
  if (x === "") return null;
  const ultimoPunto = x.lastIndexOf(".");
  const ultimaVirgola = x.lastIndexOf(",");
  if (ultimoPunto >= 0 && ultimaVirgola >= 0) {
    x = ultimaVirgola > ultimoPunto ? x.replace(/\./g, "").replace(",", ".") : x.replace(/,/g, "");
  } else if (ultimaVirgola >= 0) {
    x = (x.match(/,/g)!.length > 1 ? x.replace(/,/g, "") : x.replace(",", "."));
  } else if (ultimoPunto >= 0) {
    if (x.match(/\./g)!.length > 1 || (euro && /^-?\d{1,3}\.\d{3}$/.test(x))) x = x.replace(/\./g, "");
  }
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
}

/** "50", "50%", "50,5", "1/2" → percentuale. */
export function leggiPercentuale(v: string): number | null {
  const fr = /^(\d+)\s*\/\s*(\d+)$/.exec(v.trim());
  if (fr) return Number(fr[2]) ? (Number(fr[1]) / Number(fr[2])) * 100 : null;
  return leggiNumero(v.replace("%", ""));
}

const SI = ["si", "s", "yes", "y", "true", "vero", "1", "x"];
const NO = ["no", "n", "false", "falso", "0"];

/** Una riga del CSV: legge i campi per nome di colonna e raccoglie gli errori, senza fermarsi al primo. */
export class Riga {
  errori: string[] = [];
  avvisi: string[] = [];
  constructor(
    public n: number,
    private valori: Record<string, string>,
  ) {}

  s(k: string): string | null {
    const v = this.valori[k];
    return v ? v : null;
  }
  req(k: string): string | null {
    const v = this.s(k);
    if (!v) this.errori.push(`manca «${k}»`);
    return v;
  }
  data(k: string, obbligatoria = false): string | null {
    const v = obbligatoria ? this.req(k) : this.s(k);
    if (!v) return null;
    const d = leggiData(v);
    if (!d) this.errori.push(`«${k}»: data non valida «${v}» (usa AAAA-MM-GG)`);
    return d;
  }
  num(k: string, o: { obbligatorio?: boolean; euro?: boolean } = {}): number | null {
    const v = o.obbligatorio ? this.req(k) : this.s(k);
    if (!v) return null;
    const n = leggiNumero(v, o.euro);
    if (n === null) this.errori.push(`«${k}»: numero non valido «${v}»`);
    return n;
  }
  perc(k: string): number | null {
    const v = this.s(k);
    if (!v) return null;
    const n = leggiPercentuale(v);
    if (n === null || n <= 0 || n > 100) this.errori.push(`«${k}»: percentuale non valida «${v}»`);
    return n;
  }
  bool(k: string): boolean {
    const v = norm(this.s(k));
    if (!v || NO.includes(v)) return false;
    if (SI.includes(v)) return true;
    this.errori.push(`«${k}»: usa sì o no (trovato «${this.s(k)}»)`);
    return false;
  }
  /** Valore da un elenco chiuso; `voci` = valore → sinonimi accettati. */
  scelta<T extends string>(k: string, voci: Record<T, string[]>, predefinito: T | null = null): T | null {
    const v = this.s(k);
    if (!v) return predefinito;
    const n = norm(v).replace(/[_-]/g, " ");
    for (const [valore, sinonimi] of Object.entries(voci) as [T, string[]][]) {
      if ([valore, ...sinonimi].some((x) => norm(x).replace(/[_-]/g, " ") === n)) return valore;
    }
    this.errori.push(`«${k}»: valore «${v}» non ammesso (usa: ${Object.keys(voci).join(", ")})`);
    return predefinito;
  }
}
