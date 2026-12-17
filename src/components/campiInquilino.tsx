import { Opzioni } from "./ui";

type I = Partial<{
  tipo: string; nome: string; codiceFiscale: string | null; partitaIva: string | null; nascita: string | null; residenza: string | null;
  email: string | null; telefono: string | null; iban: string | null; legaleRappresentante: string | null; pec: string | null;
}>;

export function CampiInquilino({ v }: { v?: I }) {
  return (
    <>
      <label>Tipo<select name="tipo" defaultValue={v?.tipo ?? "persona"}><Opzioni voci={[["persona", "Persona fisica"], ["societa", "Società"]]} /></select></label>
      <label className="full">Nome e cognome o ragione sociale*<input name="nome" required defaultValue={v?.nome ?? ""} /></label>
      <label>Codice fiscale<input name="codiceFiscale" defaultValue={v?.codiceFiscale ?? ""} /></label>
      <label>Partita IVA<input name="partitaIva" defaultValue={v?.partitaIva ?? ""} /></label>
      <label>Luogo e data di nascita<input name="nascita" defaultValue={v?.nascita ?? ""} /></label>
      <label>Legale rappresentante<input name="legaleRappresentante" defaultValue={v?.legaleRappresentante ?? ""} /></label>
      <label className="full">Residenza o sede<input name="residenza" defaultValue={v?.residenza ?? ""} /></label>
      <label>Email<input type="email" name="email" defaultValue={v?.email ?? ""} /></label>
      <label>PEC<input type="email" name="pec" defaultValue={v?.pec ?? ""} /></label>
      <label>Telefono<input name="telefono" defaultValue={v?.telefono ?? ""} /></label>
      <label>IBAN<input name="iban" defaultValue={v?.iban ?? ""} /></label>
    </>
  );
}
