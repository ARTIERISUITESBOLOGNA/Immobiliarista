import Link from "next/link";
import { contesto } from "@/lib/contesto";
import { Card, Messaggio, Testata } from "@/components/ui";
import { CampiCatasto, CampiQuote, Ritorno, SelectStato } from "@/components/campi";
import { Invia } from "@/components/Invia";
import { creaImmobile } from "../../azioni/immobili";

export const metadata = { title: "Nuovo immobile" };

export default async function NuovoImmobile({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { p, oggi } = await contesto();
  return (
    <>
      <Testata titolo="Nuovo immobile" crumb={{ href: "/immobili", label: "Immobili" }} sotto="Dati essenziali: il resto si completa nella scheda dell'immobile." />
      <Messaggio sp={sp} />
      {p.soggetti.length === 0 && <div className="avviso">Prima aggiungi almeno un titolare in <Link href="/titolari">Titolari</Link>.</div>}
      <form action={creaImmobile}>
        <Ritorno a="/immobili/nuovo" />
        <Card titolo="Immobile">
          <div className="form">
            <label className="full">Nome breve*<input name="nome" required placeholder="Via Roma 10 int. 3" /></label>
            <label>Indirizzo*<input name="indirizzo" required /></label>
            <label>Comune*<input name="comune" required /></label>
            <label>Provincia<input name="provincia" maxLength={2} /></label>
            <label>CAP<input name="cap" /></label>
            <label>Tipologia<input name="tipologia" placeholder="Appartamento, negozio, box…" /></label>
            <label>Superficie (m²)<input inputMode="decimal" autoComplete="off" name="superficieMq" /></label>
            <label>Scala<input name="scala" /></label>
            <label>Interno<input name="interno" /></label>
            <label>Stato dalla data di acquisto<SelectStato /></label>
            <label>Data di acquisto*<input name="dataAcquisto" type="date" required /></label>
            <label>Prezzo di acquisto (€)<input inputMode="decimal" autoComplete="off" name="prezzo" /></label>
            <p className="note full">La data di acquisto (rogito, donazione, successione) è l&apos;inizio dello storico. I periodi successivi (locato, sfitto…) si aggiungono poi nella Panoramica.</p>
          </div>
        </Card>
        <Card titolo="Dati catastali" className="mt">
          <div className="form"><CampiCatasto /></div>
        </Card>
        <Card titolo="Titolarità" className="mt">
          <div className="form"><CampiQuote soggetti={p.soggetti} /></div>
        </Card>
        <label className="chk mt"><input type="checkbox" name="passateGestite" defaultChecked />Considera già pagate le IMU degli anni passati</label>
        <div className="actions mt"><Invia>Crea immobile</Invia></div>
      </form>
    </>
  );
}
