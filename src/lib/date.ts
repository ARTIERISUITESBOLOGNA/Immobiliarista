/** Date come stringhe ISO "YYYY-MM-DD", sempre in ora locale (mai toISOString). */

export function iso(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function daIso(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function oggi(): string {
  return process.env.OGGI ?? iso(new Date());
}

export function aggiungiGiorni(s: string, n: number): string {
  const d = daIso(s);
  d.setDate(d.getDate() + n);
  return iso(d);
}

export function aggiungiMesi(s: string, n: number): string {
  const d = daIso(s);
  const giorno = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(giorno, ultimo));
  return iso(d);
}

export function giorniTra(da: string, a: string): number {
  return Math.round((daIso(a).getTime() - daIso(da).getTime()) / 864e5);
}

/** "2027-03" → primo giorno, ultimo giorno. */
export function limitiMese(mese: string): [string, string] {
  const [y, m] = mese.split("-").map(Number);
  return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
}

export function meseDi(s: string): string {
  return s.slice(0, 7);
}

/** Elenco dei mesi "YYYY-MM" da `da` ad `a` inclusi. */
export function mesi(da: string, a: string): string[] {
  const out: string[] = [];
  let [y, m] = da.split("-").map(Number);
  const [y2, m2] = a.split("-").map(Number);
  while (y < y2 || (y === y2 && m <= m2)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

export function giornoNelMese(mese: string, giorno: number): string {
  const [y, m] = mese.split("-").map(Number);
  const ultimo = new Date(y, m, 0).getDate();
  return `${mese}-${String(Math.min(giorno, ultimo)).padStart(2, "0")}`;
}

/** Una versione è valida alla data se dal <= data e (al vuoto o al >= data). */
export function validaAl<T extends { dal: string; al: string | null }>(v: T, data: string): boolean {
  return v.dal <= data && (v.al === null || v.al >= data);
}

export function versioneAl<T extends { dal: string; al: string | null }>(versioni: T[], data: string): T | undefined {
  return versioni
    .filter((v) => validaAl(v, data))
    .sort((a, b) => b.dal.localeCompare(a.dal))[0];
}
