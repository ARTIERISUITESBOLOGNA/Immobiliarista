import { numIt } from "@/lib/formato";
import { Ritorno } from "@/components/campi";
import { Invia } from "@/components/Invia";
import { modificaImmobile } from "@/app/(app)/azioni/immobili";

type Imm = { id: string; nome: string; indirizzo: string; comune: string; dataAcquisto: string | null; provincia: string | null; cap: string | null; tipologia: string | null; superficieMq: number | null; zonaOmi: string | null; note: string | null };

/** Anagrafica dell'immobile: usata nella scheda e nell'elenco degli immobili. */
export function ModuloImmobile({ imm, ritorno }: { imm: Imm; ritorno: string }) {
  return (
    <form action={modificaImmobile} className="form">
      <Ritorno a={ritorno} />
      <input type="hidden" name="id" value={imm.id} />
      <label className="full">Nome<input name="nome" required defaultValue={imm.nome} /></label>
      <label>Indirizzo<input name="indirizzo" required defaultValue={imm.indirizzo} /></label>
      <label>Comune<input name="comune" required defaultValue={imm.comune} /></label>
      <label>Data di acquisto<input name="dataAcquisto" type="date" defaultValue={imm.dataAcquisto ?? ""} /></label>
      <label>Provincia<input name="provincia" defaultValue={imm.provincia ?? ""} /></label>
      <label>CAP<input name="cap" defaultValue={imm.cap ?? ""} /></label>
      <label>Tipologia<input name="tipologia" defaultValue={imm.tipologia ?? ""} /></label>
      <label>Superficie (m²)<input inputMode="decimal" autoComplete="off" name="superficieMq" defaultValue={numIt(imm.superficieMq ?? "")} /></label>
      <label>Zona OMI<input name="zonaOmi" defaultValue={imm.zonaOmi ?? ""} placeholder="es. C12" /></label>
      <label className="full">Note<textarea name="note" defaultValue={imm.note ?? ""} /></label>
      <p className="note full">Cambiando la data di acquisto si spostano anche le situazioni iniziali (catasto, titolari, stato, prezzo). Cambiando l&apos;indirizzo la posizione sulla mappa viene ricalcolata.</p>
      <div className="act"><Invia>Salva</Invia></div>
    </form>
  );
}
