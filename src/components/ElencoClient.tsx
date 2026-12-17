"use client";
import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { ETICHETTE_MODO, MODI, ordina, type ImpOrdine, type Modo } from "@/lib/ordinamento";
import { salvaOrdinamento } from "@/app/(app)/azioni/generali";

export type VoceElenco = {
  id: string;
  /** Testo usato per l'ordine alfabetico. */
  alfa: string;
  /** Ordine di inserimento. */
  seq: number;
  /** Una cella per colonna (tabella) oppure il contenuto del blocco. */
  celle: ReactNode[];
  /** Modulo di modifica: la riga si trasforma in questo modulo. */
  modulo?: ReactNode;
  /** Altre azioni (es. Elimina), mostrate dopo "Modifica". */
  azioni?: ReactNode;
  stile?: React.CSSProperties;
};

const CHIAVE_MODIFICA = "elenco-in-modifica";

export type Colonna = { titolo: ReactNode; n?: boolean };

/**
 * Elenco ordinabile (predefinito, alfabetico, inserimento, trascinato a mano) con modifica in riga.
 * L'ordine scelto è salvato nel database per tutto il portafoglio.
 */
export function ElencoClient({
  imp, voci, colonne, piede, vuoto, classe, blocchi, senzaOrdine,
}: {
  imp: ImpOrdine;
  voci: VoceElenco[];
  /** Intestazioni della tabella; assente = elenco a blocchi. */
  colonne?: Colonna[];
  /** Riga finale (es. totale): una cella per colonna. */
  piede?: ReactNode[];
  vuoto?: ReactNode;
  classe?: string;
  blocchi?: boolean;
  senzaOrdine?: boolean;
}) {
  const [modo, setModo] = useState<Modo>(imp.modo);
  const [ordine, setOrdine] = useState<string[]>(imp.ordine);
  const [modifica, setModifica] = useState<string | null>(null);
  const [presa, setPresa] = useState<string | null>(null);
  const [trascinato, setTrascinato] = useState<string | null>(null);
  const [errore, setErrore] = useState("");
  const sp = useSearchParams();

  // Dopo un salvataggio: con un errore il modulo della stessa voce resta (o torna) aperto, altrimenti si chiude.
  useEffect(() => {
    const salvato = sessionStorage.getItem(CHIAVE_MODIFICA);
    if (!salvato) return;
    const [lista, id] = salvato.split("|");
    if (lista !== imp.lista) return;
    sessionStorage.removeItem(CHIAVE_MODIFICA);
    setModifica(sp.get("errore") && voci.some((v) => v.id === id) ? id : null);
  }, [sp, voci, imp.lista]);

  const ordinate = ordina(voci, modo, ordine);

  const salva = async (m: Modo, ids: string[]) => {
    setModo(m);
    setOrdine(ids);
    const r = await salvaOrdinamento(imp.lista, m, ids);
    setErrore(r.ok ? "" : `Ordine non salvato: ${r.errore}`);
  };

  const sposta = (id: string, verso: number) => {
    const ids = ordinate.map((v) => v.id);
    const i = ids.indexOf(id);
    const j = i + verso;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    void salva("manuale", ids);
  };

  const sopra = (bersaglio: string, e: React.DragEvent<HTMLElement>) => {
    if (!trascinato || trascinato === bersaglio) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    const dopo = e.clientY > r.top + r.height / 2;
    const ids = ordinate.map((v) => v.id).filter((x) => x !== trascinato);
    const k = ids.indexOf(bersaglio) + (dopo ? 1 : 0);
    ids.splice(k, 0, trascinato);
    if (ids.join() !== ordinate.map((v) => v.id).join()) {
      setModo("manuale");
      setOrdine(ids);
    }
  };

  const fine = () => {
    if (trascinato) void salva("manuale", ordinate.map((v) => v.id));
    setTrascinato(null);
    setPresa(null);
  };

  const maniglia = (id: string, i: number) => (
    <span className="maniglia">
      <span
        className="presa"
        title="Trascina per spostare"
        aria-hidden
        onPointerDown={() => setPresa(id)}
        onPointerUp={() => setPresa(null)}
      >⠿</span>
      {modo === "manuale" && (
        <span className="frecce">
          <button type="button" aria-label="Sposta su" disabled={i === 0} onClick={() => sposta(id, -1)}>▲</button>
          <button type="button" aria-label="Sposta giù" disabled={i === ordinate.length - 1} onClick={() => sposta(id, 1)}>▼</button>
        </span>
      )}
    </span>
  );

  const azioni = (v: VoceElenco) => (
    <span className="azioni-riga">
      {v.modulo && <button type="button" className="link" onClick={() => setModifica(v.id)}>Modifica</button>}
      {v.azioni}
    </span>
  );

  const trascina = (v: VoceElenco) => ({
    draggable: presa === v.id,
    onDragStart: (e: React.DragEvent) => {
      setTrascinato(v.id);
      e.dataTransfer.effectAllowed = "move";
    },
    onDragOver: (e: React.DragEvent<HTMLElement>) => sopra(v.id, e),
    onDrop: (e: React.DragEvent) => e.preventDefault(),
    onDragEnd: fine,
  });

  const modulo = (v: VoceElenco) => (
    <div className="modifica-riga" onSubmitCapture={() => sessionStorage.setItem(CHIAVE_MODIFICA, `${imp.lista}|${v.id}`)}>
      {v.modulo}
      <button type="button" className="link" onClick={() => setModifica(null)}>Annulla</button>
    </div>
  );

  const barra = !senzaOrdine && voci.length > 1 && (
    <div className="ordina">
      <label>
        Ordina
        <select value={modo} onChange={(e) => void salva(e.target.value as Modo, ordinate.map((v) => v.id))}>
          {MODI.map((m) => <option key={m} value={m}>{ETICHETTE_MODO[m]}</option>)}
        </select>
      </label>
      {modo !== "manuale" && <span className="sub">oppure trascina con ⠿</span>}
      {errore && <span className="pill-m">{errore}</span>}
    </div>
  );

  if (!voci.length) return <>{vuoto}</>;

  if (blocchi || !colonne) {
    return (
      <div className={classe}>
        {barra}
        {ordinate.map((v, i) => (
          <div key={v.id} className={`blocco${trascinato === v.id ? " trascinato" : ""}`} style={v.stile} {...trascina(v)}>
            {modifica === v.id ? modulo(v) : (
              <div className="blocco-riga">
                {!senzaOrdine && maniglia(v.id, i)}
                <div className="blocco-corpo">{v.celle}</div>
                {azioni(v)}
              </div>
            )}
          </div>
        ))}
      </div>
    );
  }

  const nCol = colonne.length + 1 + (senzaOrdine ? 0 : 1);
  return (
    <>
      {barra}
      <div className="scroll">
        <table className={classe}>
          <thead>
            <tr>
              {!senzaOrdine && <th className="col-maniglia" aria-label="Ordine" />}
              {colonne.map((c, i) => <th key={i} className={c.n ? "n" : undefined}>{c.titolo}</th>)}
              <th />
            </tr>
          </thead>
          <tbody>
            {ordinate.map((v, i) =>
              modifica === v.id ? (
                <tr key={v.id} className="in-modifica"><td colSpan={nCol}>{modulo(v)}</td></tr>
              ) : (
                <tr key={v.id} className={trascinato === v.id ? "trascinato" : undefined} style={v.stile} {...trascina(v)}>
                  {!senzaOrdine && <td className="col-maniglia">{maniglia(v.id, i)}</td>}
                  {v.celle.map((c, k) => <td key={k} className={colonne[k]?.n ? "n" : undefined}>{c}</td>)}
                  <td className="right">{azioni(v)}</td>
                </tr>
              ),
            )}
          </tbody>
          {piede && (
            <tfoot>
              <tr className="totale">
                {!senzaOrdine && <td />}
                {piede.map((c, k) => <td key={k} className={colonne[k]?.n ? "n" : undefined}>{c}</td>)}
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </>
  );
}
