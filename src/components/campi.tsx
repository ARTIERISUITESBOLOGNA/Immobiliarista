import { DIRITTI, STATI_IMMOBILE } from "@/db/schema";
import { et, numIt } from "@/lib/formato";
import { Opzioni } from "./ui";

type Catasto = Partial<{
  comuneCatastale: string | null; sezione: string | null; foglio: string | null; particella: string | null; subalterno: string | null;
  categoria: string; classe: string | null; consistenza: string | null; rendita: number; superficieCatastale: number | null;
}>;

/** Campi catastali comuni ai moduli di immobile, unità e variazione. */
export function CampiCatasto({ v }: { v?: Catasto }) {
  return (
    <>
      <label>Comune catastale<input name="comuneCatastale" defaultValue={v?.comuneCatastale ?? ""} /></label>
      <label>Sezione<input name="sezione" defaultValue={v?.sezione ?? ""} /></label>
      <label>Foglio<input name="foglio" defaultValue={v?.foglio ?? ""} /></label>
      <label>Particella<input name="particella" defaultValue={v?.particella ?? ""} /></label>
      <label>Subalterno<input name="subalterno" defaultValue={v?.subalterno ?? ""} /></label>
      <label>Categoria*<input name="categoria" required placeholder="A/2" defaultValue={v?.categoria ?? ""} /></label>
      <label>Classe<input name="classe" defaultValue={v?.classe ?? ""} /></label>
      <label>Consistenza<input name="consistenza" placeholder="5 vani" defaultValue={v?.consistenza ?? ""} /></label>
      <label>Rendita (€)*<input inputMode="decimal" autoComplete="off" name="rendita" required defaultValue={numIt(v?.rendita ?? "")} /></label>
      <label>Superficie catastale (m²)<input inputMode="decimal" autoComplete="off" name="superficieCatastale" defaultValue={numIt(v?.superficieCatastale ?? "")} /></label>
    </>
  );
}

type Quota = { soggettoId: string; diritto: string; percentuale: number; abitazionePrincipale: boolean };

/** Righe titolare / diritto / percentuale (fino a 4). */
export function CampiQuote({ soggetti, valori }: { soggetti: { id: string; nome: string }[]; valori?: Quota[] }) {
  const righe = [0, 1, 2, 3];
  return (
    <div className="full" style={{ display: "grid", gap: 8 }}>
      <span className="muted" style={{ fontSize: 13.5 }}>Titolari: le quote di proprietà e nuda proprietà devono sommare a 100%</span>
      {righe.map((i) => {
        const v = valori?.[i];
        return (
          <div key={i} className="form" style={{ gridTemplateColumns: "minmax(160px,2fr) minmax(130px,1fr) 110px auto" }}>
            <select name={`soggetto_${i + 1}`} defaultValue={v?.soggettoId ?? (i === 0 && soggetti.length === 1 ? soggetti[0].id : "")} aria-label={`Titolare ${i + 1}`} required={i === 0}>
              <Opzioni vuota={i === 0 ? "Scegli il titolare" : "—"} voci={soggetti.map((s) => [s.id, s.nome])} />
            </select>
            <select name={`diritto_${i + 1}`} defaultValue={v?.diritto ?? "proprieta"} aria-label={`Diritto ${i + 1}`}>
              <Opzioni voci={DIRITTI.map((d) => [d, et(d)])} />
            </select>
            <input inputMode="decimal" autoComplete="off" name={`percentuale_${i + 1}`} placeholder="%" defaultValue={numIt(v?.percentuale ?? (i === 0 ? 100 : ""))} aria-label={`Percentuale ${i + 1}`} />
            <label className="chk"><input type="checkbox" name={`ap_${i + 1}`} defaultChecked={v?.abitazionePrincipale} />Abitazione principale</label>
          </div>
        );
      })}
    </div>
  );
}

export function SelectStato({ valore }: { valore?: string }) {
  return (
    <select name="stato" defaultValue={valore ?? "sfitto"}>
      <Opzioni voci={STATI_IMMOBILE.map((s) => [s, et(s)])} />
    </select>
  );
}

export function Ritorno({ a }: { a: string }) {
  return <input type="hidden" name="ritorno" value={a} />;
}
