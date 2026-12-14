import type { Portafoglio } from "@/lib/portafoglio";
import { euroC, et } from "@/lib/formato";
import { Vuoto } from "./ui";

/**
 * Spese condominiali per voce di un'unità, estratte dai riparti (solo righe abbinate e confermate).
 * Colonne: un esercizio per colonna (preventivo / consuntivo), ultimo a destra.
 */
export function SpesePerVoce({ p, unitaId, condominioId }: { p: Portafoglio; unitaId: string; condominioId: string }) {
  const esercizi = p.esercizi.filter((e) => e.condominioId === condominioId);
  const righe = p.righe.filter((r) => r.unitaId === unitaId && r.abbinamentoConfermato && esercizi.some((e) => e.id === r.esercizioId));
  if (!righe.length) return <Vuoto>Nessun riparto abbinato a questa unità. Carica un preventivo o consuntivo dal condominio o dai documenti.</Vuoto>;
  const colonne = esercizi
    .filter((e) => righe.some((r) => r.esercizioId === e.id))
    .sort((a, b) => a.anno - b.anno || (a.tipo === "consuntivo" ? 1 : -1))
    .slice(-4);
  const vociPer = new Map(colonne.map((e) => [e.id, p.voci.filter((v) => righe.some((r) => r.id === v.rigaId && r.esercizioId === e.id))]));
  const nomi = [...new Set(colonne.flatMap((e) => vociPer.get(e.id)!.map((v) => v.voce)))];
  const importo = (eId: string, voce: string) => vociPer.get(eId)!.filter((v) => v.voce === voce).reduce((s, v) => s + v.importo, 0);
  const tot = (eId: string) => vociPer.get(eId)!.reduce((s, v) => s + v.importo, 0);
  const ultimo = colonne.at(-1)!;
  const confronto = colonne.length > 1 ? colonne.at(-2)! : null;
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>Voce di spesa</th>
            {colonne.map((e) => <th key={e.id} className="n">{et(e.tipo)} {e.anno}</th>)}
            {confronto && <th className="n">Differenza</th>}
          </tr>
        </thead>
        <tbody>
          {nomi.map((n) => {
            const diff = confronto ? importo(ultimo.id, n) - importo(confronto.id, n) : 0;
            const tab = vociPer.get(ultimo.id)!.find((v) => v.voce === n)?.tabella ?? colonne.map((e) => vociPer.get(e.id)!.find((v) => v.voce === n)?.tabella).find(Boolean);
            return (
              <tr key={n}>
                <td>{n}{tab && <div className="sub">{tab}</div>}</td>
                {colonne.map((e) => <td key={e.id} className="n">{euroC(importo(e.id, n))}</td>)}
                {confronto && <td className={`n ${diff > 0 ? "pill-m" : diff < 0 ? "pill-ok" : ""}`}>{diff > 0 ? "+" : ""}{euroC(diff)}</td>}
              </tr>
            );
          })}
          <tr style={{ fontWeight: 700 }}>
            <td>Totale</td>
            {colonne.map((e) => <td key={e.id} className="n">{euroC(tot(e.id))}</td>)}
            {confronto && <td className="n">{tot(ultimo.id) - tot(confronto.id) > 0 ? "+" : ""}{euroC(tot(ultimo.id) - tot(confronto.id))}</td>}
          </tr>
        </tbody>
      </table>
      <p className="note">Importi a carico dell&apos;unità secondo il riparto dell&apos;amministratore. Nessuna ripartizione automatica tra proprietario e inquilino.</p>
    </div>
  );
}
