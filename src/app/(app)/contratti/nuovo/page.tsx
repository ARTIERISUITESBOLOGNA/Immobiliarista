import { contesto } from "@/lib/contesto";
import { Card, Messaggio, Testata } from "@/components/ui";
import { Ritorno } from "@/components/campi";
import { CampiContratto } from "@/components/campiContratto";
import { Invia } from "@/components/Invia";
import { creaContratto } from "../../azioni/locazioni";
import { numIt } from "@/lib/formato";

export const metadata = { title: "Nuovo contratto" };

export default async function NuovoContratto({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { p } = await contesto();
  const unita = p.unita
    .map((u) => ({ u, i: p.immobili.find((i) => i.id === u.immobileId)! }))
    .filter((x) => x.i && !x.i.archiviatoIl)
    .sort((a, b) => a.i.nome.localeCompare(b.i.nome));
  const ritorno = `/contratti/nuovo?${new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && k !== "ok" && k !== "errore") as [string, string][])}`;
  const daDocumento = !!sp.documento;
  return (
    <>
      <Testata titolo="Nuovo contratto" crumb={{ href: "/contratti", label: "Contratti" }} sotto={daDocumento ? "Dati letti dal documento: controlla e completa." : undefined} />
      <Messaggio sp={sp} />
      <form action={creaContratto}>
        <Ritorno a={ritorno} />
        {sp.documento && <input type="hidden" name="documentoId" value={sp.documento} />}
        <Card titolo="Immobile e condizioni">
          <div className="form">
            <label className="full">Immobile / unità*
              <select name="unitaId" required defaultValue={sp.unita ?? ""}>
                <option value="">Scegli</option>
                {unita.map(({ u, i }) => <option key={u.id} value={u.id}>{i.nome} · {u.etichetta}</option>)}
              </select>
            </label>
            <CampiContratto v={{ tipo: sp.tipo, dataInizio: sp.dataInizio, dataFine: sp.dataFine, regime: sp.regime, estremiRegistrazione: sp.registrazione ?? null }} />
            <label>Canone mensile iniziale (€)<input inputMode="decimal" autoComplete="off" name="canone" defaultValue={numIt(sp.canone ?? "")} /></label>
            <label>Deposito cauzionale (€)<input inputMode="decimal" autoComplete="off" name="deposito" /></label>
            <label className="chk full"><input type="checkbox" name="aggiornaStato" />Aggiungi anche il periodo &quot;locato&quot; (o affitto breve) nei periodi dell&apos;immobile</label>
            <label className="chk full"><input type="checkbox" name="passateGestite" defaultChecked />Contratto già in essere: considera incassati i canoni passati (resta in sospeso solo da oggi in poi)</label>
          </div>
        </Card>
        <Card titolo="Conduttori" className="mt">
          <div className="form">
            <label className="full">Inquilini già presenti (tieni premuto Ctrl o Cmd per sceglierne più di uno)
              <select name="inquilini" multiple size={Math.min(8, Math.max(3, p.inquilini.length))}>
                {p.inquilini.filter((i) => !i.archiviatoIl).sort((a, b) => a.nome.localeCompare(b.nome)).map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
              </select>
            </label>
            <label className="full">Nuovi conduttori (nomi separati da virgola; completi i dati dopo)
              <input name="nuoviConduttori" defaultValue={sp.conduttori ?? ""} />
            </label>
            <p className="note full">Il primo indicato è il conduttore principale, gli altri co-conduttori. Garanti e altre persone si aggiungono dalla scheda del contratto.</p>
          </div>
        </Card>
        <div className="actions mt"><Invia>Crea contratto</Invia></div>
      </form>
    </>
  );
}
