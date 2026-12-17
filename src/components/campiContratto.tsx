import { Opzioni } from "./ui";
import { numIt } from "@/lib/formato";

type C = Partial<{
  profilo: string; tipo: string; dataInizio: string; dataFine: string; regime: string; aliquotaCedolare: number | null;
  estremiRegistrazione: string | null; dataRegistrazione: string | null; istat: boolean; istatPercentuale: number | null;
  giornoPagamento: number; cin: string | null; note: string | null; rinnovoMesi: number | null; preavvisoMesi: number | null;
}>;

export function CampiContratto({ v }: { v?: C }) {
  return (
    <>
      <label>Profilo<select name="profilo" defaultValue={v?.profilo ?? "lungo"}><Opzioni voci={[["lungo", "Abitativo lungo termine"], ["commerciale", "Commerciale / ufficio"], ["breve", "Locazione turistica breve"]]} /></select></label>
      <label>Tipo*<input name="tipo" required list="tipi-contratto" defaultValue={v?.tipo ?? ""} placeholder="4+4 libero" /></label>
      <datalist id="tipi-contratto">
        {["4+4 libero", "3+2 concordato", "Transitorio", "Transitorio studenti", "6+6 commerciale", "6+6 ufficio", "9+9 alberghiero", "Locazione turistica", "Comodato"].map((t) => <option key={t} value={t} />)}
      </datalist>
      <label>Inizio*<input type="date" name="dataInizio" required defaultValue={v?.dataInizio ?? ""} /></label>
      <label>Fine (vuota per turistico)<input type="date" name="dataFine" defaultValue={v?.dataFine && v.dataFine !== "2099-12-31" ? v.dataFine : ""} /></label>
      <label>Regime<select name="regime" defaultValue={v?.regime ?? "cedolare"}><Opzioni voci={[["cedolare", "Cedolare secca"], ["ordinario", "Regime ordinario"], ["iva", "Con IVA"]]} /></select></label>
      <label>Aliquota cedolare (%)<input inputMode="decimal" autoComplete="off" name="aliquotaCedolare" defaultValue={numIt(v?.aliquotaCedolare ?? 21)} /></label>
      <label>Giorno di pagamento<input inputMode="decimal" autoComplete="off" name="giornoPagamento" defaultValue={numIt(v?.giornoPagamento ?? 5)} /></label>
      <label className="chk"><input type="checkbox" name="istat" defaultChecked={v?.istat} />Aggiornamento ISTAT</label>
      <label>Percentuale ISTAT<input inputMode="decimal" autoComplete="off" name="istatPercentuale" defaultValue={numIt(v?.istatPercentuale ?? 75)} /></label>
      <label>Estremi di registrazione<input name="estremiRegistrazione" defaultValue={v?.estremiRegistrazione ?? ""} /></label>
      <label>Data di registrazione<input type="date" name="dataRegistrazione" defaultValue={v?.dataRegistrazione ?? ""} /></label>
      <label>CIN (turistico)<input name="cin" defaultValue={v?.cin ?? ""} /></label>
      <label>Rinnovo tacito (mesi)<input inputMode="numeric" autoComplete="off" name="rinnovoMesi" defaultValue={v?.rinnovoMesi ?? ""} placeholder="dal tipo" /></label>
      <label>Preavviso disdetta (mesi)<input inputMode="numeric" autoComplete="off" name="preavvisoMesi" defaultValue={v?.preavvisoMesi ?? ""} placeholder="dal tipo" /></label>
      <p className="note full">Rinnovo e preavviso si ricavano dal tipo (4+4, 3+2, 6+6, 9+9, transitorio…). Compilali solo per correggerli: rinnovo 0 = il contratto non si rinnova tacitamente.</p>
      <label className="full">Note<textarea name="note" defaultValue={v?.note ?? ""} /></label>
    </>
  );
}
