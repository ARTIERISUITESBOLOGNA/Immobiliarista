/** Ordinamento degli elenchi scelto dall'utente: usato sia dal server sia dal browser. */

export const MODI = ["predefinito", "alfabetico", "inserimento", "manuale"] as const;
export type Modo = (typeof MODI)[number];

export const ETICHETTE_MODO: Record<Modo, string> = {
  predefinito: "Predefinito",
  alfabetico: "Alfabetico",
  inserimento: "Ordine di inserimento",
  manuale: "Manuale (trascina)",
};

export type ImpOrdine = { lista: string; modo: Modo; ordine: string[] };

/** Impostazione salvata per un elenco (es. "costi:<immobileId>"), o quella predefinita. */
export function impostazioneOrdine(p: { ordinamenti: { lista: string; modo: string; ordine: unknown }[] }, lista: string): ImpOrdine {
  const r = p.ordinamenti.find((x) => x.lista === lista);
  const modo = (MODI as readonly string[]).includes(r?.modo ?? "") ? (r!.modo as Modo) : "predefinito";
  return { lista, modo, ordine: Array.isArray(r?.ordine) ? (r!.ordine as string[]) : [] };
}

const confronto = new Intl.Collator("it", { numeric: true, sensitivity: "base" });

/** Ordina gli elementi; "predefinito" mantiene l'ordine ricevuto (di solito per data). */
export function ordina<T extends { id: string; alfa: string; seq: number }>(voci: T[], modo: Modo, ordine: string[]): T[] {
  if (modo === "alfabetico") return [...voci].sort((a, b) => confronto.compare(a.alfa, b.alfa) || a.seq - b.seq);
  if (modo === "inserimento") return [...voci].sort((a, b) => a.seq - b.seq);
  if (modo === "manuale") {
    const pos = new Map(ordine.map((id, i) => [id, i]));
    // Gli elementi aggiunti dopo l'ultimo trascinamento vanno in fondo, in ordine di inserimento.
    return [...voci].sort((a, b) => (pos.get(a.id) ?? Infinity) - (pos.get(b.id) ?? Infinity) || a.seq - b.seq);
  }
  return voci;
}
