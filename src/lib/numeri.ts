/** Numeri scritti all'italiana nelle caselle dei moduli. */

/** "1.234,56" → 1234.56; "1.234" → 1234; "12,5" → 12.5. Il punto è sempre separatore delle migliaia. */
export function leggiNumeroIt(testo: string, nome = "numero"): number | null {
  const v = testo.replace(/[€\s%]|eur(o)?/gi, "");
  if (v === "") return null;
  const n = Number(v.replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(n) || (v.match(/,/g)?.length ?? 0) > 1) throw new Error(`Valore non valido per ${nome}: «${testo.trim()}» (usa la virgola per i decimali, es. 1.234,56)`);
  return n;
}
