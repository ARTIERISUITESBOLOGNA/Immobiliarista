import Link from "next/link";
import type { Portafoglio } from "@/lib/portafoglio";
import { data } from "@/lib/formato";
import { Aggiungi, Opzioni, Tag, Vuoto } from "./ui";
import { Elenco } from "./Elenco";
import { impostazioneOrdine } from "@/lib/ordinamento";
import { immobileDiUnita } from "@/lib/calcoli";
import { Invia } from "./Invia";
import { caricaDocumento, modificaDocumento } from "@/app/(app)/azioni/documenti";

type Doc = Portafoglio["documenti"][number];
const STATO: Record<string, [string, "m" | "o" | "w" | ""]> = {
  nessuna: ["", ""], in_corso: ["In lettura", "w"], da_confermare: ["Da confermare", "w"], confermata: ["Confermato", "o"], scartata: ["Scartato", ""], errore: ["Errore di lettura", "m"],
};

/** Elenco ordinabile dei documenti; ogni riga si modifica (nome, tipo, scadenza, collegamenti). */
export function ElencoDocumenti({ p, docs, oggi, lista, ritorno }: { p: Portafoglio; docs: Doc[]; oggi: string; lista: string; ritorno: string }) {
  return (
    <Elenco
      imp={impostazioneOrdine(p, lista)}
      classe="stack"
      colonne={[{ titolo: "Documento" }, { titolo: "Tipo" }, { titolo: "Scadenza" }, { titolo: "Caricato" }, { titolo: "Lettura" }]}
      vuoto={<Vuoto>Nessun documento.</Vuoto>}
      voci={[...docs].sort((a, b) => +b.creatoIl - +a.creatoIl).map((d) => ({
        id: d.id, alfa: d.nomeFile, seq: d.seq,
        celle: [
          <Link key="d" href={`/documenti/${d.id}`}>{d.nomeFile}</Link>,
          d.tipo ?? "–",
          d.scadenza ? <span className={d.scadenza < oggi ? "pill-m" : ""}>{data(d.scadenza)}</span> : "–",
          data(d.creatoIl.toISOString().slice(0, 10)),
          STATO[d.statoEstrazione][0] && <Tag tono={STATO[d.statoEstrazione][1]}>{STATO[d.statoEstrazione][0]}</Tag>,
        ],
        modulo: (
          <form action={modificaDocumento} className="form">
            <input type="hidden" name="ritorno" value={ritorno} /><input type="hidden" name="id" value={d.id} />
            <label className="full">Nome<input name="nomeFile" required defaultValue={d.nomeFile} /></label>
            <CampiDocumento p={p} d={d} />
            <div className="act"><Invia>Salva</Invia></div>
          </form>
        ),
      }))}
    />
  );
}

/** Tipo, scadenza e collegamenti di un documento (scheda del documento ed elenchi). */
export function CampiDocumento({ p, d }: { p: Portafoglio; d: Doc }) {
  return (
    <>
      <label>Tipo<select name="tipo" defaultValue={d.tipo ?? ""}><option value="">—</option>{[...new Set([...(d.tipo ? [d.tipo] : []), ...TIPI_DOCUMENTO])].map((t) => <option key={t}>{t}</option>)}</select></label>
      <label>Scadenza<input type="date" name="scadenza" defaultValue={d.scadenza ?? ""} /></label>
      <label>Immobile<select name="immobileId" defaultValue={d.immobileId ?? ""}><Opzioni vuota="—" voci={p.immobili.map((i) => [i.id, i.nome])} /></select></label>
      <label>Contratto<select name="contrattoId" defaultValue={d.contrattoId ?? ""}><Opzioni vuota="—" voci={p.contratti.map((c) => [c.id, `${immobileDiUnita(p, c.unitaId)?.nome} · ${c.tipo} dal ${data(c.dataInizio)}`])} /></select></label>
      <label>Inquilino<select name="inquilinoId" defaultValue={d.inquilinoId ?? ""}><Opzioni vuota="—" voci={p.inquilini.map((i) => [i.id, i.nome])} /></select></label>
      <label>Condominio<select name="condominioId" defaultValue={d.condominioId ?? ""}><Opzioni vuota="—" voci={p.condomini.map((c) => [c.id, c.nome])} /></select></label>
    </>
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
