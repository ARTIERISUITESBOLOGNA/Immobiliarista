import Link from "next/link";
import type { Portafoglio } from "@/lib/portafoglio";
import { data } from "@/lib/formato";
import { Aggiungi, Tag, Vuoto } from "./ui";
import { Invia } from "./Invia";
import { caricaDocumento } from "@/app/(app)/azioni/documenti";

type Doc = Portafoglio["documenti"][number];
const STATO: Record<string, [string, "m" | "o" | "w" | ""]> = {
  nessuna: ["", ""], in_corso: ["In lettura", "w"], da_confermare: ["Da confermare", "w"], confermata: ["Confermato", "o"], scartata: ["Scartato", ""], errore: ["Errore di lettura", "m"],
};

export function ElencoDocumenti({ docs, oggi }: { docs: Doc[]; oggi: string }) {
  if (!docs.length) return <Vuoto>Nessun documento.</Vuoto>;
  return (
    <div className="scroll">
      <table className="stack">
        <thead><tr><th>Documento</th><th>Tipo</th><th>Scadenza</th><th>Caricato</th><th>Lettura</th></tr></thead>
        <tbody>
          {[...docs].sort((a, b) => +b.creatoIl - +a.creatoIl).map((d) => (
            <tr key={d.id}>
              <td><Link href={`/documenti/${d.id}`}>{d.nomeFile}</Link></td>
              <td>{d.tipo ?? "–"}</td>
              <td>{d.scadenza ? <span className={d.scadenza < oggi ? "pill-m" : ""}>{data(d.scadenza)}</span> : "–"}</td>
              <td>{data(d.creatoIl.toISOString().slice(0, 10))}</td>
              <td>{STATO[d.statoEstrazione][0] && <Tag tono={STATO[d.statoEstrazione][1]}>{STATO[d.statoEstrazione][0]}</Tag>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const TIPI_DOCUMENTO = [
  "Contratto di locazione", "Ricevuta di registrazione", "Visura catastale", "Planimetria", "Atto di acquisto", "Riparto condominiale",
  "Comunicazione condominio", "Verbale di assemblea", "Documento d'identità", "Codice fiscale", "Busta paga / reddito", "Visura camerale",
  "Fideiussione", "APE", "Certificazione impianti", "Fattura", "Perizia", "F24", "Altro",
];

/** Modulo di caricamento con collegamenti nascosti (immobile, contratto, inquilino, condominio). */
export function CaricaDocumento({ ritorno, collega, label }: { ritorno: string; collega: Partial<Record<"immobileId" | "contrattoId" | "inquilinoId" | "condominioId", string>>; label?: string }) {
  return (
    <Aggiungi label={label ?? "Carica documenti"}>
      <form action={caricaDocumento} className="form">
        <input type="hidden" name="ritorno" value={ritorno} />
        {Object.entries(collega).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
        <label className="full">File (PDF, immagini, testo; anche più di uno)<input type="file" name="file" multiple required accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.eml" /></label>
        <label>Tipo<select name="tipo"><option value="">—</option>{TIPI_DOCUMENTO.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label>Scadenza del documento<input type="date" name="scadenza" /></label>
        <label className="chk"><input type="checkbox" name="estrai" defaultChecked />Leggi i dati automaticamente</label>
        <div className="act"><Invia>Carica</Invia></div>
      </form>
    </Aggiungi>
  );
}
