import Link from "next/link";
import { notFound } from "next/navigation";
import { contesto } from "@/lib/contesto";
import { SchemaEstrazione } from "@/lib/estrazione";
import { statoLettura } from "@/lib/estrazione";
import { AggiornaAutomatico } from "@/components/AggiornaAutomatico";
import { immobileDiUnita, proponiAbbinamento } from "@/lib/calcoli";
import { euroC, data, et, numIt } from "@/lib/formato";
import { Card, Messaggio, Opzioni, Tag, Testata } from "@/components/ui";
import { Ritorno } from "@/components/campi";
import { CampiDocumento } from "@/components/Documenti";
import { Invia } from "@/components/Invia";
import { cambiaTipoEstrazione, confermaEstrazione, eliminaDocumento, modificaDocumento, rileggiDocumento, scartaEstrazione } from "../../azioni/documenti";

export const metadata = { title: "Documento" };

const TIPI_EST: [string, string][] = [
  ["comunicazione_condominio", "Comunicazione del condominio (rate, scadenze)"],
  ["riparto_condominiale", "Riparto preventivo o consuntivo"],
  ["contratto_locazione", "Contratto di locazione"],
  ["visura_catastale", "Visura catastale"],
  ["documento_identita", "Documento d'identità"],
  ["altro", "Altro"],
];

export default async function Documento({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { p, oggi } = await contesto();
  const d = p.documenti.find((x) => x.id === id);
  if (!d) notFound();
  const ritorno = `/documenti/${id}`;
  const com = d.comunicazioneId ? p.comunicazioni.find((c) => c.id === d.comunicazioneId) : undefined;
  const parsed = d.estrazione ? SchemaEstrazione.safeParse(d.estrazione) : null;
  const est = parsed?.success ? parsed.data : null;
  const lettura = await statoLettura();
  const condominioId = d.condominioId ?? (est?.condominio ? p.condomini.find((c) => c.nome.toLowerCase().includes(est.condominio!.toLowerCase().replace(/^condominio\s+/, "")))?.id : undefined);
  const unitaCond = condominioId ? p.unitaCondominio.filter((uc) => uc.condominioId === condominioId) : [];
  const nomeUnita = (uid: string) => `${immobileDiUnita(p, uid)?.nome ?? ""} · ${p.unita.find((u) => u.id === uid)?.etichetta ?? ""}`;
  const anteprima = d.percorso && (d.mime === "application/pdf" || d.mime.startsWith("image/"));

  return (
    <>
      <Testata titolo={d.nomeFile} crumb={{ href: "/documenti", label: "Documenti" }} sotto={<>{d.tipo ?? "Documento"} · caricato il {data(d.creatoIl.toISOString().slice(0, 10))}{d.scadenza && <> · scade il {data(d.scadenza)}</>}</>}
        azioni={d.percorso ? <a className="btn ghost" href={`/api/documenti/${id}`} target="_blank" rel="noreferrer" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Apri il file</a> : undefined} />
      <Messaggio sp={sp} />
      {d.erroreEstrazione && <div className="avviso err">Lettura automatica: {d.erroreEstrazione}</div>}

      <div className="grid two" style={{ marginTop: 0 }}>
        <div className="grid" style={{ alignContent: "start" }}>
          {est && d.statoEstrazione === "da_confermare" && (
            <Card titolo="Dati letti: controlla e conferma">
              <p style={{ marginTop: 0 }}>{est.riepilogo}</p>
              <form action={cambiaTipoEstrazione} className="actions" style={{ marginBottom: 12 }}>
                <Ritorno a={ritorno} /><input type="hidden" name="id" value={id} />
                <label className="sel">Che documento è<select name="tipoDocumento" defaultValue={est.tipoDocumento} style={{ width: "auto" }}><Opzioni voci={TIPI_EST} /></select></label>
                <Invia className="btn ghost sm">Cambia</Invia>
              </form>
              <form action={confermaEstrazione} className="form">
                <Ritorno a={ritorno} />
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="tipoDocumento" value={est.tipoDocumento} />

                {(est.tipoDocumento === "comunicazione_condominio" || est.tipoDocumento === "riparto_condominiale") && (
                  <label className="full">Condominio<select name="condominioId" defaultValue={condominioId ?? ""} required><Opzioni vuota="Scegli" voci={p.condomini.map((c) => [c.id, c.nome])} /></select></label>
                )}

                {est.tipoDocumento === "comunicazione_condominio" && (
                  <>
                    <label className="full">Unità a cui si riferiscono le rate<select name="unitaId" defaultValue={unitaCond[0]?.unitaId ?? ""}><Opzioni vuota="—" voci={(unitaCond.length ? unitaCond.map((u) => u.unitaId) : p.unita.map((u) => u.id)).map((u) => [u, nomeUnita(u)])} /></select></label>
                    {est.scadenze.length === 0 && <p className="note full">Nessuna scadenza trovata: conferma per archiviare la comunicazione.</p>}
                    {est.scadenze.map((sc, i) => (
                      <div key={i} className="full card" style={{ padding: 12 }}>
                        <div className="form">
                          <label className="chk"><input type="checkbox" name={`usa_${i}`} defaultChecked />Registra</label>
                          <label className="full">Descrizione<input name={`descrizione_${i}`} defaultValue={sc.descrizione} /></label>
                          <label>Data<input type="date" name={`data_${i}`} defaultValue={sc.data} /></label>
                          <label>Importo (€)<input inputMode="decimal" autoComplete="off" name={`importo_${i}`} defaultValue={numIt(sc.importo ?? "")} /></label>
                          <label>Rata condominiale<select name={`tipoRata_${i}`} defaultValue={sc.tipoRata ?? ""}><Opzioni vuota="No, solo scadenza" voci={[["ordinaria", "Rata ordinaria"], ["straordinaria", "Rata straordinaria"], ["conguaglio", "Conguaglio"]]} /></select></label>
                        </div>
                      </div>
                    ))}
                    {est.iban && <p className="note full">IBAN indicato: <span className="mono">{est.iban}</span></p>}
                  </>
                )}

                {est.tipoDocumento === "riparto_condominiale" && est.riparto && (
                  <>
                    <label>Anno<input inputMode="decimal" autoComplete="off" name="anno" defaultValue={numIt(est.riparto.anno ?? Number(oggi.slice(0, 4)))} required /></label>
                    <label>Tipo<select name="tipoEsercizio" defaultValue={est.riparto.tipo ?? "consuntivo"}><Opzioni voci={[["preventivo", "Preventivo"], ["consuntivo", "Consuntivo"]]} /></select></label>
                    <div className="full scroll">
                      <table>
                        <thead><tr><th>Nominativo</th><th>Scala / int.</th><th>Millesimi</th><th className="n">Totale</th><th>Voci</th><th>Proposta</th></tr></thead>
                        <tbody>
                          {est.riparto.righe.slice(0, 200).map((r, i) => {
                            const prop = condominioId ? proponiAbbinamento(p, condominioId, r, `${est.riparto!.anno ?? oggi.slice(0, 4)}-12-31`) : null;
                            return (
                              <tr key={i} style={prop && prop.punteggio >= 0.4 ? { fontWeight: 600 } : {}}>
                                <td>{r.nome}</td><td>{[r.scala, r.interno].filter(Boolean).join(" / ")}</td><td>{r.millesimi ?? ""}</td><td className="n">{euroC(r.totale)}</td><td>{r.voci.length}</td>
                                <td>{prop && prop.punteggio >= 0.4 ? <Tag tono="w">{nomeUnita(prop.unitaId)}</Tag> : ""}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <p className="note full">Dopo la conferma, nella pagina del condominio confermi le righe proposte come tue. I nomi già confermati in passato vengono abbinati da soli.</p>
                  </>
                )}

                {est.tipoDocumento === "visura_catastale" && est.catasto && (
                  <>
                    <div className="full kv">
                      {[["Comune", est.catasto.comune], ["Foglio", est.catasto.foglio], ["Particella", est.catasto.particella], ["Sub", est.catasto.subalterno], ["Categoria", est.catasto.categoria], ["Classe", est.catasto.classe], ["Consistenza", est.catasto.consistenza], ["Rendita", euroC(est.catasto.rendita)]].map(([k, v]) => <div key={k}><span>{k}</span><b>{v ?? "–"}</b></div>)}
                    </div>
                    {est.catasto.intestati.length > 0 && <p className="note full">Intestati: {est.catasto.intestati.map((x) => `${x.nome}${x.quota ? ` ${x.quota}` : ""}${x.diritto ? ` (${x.diritto})` : ""}`).join(", ")}</p>}
                    <label>Unità da aggiornare<select name="unitaId" required defaultValue={d.immobileId ? p.unita.find((u) => u.immobileId === d.immobileId)?.id : ""}><Opzioni vuota="Scegli" voci={p.unita.map((u) => [u.id, nomeUnita(u.id)])} /></select></label>
                    <label>Dati validi dal<input type="date" name="dal" required defaultValue={oggi} /></label>
                  </>
                )}

                {est.tipoDocumento === "contratto_locazione" && est.contratto && (
                  <div className="full kv">
                    {[["Tipo", est.contratto.tipo], ["Inizio", data(est.contratto.dataInizio)], ["Fine", data(est.contratto.dataFine)], ["Canone", euroC(est.contratto.canoneMensile)], ["Regime", et(est.contratto.regime)], ["Conduttori", est.contratto.conduttori.join(", ")], ["Deposito", euroC(est.contratto.depositoCauzionale)], ["Registrazione", est.contratto.estremiRegistrazione]].map(([k, v]) => <div key={k}><span>{k}</span><b>{v || "–"}</b></div>)}
                  </div>
                )}

                {["documento_identita", "altro"].includes(est.tipoDocumento) && (
                  <label>Scadenza del documento<input type="date" name="scadenza" defaultValue={est.scadenzaDocumento ?? d.scadenza ?? ""} /></label>
                )}

                <div className="act full">
                  <Invia>{est.tipoDocumento === "contratto_locazione" ? "Continua con il nuovo contratto" : "Conferma e registra"}</Invia>
                </div>
              </form>
              <form action={scartaEstrazione} className="mt"><Ritorno a={ritorno} /><input type="hidden" name="id" value={id} /><Invia className="btn ghost">Scarta i dati letti</Invia></form>
            </Card>
          )}
          {d.statoEstrazione === "confermata" && <div className="avviso ok">Dati confermati e registrati.</div>}

          {com && (
            <Card titolo="Comunicazione">
              <div className="sub">{et(com.canale)} · da {com.mittente} · {data(com.ricevutaIl.toISOString().slice(0, 10))}</div>
              <h3 style={{ margin: "8px 0" }}>{com.oggetto}</h3>
              <div className="body">{com.testo}</div>
            </Card>
          )}
          {anteprima && (
            <Card titolo="Anteprima">
              {d.mime === "application/pdf" ? (
                <iframe src={`/api/documenti/${id}`} title={d.nomeFile} style={{ width: "100%", height: 640, border: 0, borderRadius: 8 }} />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/documenti/${id}`} alt={d.nomeFile} style={{ maxWidth: "100%" }} />
              )}
            </Card>
          )}
        </div>

        <div className="grid" style={{ alignContent: "start" }}>
          <Card titolo="Collegamenti">
            <form action={modificaDocumento} className="form" style={{ gridTemplateColumns: "1fr" }}>
              <Ritorno a={ritorno} /><input type="hidden" name="id" value={id} />
              <label>Nome<input name="nomeFile" required defaultValue={d.nomeFile} /></label>
              <CampiDocumento p={p} d={d} />
              <div className="act"><Invia>Salva</Invia></div>
            </form>
            <div className="sub mt">
              {d.immobileId && <div><Link href={`/immobili/${d.immobileId}?tab=documenti`}>Vai all&apos;immobile</Link></div>}
              {d.contrattoId && <div><Link href={`/contratti/${d.contrattoId}`}>Vai al contratto</Link></div>}
              {d.inquilinoId && <div><Link href={`/inquilini/${d.inquilinoId}`}>Vai all&apos;inquilino</Link></div>}
              {d.condominioId && <div><Link href={`/condomini/${d.condominioId}`}>Vai al condominio</Link></div>}
            </div>
          </Card>
          <Card titolo="Lettura automatica">
            <p className="sub" style={{ marginTop: 0 }}>{lettura.ok ? `Lettura con ${lettura.descrizione}.` : lettura.problema}</p>
            <AggiornaAutomatico attivo={d.statoEstrazione === "in_corso"} />
            <form action={rileggiDocumento}><Ritorno a={ritorno} /><input type="hidden" name="id" value={id} /><Invia className="btn ghost">{d.statoEstrazione === "in_corso" ? "Rileggi (se bloccato)" : d.estrazione ? "Rileggi" : "Leggi automaticamente"}</Invia></form>
            {est && d.statoEstrazione !== "da_confermare" && (
              <details className="mt"><summary className="link">Dati letti (tecnico)</summary><pre className="json">{JSON.stringify(est, null, 2)}</pre></details>
            )}
          </Card>
          <form action={eliminaDocumento}><input type="hidden" name="ritorno" value="/documenti" /><input type="hidden" name="id" value={id} /><Invia className="btn ghost" conferma="Eliminare il documento e il file?">Elimina documento</Invia></form>
        </div>
      </div>
    </>
  );
}
