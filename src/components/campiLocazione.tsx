import { numIt } from "@/lib/formato";
import { Opzioni } from "./ui";

/** Campi condivisi tra i moduli "aggiungi" e "modifica" di garanzie, prenotazioni e note. */

type G = { tipo: string; inquilinoId: string | null; importo: number | null; versataIl: string | null; scadenza: string | null; restituitaIl: string | null; descrizione: string | null };

export function CampiGaranzia({ v, persone }: { v?: G; persone: [string, string][] }) {
  return (
    <>
      <label>Tipo<select name="tipo" defaultValue={v?.tipo}><Opzioni voci={[["deposito", "Deposito cauzionale"], ["fideiussione_bancaria", "Fideiussione bancaria"], ["fideiussione_assicurativa", "Fideiussione assicurativa"], ["garante", "Garante"]]} /></select></label>
      <label>Prestata da<select name="inquilinoId" defaultValue={v?.inquilinoId ?? ""}><Opzioni vuota="—" voci={persone} /></select></label>
      <label>Importo (€)<input inputMode="decimal" autoComplete="off" name="importo" defaultValue={numIt(v?.importo)} /></label>
      <label>Versata il<input type="date" name="versataIl" defaultValue={v?.versataIl ?? ""} /></label>
      <label>Scadenza<input type="date" name="scadenza" defaultValue={v?.scadenza ?? ""} /></label>
      {v && <label>Restituita / chiusa il<input type="date" name="restituitaIl" defaultValue={v.restituitaIl ?? ""} /></label>}
      <label className="full">Descrizione<input name="descrizione" defaultValue={v?.descrizione ?? ""} /></label>
    </>
  );
}

type P = { arrivo: string; partenza: string; canale: string; ospite: string | null; lordo: number; commissione: number | null; tassaSoggiorno: number | null };

export function CampiPrenotazione({ v }: { v?: P }) {
  return (
    <>
      <label>Arrivo<input type="date" name="arrivo" required defaultValue={v?.arrivo ?? ""} /></label>
      <label>Partenza<input type="date" name="partenza" required defaultValue={v?.partenza ?? ""} /></label>
      <label>Canale<input name="canale" required list="canali" defaultValue={v?.canale ?? ""} /></label>
      <datalist id="canali"><option value="Airbnb" /><option value="Booking" /><option value="Diretto" /><option value="Vrbo" /></datalist>
      <label>Ospite<input name="ospite" defaultValue={v?.ospite ?? ""} /></label>
      <label>Lordo (€)<input inputMode="decimal" autoComplete="off" name="lordo" required defaultValue={numIt(v?.lordo)} /></label>
      <label>Commissione (€)<input inputMode="decimal" autoComplete="off" name="commissione" defaultValue={numIt(v?.commissione)} /></label>
      <label>Tassa di soggiorno (€)<input inputMode="decimal" autoComplete="off" name="tassaSoggiorno" defaultValue={numIt(v?.tassaSoggiorno)} /></label>
    </>
  );
}

type N = { data: string; canale: string; testo: string; richiestaIntervento: boolean };

export function CampiNota({ v, oggi }: { v?: N; oggi: string }) {
  return (
    <>
      <label>Data<input type="date" name="data" defaultValue={v?.data ?? oggi} required /></label>
      <label>Canale<input name="canale" list="canali-nota" defaultValue={v?.canale ?? "Telefono"} /></label>
      <datalist id="canali-nota">{["Telefono", "Email", "PEC", "WhatsApp", "Di persona", "Raccomandata", "Nota"].map((c) => <option key={c} value={c} />)}</datalist>
      <label className="full">Testo<textarea name="testo" required defaultValue={v?.testo ?? ""} /></label>
      <label className="chk"><input type="checkbox" name="richiestaIntervento" defaultChecked={v?.richiestaIntervento} />Richiesta di intervento</label>
    </>
  );
}
