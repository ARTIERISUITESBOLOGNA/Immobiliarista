import Link from "next/link";
import { contesto } from "@/lib/contesto";
import { quoteAl, imuAnno, redditiAnno } from "@/lib/calcoli";
import { euro, et } from "@/lib/formato";
import { Aggiungi, Card, Messaggio, Opzioni, Testata } from "@/components/ui";
import { Ritorno } from "@/components/campi";
import { Invia } from "@/components/Invia";
import { Elenco } from "@/components/Elenco";
import { impostazioneOrdine } from "@/lib/ordinamento";
import { aggiungiAlias, eliminaAlias, salvaSoggetto } from "../azioni/titolari";

export const metadata = { title: "Titolari" };

function CampiSoggetto({ v }: { v?: { tipo: string; nome: string; codiceFiscale: string | null; partitaIva: string | null; regimeFiscale: string | null; note: string | null; indirizzo: string | null; pec: string | null; legaleRappresentante: string | null } }) {
  return (
    <>
      <label>Tipo<select name="tipo" defaultValue={v?.tipo ?? "persona"}><Opzioni voci={[["persona", "Persona fisica"], ["societa", "Società"]]} /></select></label>
      <label className="full">Nome o ragione sociale<input name="nome" required defaultValue={v?.nome} /></label>
      <label>Codice fiscale<input name="codiceFiscale" defaultValue={v?.codiceFiscale ?? ""} /></label>
      <label>Partita IVA<input name="partitaIva" defaultValue={v?.partitaIva ?? ""} /></label>
      <label>Regime fiscale<input name="regimeFiscale" placeholder="IRPEF, IRES…" defaultValue={v?.regimeFiscale ?? ""} /></label>
      <label className="full">Residenza o sede legale<input name="indirizzo" placeholder="Via, numero, CAP, comune" defaultValue={v?.indirizzo ?? ""} /></label>
      <label>PEC<input type="email" name="pec" defaultValue={v?.pec ?? ""} /></label>
      <label>Legale rappresentante (società)<input name="legaleRappresentante" defaultValue={v?.legaleRappresentante ?? ""} /></label>
      <label className="full">Note<input name="note" defaultValue={v?.note ?? ""} /></label>
    </>
  );
}

export default async function Titolari({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { p, oggi } = await contesto();
  const anno = Number(oggi.slice(0, 4));
  return (
    <>
      <Testata titolo="Titolari" sotto="Persone e società intestatarie degli immobili, con i nomi alternativi usati nei documenti" />
      <Messaggio sp={sp} />
      <Elenco
        imp={impostazioneOrdine(p, "titolari")}
        classe="grid elenco-schede"
        voci={p.soggetti.map((s) => {
          const unita = p.unita.filter((u) => quoteAl(p, u.id, oggi).some((q) => q.soggettoId === s.id));
          const imm = [...new Set(unita.map((u) => u.immobileId))].map((id) => p.immobili.find((i) => i.id === id)!).filter((i) => !i.archiviatoIl);
          const imu = imuAnno(p, anno, s.id).reduce((a, r) => a + r.importo, 0);
          const red = redditiAnno(p, anno, s.id);
          const alias = p.alias.filter((a) => a.soggettoId === s.id);
          return {
            id: s.id, alfa: s.nome, seq: s.seq,
            modulo: (
              <form action={salvaSoggetto} className="form">
                <Ritorno a="/titolari" /><input type="hidden" name="id" value={s.id} />
                <CampiSoggetto v={s} />
                <div className="act"><Invia>Salva</Invia></div>
              </form>
            ),
            celle: [
              <Card key="c" titolo={<h2>{s.nome} <span className="tag">{et(s.tipo)}</span></h2>}>
                <div className="kv">
                  <div><span>Codice fiscale / P. IVA</span><b>{s.codiceFiscale ?? s.partitaIva ?? "–"}</b></div>
                  <div><span>Immobili</span><b>{imm.length}</b></div>
                  <div><span>Canoni {anno} (quota)</span><b>{euro(red.canoni)}</b></div>
                  <div><span>Affitti brevi netti {anno}</span><b>{euro(red.brevi)}</b></div>
                  <div><span>IMU {anno} stimata</span><b>{euro(imu)}</b></div>
                </div>
                <div className="sub">{imm.map((i, k) => <span key={i.id}>{k ? " · " : ""}<Link href={`/immobili/${i.id}`}>{i.nome}</Link></span>)}</div>
                <h3 className="mt">Nomi nei documenti</h3>
                <Elenco
                  imp={impostazioneOrdine(p, `alias:${s.id}`)}
                  vuoto={<p className="muted">Nessuno.</p>}
                  voci={alias.map((a) => ({
                    id: a.id, alfa: a.alias, seq: a.seq,
                    celle: [a.alias],
                    modulo: (
                      <form action={aggiungiAlias} className="form">
                        <Ritorno a="/titolari" /><input type="hidden" name="id" value={a.id} />
                        <label>Nome come compare nei riparti<input name="alias" required defaultValue={a.alias} /></label>
                        <div className="act"><Invia>Salva</Invia></div>
                      </form>
                    ),
                    azioni: (
                      <form action={eliminaAlias} className="inline">
                        <Ritorno a="/titolari" /><input type="hidden" name="id" value={a.id} />
                        <Invia className="link" conferma={`Rimuovere «${a.alias}»?`}>Elimina</Invia>
                      </form>
                    ),
                  }))}
                />
                <Aggiungi label="Aggiungi nome alternativo (es. &quot;Rossi M.&quot;, &quot;Eredi Rossi&quot;)">
                  <form action={aggiungiAlias} className="form">
                    <Ritorno a="/titolari" /><input type="hidden" name="soggettoId" value={s.id} />
                    <label>Nome come compare nei riparti<input name="alias" required /></label>
                    <div className="act"><Invia>Aggiungi</Invia></div>
                  </form>
                </Aggiungi>
              </Card>,
            ],
          };
        })}
      />
      <Aggiungi label="Nuovo titolare" aperto={p.soggetti.length === 0}>
        <form action={salvaSoggetto} className="form">
          <Ritorno a="/titolari" />
          <CampiSoggetto />
          <div className="act"><Invia>Aggiungi</Invia></div>
        </form>
      </Aggiungi>
    </>
  );
}
