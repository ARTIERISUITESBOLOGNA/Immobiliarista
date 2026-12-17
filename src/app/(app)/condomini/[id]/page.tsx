import Link from "next/link";
import { notFound } from "next/navigation";
import { contesto } from "@/lib/contesto";
import { amministratoreAl, immobileDiUnita, proponiAbbinamento, verificaRiga } from "@/lib/calcoli";
import { euro, euroC, data, et, numIt } from "@/lib/formato";
import { Aggiungi, Card, Messaggio, Opzioni, Tag, Testata, Vuoto } from "@/components/ui";
import { Ritorno } from "@/components/campi";
import { SpesePerVoce } from "@/components/SpesePerVoce";
import { ElencoDocumenti, CaricaDocumento } from "@/components/Documenti";
import { Invia } from "@/components/Invia";
import {
  aggiungiRate, cambiaAmministratore, collegaUnita, confermaAbbinamento, confermaTutteNonMie, eliminaEsercizio, eliminaRata, eliminaVoce,
  modificaMillesimi, modificaRata, ripartoManuale, salvaCondominio, salvaVoce, scollegaUnita,
} from "../../azioni/condomini";
import { Elenco } from "@/components/Elenco";
import { impostazioneOrdine } from "@/lib/ordinamento";
import { segnaFatta, riapri } from "../../azioni/scadenze";

export const metadata = { title: "Condominio" };

function ModuloVoce({ ritorno, v, rigaId }: { ritorno: string; v?: { id: string; voce: string; tabella: string | null; importo: number }; rigaId?: string }) {
  return (
    <form action={salvaVoce} className="form">
      <Ritorno a={ritorno} />
      {v ? <input type="hidden" name="id" value={v.id} /> : <input type="hidden" name="rigaId" value={rigaId} />}
      <label className="full">Voce<input name="voce" required defaultValue={v?.voce ?? ""} /></label>
      <label>Tabella<input name="tabella" defaultValue={v?.tabella ?? ""} placeholder="es. A" /></label>
      <label>Importo (€)<input inputMode="decimal" autoComplete="off" name="importo" required defaultValue={numIt(v?.importo)} /></label>
      <div className="act"><Invia>{v ? "Salva" : "Aggiungi"}</Invia></div>
    </form>
  );
}

export default async function Condominio({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { p, oggi } = await contesto();
  const c = p.condomini.find((x) => x.id === id);
  if (!c) notFound();
  const ritorno = `/condomini/${id}`;
  const amm = p.amministratori.filter((a) => a.condominioId === id).sort((a, b) => b.dal.localeCompare(a.dal));
  const attuale = amministratoreAl(p, id, oggi);
  const legami = p.unitaCondominio.filter((x) => x.condominioId === id);
  const nomeUnita = (uid: string | null) => {
    if (!uid) return "–";
    const u = p.unita.find((x) => x.id === uid);
    return `${immobileDiUnita(p, uid)?.nome ?? ""} · ${u?.etichetta ?? ""}`;
  };
  const opzUnita: [string, string][] = legami.map((l) => [l.unitaId, nomeUnita(l.unitaId)]);
  const libere = p.unita.filter((u) => !legami.some((l) => l.unitaId === u.id));
  const rate = p.rate.filter((r) => r.condominioId === id).sort((a, b) => b.scadenza.localeCompare(a.scadenza));
  const esercizi = p.esercizi.filter((e) => e.condominioId === id).sort((a, b) => b.anno - a.anno || a.tipo.localeCompare(b.tipo));
  const hid = <input type="hidden" name="condominioId" value={id} />;

  return (
    <>
      <Testata titolo={c.nome} crumb={{ href: "/condomini", label: "Condomini" }} sotto={c.indirizzo ?? undefined} />
      <Messaggio sp={sp} />
      <div className="grid">
        <div className="grid two" style={{ marginTop: 0 }}>
          <Card titolo="Amministratore">
            {attuale ? (
              <div className="kv">
                <div><span>Studio</span><b>{attuale.studio}</b></div>
                <div><span>Email</span><b>{attuale.email ?? "–"}</b></div>
                <div><span>PEC</span><b>{attuale.pec ?? "–"}</b></div>
                <div><span>Telefono</span><b>{attuale.telefono ?? "–"}</b></div>
                <div><span>IBAN</span><b className="mono">{attuale.iban ?? "–"}</b></div>
                <div><span>In carica dal</span><b>{data(attuale.dal)}</b></div>
              </div>
            ) : <Vuoto>Nessun amministratore.</Vuoto>}
            {amm.length > 1 && (
              <>
                <h3 className="mt">Precedenti</h3>
                {amm.filter((a) => a.id !== attuale?.id).map((a) => <div className="sub" key={a.id}>{a.studio} · dal {data(a.dal)}{a.al ? ` al ${data(a.al)}` : ""} · IBAN {a.iban ?? "–"}</div>)}
              </>
            )}
            <p className="note">Le email e PEC dell&apos;amministratore servono anche a riconoscere le sue comunicazioni nella posta.</p>
            <Aggiungi label="Cambio amministratore o nuovi recapiti">
              <form action={cambiaAmministratore} className="form">
                <Ritorno a={ritorno} />{hid}
                <label>Dal<input type="date" name="dal" required defaultValue={oggi} /></label>
                <label>Studio<input name="studio" required defaultValue={attuale?.studio ?? ""} /></label>
                <label>Email<input type="email" name="email" defaultValue={attuale?.email ?? ""} /></label>
                <label>PEC<input type="email" name="pec" defaultValue={attuale?.pec ?? ""} /></label>
                <label>Telefono<input name="telefono" defaultValue={attuale?.telefono ?? ""} /></label>
                <label>IBAN<input name="iban" defaultValue={attuale?.iban ?? ""} /></label>
                <div className="act"><Invia>Registra</Invia></div>
                <p className="note full">Con la stessa data di inizio correggi i dati attuali; con una data nuova il precedente resta nello storico.</p>
              </form>
            </Aggiungi>
          </Card>
          <Card titolo="Le tue unità nel condominio">
            <Elenco
              imp={impostazioneOrdine(p, `unitacond:${id}`)}
              colonne={[{ titolo: "Unità" }, { titolo: "Millesimi", n: true }]}
              vuoto={<Vuoto>Nessuna unità collegata.</Vuoto>}
              voci={legami.map((l) => ({
                id: l.id, alfa: nomeUnita(l.unitaId), seq: l.seq,
                celle: [<Link key="u" href={`/immobili/${immobileDiUnita(p, l.unitaId)?.id}?tab=condominio`}>{nomeUnita(l.unitaId)}</Link>, l.millesimi == null ? "–" : `${numIt(l.millesimi)} ‰`],
                modulo: (
                  <form action={modificaMillesimi} className="form">
                    <Ritorno a={ritorno} /><input type="hidden" name="id" value={l.id} />
                    <label>Millesimi di proprietà di {nomeUnita(l.unitaId)}<input inputMode="decimal" autoComplete="off" name="millesimi" defaultValue={numIt(l.millesimi ?? "")} /></label>
                    <div className="act"><Invia>Salva</Invia></div>
                  </form>
                ),
                azioni: <form action={scollegaUnita} className="inline"><Ritorno a={ritorno} /><input type="hidden" name="id" value={l.id} /><Invia className="link" conferma="Scollegare l'unità dal condominio?">Scollega</Invia></form>,
              }))}
            />
            <Aggiungi label="Collega una tua unità">
              <form action={collegaUnita} className="form">
                <Ritorno a={ritorno} />{hid}
                <label>Unità<select name="unitaId" required><Opzioni vuota="Scegli" voci={libere.map((u) => [u.id, nomeUnita(u.id)])} /></select></label>
                <label>Millesimi di proprietà<input inputMode="decimal" autoComplete="off" name="millesimi" /></label>
                <div className="act"><Invia>Collega</Invia></div>
              </form>
            </Aggiungi>
            <Aggiungi label="Modifica dati del condominio">
              <form action={salvaCondominio} className="form">
                <Ritorno a={ritorno} /><input type="hidden" name="id" value={id} />
                <label className="full">Nome<input name="nome" required defaultValue={c.nome} /></label>
                <label>Indirizzo<input name="indirizzo" defaultValue={c.indirizzo ?? ""} /></label>
                <label>Codice fiscale<input name="codiceFiscale" defaultValue={c.codiceFiscale ?? ""} /></label>
                <label className="full">Note<input name="note" defaultValue={c.note ?? ""} /></label>
                <div className="act"><Invia>Salva</Invia></div>
              </form>
            </Aggiungi>
          </Card>
        </div>

        {legami.map((l) => (
          <Card key={l.id} titolo={`Spese per voce · ${nomeUnita(l.unitaId)}`}>
            <SpesePerVoce p={p} unitaId={l.unitaId} condominioId={id} />
          </Card>
        ))}

        <section id="riparti">
          <Card titolo="Riparti (preventivi e consuntivi)">
            <p className="note" style={{ marginTop: 0 }}>Carica il PDF del riparto qui sotto con &quot;Leggi i dati automaticamente&quot;: le righe vengono abbinate alle tue unità per nome e scala/interno/millesimi. La prima volta confermi tu; dopo il nome viene ricordato.</p>
            {esercizi.length === 0 && <Vuoto>Nessun riparto.</Vuoto>}
            {esercizi.map((e) => {
              const righe = p.righe.filter((r) => r.esercizioId === e.id);
              const daVerificare = righe.filter((r) => !r.abbinamentoConfermato);
              const mie = righe.filter((r) => r.abbinamentoConfermato && r.unitaId);
              return (
                <div key={e.id} className="ev" style={{ paddingTop: 12 }}>
                  <div className="head" style={{ marginBottom: 4 }}>
                    <h3>{et(e.tipo)} {e.anno} {e.stato === "confermato" ? <Tag tono="o">Verificato</Tag> : <Tag tono="w">Da verificare</Tag>}</h3>
                    <span className="sub">{righe.length} righe{e.approvatoIl ? ` · approvato il ${data(e.approvatoIl)}` : ""}{e.documentoId && <> · <Link href={`/documenti/${e.documentoId}`}>documento</Link></>}
                      {" "}<form action={eliminaEsercizio} className="inline"><Ritorno a={ritorno} /><input type="hidden" name="id" value={e.id} /><Invia className="link" conferma="Eliminare questo riparto e tutte le sue righe?">elimina</Invia></form>
                    </span>
                  </div>
                  {mie.map((r) => {
                    const v = verificaRiga(p, r.id);
                    const voci = p.voci.filter((x) => x.rigaId === r.id);
                    return (
                      <div key={r.id}>
                        <div className="sub">✓ {r.nome} → {nomeUnita(r.unitaId)} · {euroC(v.somma)} {!v.ok && <Tag tono="m">Somma voci diversa dal totale {euroC(v.totale)}</Tag>}</div>
                        <Aggiungi label={`Voci di spesa (${voci.length}): modifica, aggiungi, cambia unità`}>
                          <Elenco
                            imp={impostazioneOrdine(p, `voci:${r.id}`)}
                            colonne={[{ titolo: "Voce" }, { titolo: "Tabella" }, { titolo: "Importo", n: true }]}
                            piede={["Totale", "", euroC(v.somma)]}
                            voci={voci.map((x) => ({
                              id: x.id, alfa: x.voce, seq: x.seq,
                              celle: [x.voce, x.tabella ?? "", euroC(x.importo)],
                              modulo: <ModuloVoce ritorno={`${ritorno}#riparti`} v={x} />,
                              azioni: <form action={eliminaVoce} className="inline"><Ritorno a={`${ritorno}#riparti`} /><input type="hidden" name="id" value={x.id} /><Invia className="link" conferma="Eliminare la voce?">Elimina</Invia></form>,
                            }))}
                          />
                          <h3 className="mt">Aggiungi voce</h3>
                          <ModuloVoce ritorno={`${ritorno}#riparti`} rigaId={r.id} />
                          <h3 className="mt">Unità abbinata</h3>
                          <form action={confermaAbbinamento} className="actions">
                            <Ritorno a={`${ritorno}#riparti`} /><input type="hidden" name="rigaId" value={r.id} />
                            <select name="unitaId" defaultValue={r.unitaId ?? "nessuna"} style={{ width: "auto" }} aria-label="Unità">
                              <option value="nessuna">Non è mia</option>
                              <Opzioni voci={opzUnita} />
                            </select>
                            <Invia className="btn ghost sm">Salva abbinamento</Invia>
                          </form>
                        </Aggiungi>
                      </div>
                    );
                  })}
                  {daVerificare.length > 0 && (
                    <div className="scroll mt">
                      <table>
                        <thead><tr><th>Riga del riparto</th><th>Millesimi</th><th className="n">Totale</th><th>È la tua unità?</th></tr></thead>
                        <tbody>
                          {daVerificare.map((r) => {
                            const prop = r.unitaId ? { unitaId: r.unitaId, ...proponiAbbinamento(p, id, r, `${e.anno}-12-31`) } : null;
                            return (
                              <tr key={r.id}>
                                <td><b>{r.nome}</b><div className="sub">{[r.scala && `scala ${r.scala}`, r.interno && `int. ${r.interno}`].filter(Boolean).join(" · ")}</div>{prop && <div className="sub">Proposta: {prop.motivi?.join(", ") || "abbinamento suggerito"}</div>}</td>
                                <td>{r.millesimi ?? "–"}</td>
                                <td className="n">{euroC(r.totale)}</td>
                                <td>
                                  <form action={confermaAbbinamento} className="actions">
                                    <Ritorno a={`${ritorno}#riparti`} /><input type="hidden" name="rigaId" value={r.id} />
                                    <select name="unitaId" defaultValue={r.unitaId ?? "nessuna"} style={{ width: "auto" }} aria-label="Unità">
                                      <option value="nessuna">Non è mia</option>
                                      <Opzioni voci={opzUnita} />
                                    </select>
                                    <label className="chk" style={{ fontSize: 13 }}><input type="checkbox" name="ricorda" defaultChecked />Ricorda il nome</label>
                                    <Invia className="btn sm">Conferma</Invia>
                                  </form>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                      {daVerificare.some((r) => !r.unitaId) && (
                        <form action={confermaTutteNonMie} className="mt"><Ritorno a={`${ritorno}#riparti`} /><input type="hidden" name="esercizioId" value={e.id} /><Invia className="btn ghost sm">Le righe senza proposta non sono mie</Invia></form>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            <Aggiungi label="Inserisci a mano le spese per voce di una tua unità">
              <form action={ripartoManuale} className="form">
                <Ritorno a={`${ritorno}#riparti`} />{hid}
                <label>Unità<select name="unitaId" required><Opzioni vuota="Scegli" voci={opzUnita} /></select></label>
                <label>Anno<input inputMode="decimal" autoComplete="off" name="anno" required defaultValue={numIt(Number(oggi.slice(0, 4)))} /></label>
                <label>Tipo<select name="tipo"><Opzioni voci={[["preventivo", "Preventivo"], ["consuntivo", "Consuntivo"]]} /></select></label>
                <label className="full">Voci, una per riga: voce; importo; tabella (facoltativa)<textarea name="voci" required placeholder={"Spese generali; 812,40; A\nPulizia scale; 240,00; B\nRiscaldamento; 690,00; D"} /></label>
                <div className="act"><Invia>Inserisci</Invia></div>
              </form>
            </Aggiungi>
          </Card>
        </section>

        <Card titolo="Rate">
          <Elenco
            imp={impostazioneOrdine(p, `rate:${id}`)}
            classe="stack"
            colonne={[{ titolo: "Scadenza" }, { titolo: "Descrizione" }, { titolo: "Unità" }, { titolo: "Importo", n: true }, { titolo: "Stato" }]}
            vuoto={<Vuoto>Nessuna rata.</Vuoto>}
            voci={rate.map((r) => ({
              id: r.id, alfa: r.descrizione, seq: r.seq,
              celle: [
                data(r.scadenza),
                <>{r.descrizione}<div className="sub">{et(r.tipo)}{r.quotaInquilino ? ` · quota inquilino ${euro(r.quotaInquilino)}` : ""}</div></>,
                nomeUnita(r.unitaId),
                euroC(r.importo),
                r.pagataIl ? <Tag tono="o">Pagata {data(r.pagataIl)}</Tag> : r.scadenza < oggi ? <Tag tono="m">Scaduta</Tag> : <Tag>Da pagare</Tag>,
              ],
              modulo: (
                <form action={modificaRata} className="form">
                  <Ritorno a={ritorno} /><input type="hidden" name="id" value={r.id} />
                  <label>Unità<select name="unitaId" defaultValue={r.unitaId ?? ""}><Opzioni vuota="—" voci={opzUnita} /></select></label>
                  <label>Tipo<select name="tipo" defaultValue={r.tipo}><Opzioni voci={[["ordinaria", "Ordinaria"], ["straordinaria", "Straordinaria"], ["conguaglio", "Conguaglio"]]} /></select></label>
                  <label className="full">Descrizione<input name="descrizione" required defaultValue={r.descrizione} /></label>
                  <label>Importo (€)<input inputMode="decimal" autoComplete="off" name="importo" required defaultValue={numIt(r.importo)} /></label>
                  <label>Scadenza<input type="date" name="scadenza" required defaultValue={r.scadenza} /></label>
                  <label>Quota a carico inquilino (€)<input inputMode="decimal" autoComplete="off" name="quotaInquilino" defaultValue={numIt(r.quotaInquilino)} /></label>
                  <label>IBAN<input name="iban" defaultValue={r.iban ?? ""} /></label>
                  <div className="act"><Invia>Salva</Invia></div>
                </form>
              ),
              azioni: (
                <>
                  {r.pagataIl ? (
                    <form action={riapri} className="inline"><input type="hidden" name="chiave" value={`rata:${r.id}`} /><Invia className="link">Annulla pagamento</Invia></form>
                  ) : (
                    <form action={segnaFatta} className="inline"><input type="hidden" name="chiave" value={`rata:${r.id}`} /><input type="hidden" name="data" value={oggi} /><Invia className="btn sm">Pagata</Invia></form>
                  )}
                  <form action={eliminaRata} className="inline"><Ritorno a={ritorno} /><input type="hidden" name="id" value={r.id} /><Invia className="link" conferma="Eliminare la rata?">Elimina</Invia></form>
                </>
              ),
            }))}
          />
          <Aggiungi label="Aggiungi rate">
            <form action={aggiungiRate} className="form">
              <Ritorno a={ritorno} />{hid}
              <label>Unità<select name="unitaId"><Opzioni vuota="—" voci={opzUnita} /></select></label>
              <label>Tipo<select name="tipo"><Opzioni voci={[["ordinaria", "Ordinaria"], ["straordinaria", "Straordinaria"], ["conguaglio", "Conguaglio"]]} /></select></label>
              <label className="full">Descrizione<input name="descrizione" required placeholder="Rata preventivo 2027" /></label>
              <label>Importo di ogni rata (€)<input inputMode="decimal" autoComplete="off" name="importo" required /></label>
              <label>Prima scadenza<input type="date" name="scadenza" required /></label>
              <label>Numero di rate<input inputMode="decimal" autoComplete="off" name="numero" defaultValue={numIt(1)} /></label>
              <label>Ogni quanti mesi<input inputMode="decimal" autoComplete="off" name="ogniMesi" defaultValue={numIt(3)} /></label>
              <label>Quota a carico inquilino (€, informativa)<input inputMode="decimal" autoComplete="off" name="quotaInquilino" /></label>
              <label>IBAN<input name="iban" defaultValue={attuale?.iban ?? ""} /></label>
              <div className="act"><Invia>Aggiungi</Invia></div>
            </form>
          </Aggiungi>
        </Card>

        <Card titolo="Documenti e comunicazioni">
          <ElencoDocumenti p={p} lista={`documenti:${id}`} ritorno={ritorno} docs={p.documenti.filter((d) => d.condominioId === id)} oggi={oggi} />
          <CaricaDocumento ritorno={ritorno} collega={{ condominioId: id }} label="Carica riparto, verbale o comunicazione" />
        </Card>
      </div>
    </>
  );
}
