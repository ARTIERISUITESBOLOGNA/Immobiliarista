import Link from "next/link";
import { notFound } from "next/navigation";
import { contesto } from "@/lib/contesto";
import { canoneAl, canoniMese, contrattoAttivoAl, immobileDiUnita, inizioPossessoUnita, inquiliniDiContratto, scadenzeTra } from "@/lib/calcoli";
import { aggiungiMesi, mesi, giornoNelMese } from "@/lib/date";
import { euro, data, et, nomeMese, numIt } from "@/lib/formato";
import { Aggiungi, Card, KV, Messaggio, Opzioni, Tag, Testata, Vuoto } from "@/components/ui";
import { Ritorno } from "@/components/campi";
import { CampiContratto } from "@/components/campiContratto";
import { ElencoDocumenti, CaricaDocumento } from "@/components/Documenti";
import { Invia } from "@/components/Invia";
import { Elenco } from "@/components/Elenco";
import { CampiGaranzia, CampiPrenotazione } from "@/components/campiLocazione";
import { impostazioneOrdine } from "@/lib/ordinamento";
import {
  aggiungiGaranzia, aggiungiPersonaContratto, aggiungiPrenotazione, cessaContratto, chiudiPersonaContratto, eliminaPrenotazione,
  modificaContratto, nuovoCanone, restituisciGaranzia, riattivaContratto,
} from "../../azioni/locazioni";
import { registraIncasso, riapri } from "../../azioni/scadenze";
import { fineContratto, statoRinnovo, type Tappa } from "@/lib/rinnovi";
import { preparaLettera } from "@/lib/lettere/disdetta";
import type { Portafoglio } from "@/lib/portafoglio";

export const metadata = { title: "Contratto" };

const RUOLI: [string, string][] = [["conduttore", "Conduttore"], ["co_conduttore", "Co-conduttore"], ["garante", "Garante"], ["occupante", "Occupante"]];

export default async function Contratto({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { p, oggi } = await contesto();
  const c = p.contratti.find((x) => x.id === id);
  if (!c) notFound();
  const imm = immobileDiUnita(p, c.unitaId);
  const ritorno = `/contratti/${id}`;
  const attivo = contrattoAttivoAl(c, oggi);
  const persone = inquiliniDiContratto(p, id).sort((a, b) => a.dal.localeCompare(b.dal));
  const canoni = p.canoni.filter((v) => v.contrattoId === id).sort((a, b) => b.dal.localeCompare(a.dal));
  const garanzie = p.garanzie.filter((g) => g.contrattoId === id);
  const fine = fineContratto(c);
  const ultimoMese = (fine < oggi ? fine : oggi).slice(0, 7);
  const possesso = inizioPossessoUnita(p, c.unitaId);
  const primoMese = [c.dataInizio.slice(0, 7), aggiungiMesi(`${ultimoMese}-01`, -11).slice(0, 7), possesso?.slice(0, 7) ?? ""].sort().at(-1)!;
  const mesiIncasso = c.profilo === "breve" ? [] : mesi(primoMese, ultimoMese).reverse();
  const prossime = scadenzeTra(p, oggi, aggiungiMesi(oggi, 18)).filter((s) => s.link === ritorno && s.categoria !== "Canoni");
  const pren = p.prenotazioni.filter((b) => b.unitaId === c.unitaId).sort((a, b) => b.arrivo.localeCompare(a.arrivo));
  const hid = <input type="hidden" name="contrattoId" value={id} />;
  const opzPersone: [string, string][] = [...new Map(persone.map((x) => [x.inquilinoId, x.inquilino.nome])).entries()];

  return (
    <>
      <Testata
        titolo={`${c.tipo} · ${imm?.nome ?? ""}`}
        crumb={{ href: "/contratti", label: "Contratti" }}
        sotto={<>{et(c.profilo)} · {attivo ? <Tag tono="o">Attivo</Tag> : c.dataInizio > oggi ? <Tag tono="w">Futuro</Tag> : <Tag>Concluso</Tag>} · <Link href={`/immobili/${imm?.id}?tab=locazioni`}>Vai all&apos;immobile</Link></>}
      />
      <Messaggio sp={sp} />
      <div className="grid">
        <Card titolo="Condizioni">
          <KV voci={[
            ["Periodo", `${data(c.dataInizio)}${c.profilo === "breve" ? "" : ` – ${data(c.dataFine)}`}`],
            ["Cessato il", c.cessatoIl ? data(c.cessatoIl) : "–"],
            ["Canone attuale", c.profilo === "breve" ? "a prenotazione" : euro(canoneAl(p, id, attivo ? oggi : fine))],
            ["Regime", `${et(c.regime)}${c.regime === "cedolare" && c.aliquotaCedolare ? ` ${c.aliquotaCedolare}%` : ""}`],
            ["ISTAT", c.istat ? `${c.istatPercentuale ?? 75}%` : "No"],
            ["Pagamento", `entro il giorno ${c.giornoPagamento}`],
            ["Registrazione", [c.estremiRegistrazione, c.dataRegistrazione && data(c.dataRegistrazione)].filter(Boolean).join(" · ") || "–"],
            ["CIN", c.cin],
          ]} />
          {c.note && <p className="note">{c.note}</p>}
          {prossime.length > 0 && (
            <>
              <h3 className="mt">Prossimi adempimenti</h3>
              {prossime.map((s) => <div key={s.chiave} className="sub">{data(s.data)} · {s.titolo}{s.importo ? ` · ${euro(s.importo)}` : ""}</div>)}
            </>
          )}
        </Card>

        {c.profilo !== "breve" && <RinnovoDisdetta p={p} c={c} oggi={oggi} />}

        <Card titolo="Persone">
          <Elenco
            imp={impostazioneOrdine(p, `persone:${id}`)}
            colonne={[{ titolo: "Nome" }, { titolo: "Ruolo" }, { titolo: "Periodo" }]}
            voci={persone.map((x) => ({
              id: x.id, alfa: x.inquilino.nome, seq: x.seq,
              stile: x.al && x.al < oggi ? { color: "var(--soft)" } : undefined,
              celle: [<Link key="n" href={`/inquilini/${x.inquilinoId}`}>{x.inquilino.nome}</Link>, et(x.ruolo), `dal ${data(x.dal)}${x.al ? ` al ${data(x.al)}` : ""}`],
              modulo: (
                <form action={aggiungiPersonaContratto} className="form">
                  <Ritorno a={ritorno} /><input type="hidden" name="id" value={x.id} />
                  <label>Ruolo di {x.inquilino.nome}<select name="ruolo" defaultValue={x.ruolo}><Opzioni voci={RUOLI} /></select></label>
                  <label>Dal<input type="date" name="dal" required defaultValue={x.dal} /></label>
                  <label>Al (vuoto se ancora presente)<input type="date" name="al" defaultValue={x.al ?? ""} /></label>
                  <div className="act"><Invia>Salva</Invia></div>
                </form>
              ),
              azioni: !x.al && (
                <details>
                  <summary className="link" style={{ cursor: "pointer" }}>Registra uscita</summary>
                  <form action={chiudiPersonaContratto} className="actions">
                    <Ritorno a={ritorno} /><input type="hidden" name="id" value={x.id} />
                    <input type="date" name="al" defaultValue={oggi} required style={{ width: "auto" }} />
                    <Invia className="btn sm">Conferma</Invia>
                  </form>
                </details>
              ),
            }))}
          />
          <Aggiungi label="Aggiungi conduttore, garante o occupante">
            <form action={aggiungiPersonaContratto} className="form">
              <Ritorno a={ritorno} />{hid}
              <label>Persona esistente<select name="inquilinoId"><Opzioni vuota="—" voci={p.inquilini.map((i) => [i.id, i.nome])} /></select></label>
              <label>oppure nuova (nome)<input name="nuovoNome" /></label>
              <label>Ruolo<select name="ruolo"><Opzioni voci={[["co_conduttore", "Co-conduttore"], ["conduttore", "Conduttore"], ["garante", "Garante"], ["occupante", "Occupante"]]} /></select></label>
              <label>Dal<input type="date" name="dal" required defaultValue={oggi} /></label>
              <div className="act"><Invia>Aggiungi</Invia></div>
            </form>
          </Aggiungi>
        </Card>

        {c.profilo !== "breve" && (
          <Card titolo="Canone">
            <table>
              <thead><tr><th>Validità</th><th>Causale</th><th className="n">Mensile</th></tr></thead>
              <tbody>
                {canoni.map((v) => (
                  <tr key={v.id}><td>dal {data(v.dal)}{v.al ? ` al ${data(v.al)}` : ""}</td><td>{et(v.causale)}</td><td className="n">{euro(v.importoMensile)}</td></tr>
                ))}
              </tbody>
            </table>
            <Aggiungi label="Nuovo canone (ISTAT, rinegoziazione, riduzione…)">
              <form action={nuovoCanone} className="form">
                <Ritorno a={ritorno} />{hid}
                <label>Dal<input type="date" name="dal" required defaultValue={oggi} /></label>
                <label>Importo mensile (€)<input inputMode="decimal" autoComplete="off" name="importo" required /></label>
                <label>Causale<select name="causale"><Opzioni voci={[["istat", "Aggiornamento ISTAT"], ["rinegoziazione", "Rinegoziazione"], ["riduzione", "Riduzione"], ["altro", "Altro"], ["iniziale", "Canone iniziale (correzione)"]]} /></select></label>
                <div className="act"><Invia>Registra</Invia></div>
              </form>
            </Aggiungi>
          </Card>
        )}

        {mesiIncasso.length > 0 && (
          <Card titolo="Incassi, ultimi 12 mesi">
            <table>
              <thead><tr><th>Mese</th><th className="n">Atteso</th><th>Incasso</th><th></th></tr></thead>
              <tbody>
                {mesiIncasso.map((m) => {
                  const atteso = canoniMese(p, c, m);
                  const mov = p.movimenti.filter((x) => x.origineTipo === "canone" && x.origineId === id && x.competenza === m);
                  const scaduto = giornoNelMese(m, c.giornoPagamento) < oggi;
                  return (
                    <tr key={m}>
                      <td>{nomeMese(m)}</td>
                      <td className="n">{euro(atteso)}</td>
                      <td>{mov.length ? <>{euro(mov.reduce((s, x) => s + x.importo, 0))} il {data(mov[0].data)}</> : scaduto ? <Tag tono="m">Non registrato</Tag> : <Tag>In attesa</Tag>}</td>
                      <td className="right">
                        {mov.length ? (
                          <form action={riapri} className="inline"><input type="hidden" name="chiave" value={`canone:${id}:${m}`} /><Invia className="link">Annulla</Invia></form>
                        ) : (
                          <form action={registraIncasso} className="actions" style={{ justifyContent: "flex-end" }}>
                            {hid}<input type="hidden" name="mese" value={m} /><input type="hidden" name="giorno" value={c.giornoPagamento} />
                            <input inputMode="decimal" autoComplete="off" name="importo" defaultValue={numIt(atteso)} aria-label="Importo incassato" style={{ width: 110 }} />
                            <Invia className="btn sm">Incassato</Invia>
                          </form>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        )}

        {c.profilo === "breve" && (
          <Card titolo="Prenotazioni">
            <Elenco
              imp={{ lista: `prenotazioni:${id}`, modo: "predefinito", ordine: [] }}
              senzaOrdine
              colonne={[{ titolo: "Arrivo" }, { titolo: "Partenza" }, { titolo: "Canale" }, { titolo: "Ospite" }, { titolo: "Lordo", n: true }, { titolo: "Commissione", n: true }]}
              vuoto={<Vuoto>Nessuna prenotazione.</Vuoto>}
              voci={pren.slice(0, 40).map((b) => ({
                id: b.id, alfa: b.arrivo, seq: 0,
                celle: [data(b.arrivo), data(b.partenza), b.canale, b.ospite ?? "", euro(b.lordo), euro(b.commissione)],
                modulo: (
                  <form action={aggiungiPrenotazione} className="form">
                    <Ritorno a={ritorno} /><input type="hidden" name="id" value={b.id} />
                    <CampiPrenotazione v={b} />
                    <div className="act"><Invia>Salva</Invia></div>
                  </form>
                ),
                azioni: <form action={eliminaPrenotazione} className="inline"><Ritorno a={ritorno} /><input type="hidden" name="id" value={b.id} /><Invia className="link" conferma="Eliminare la prenotazione?">Elimina</Invia></form>,
              }))}
            />
            <Aggiungi label="Aggiungi prenotazione o riepilogo mensile">
              <form action={aggiungiPrenotazione} className="form">
                <Ritorno a={ritorno} /><input type="hidden" name="unitaId" value={c.unitaId} />
                <CampiPrenotazione />
                <div className="act"><Invia>Aggiungi</Invia></div>
              </form>
            </Aggiungi>
          </Card>
        )}

        <Card titolo="Garanzie">
          <Elenco
            imp={impostazioneOrdine(p, `garanzie:${id}`)}
            colonne={[{ titolo: "Tipo" }, { titolo: "Di" }, { titolo: "Importo", n: true }, { titolo: "Date" }]}
            vuoto={<Vuoto>Nessuna garanzia.</Vuoto>}
            voci={garanzie.map((g) => ({
              id: g.id, alfa: et(g.tipo), seq: g.seq,
              celle: [
                <>{et(g.tipo)}<div className="sub">{g.descrizione ?? ""}</div></>,
                p.inquilini.find((i) => i.id === g.inquilinoId)?.nome ?? "–",
                euro(g.importo),
                <>{g.versataIl && <div>versata {data(g.versataIl)}</div>}{g.scadenza && <div className={g.scadenza < oggi && !g.restituitaIl ? "pill-m" : ""}>scade {data(g.scadenza)}</div>}{g.restituitaIl && <div>restituita {data(g.restituitaIl)}</div>}</>,
              ],
              modulo: (
                <form action={aggiungiGaranzia} className="form">
                  <Ritorno a={ritorno} /><input type="hidden" name="id" value={g.id} />
                  <CampiGaranzia v={g} persone={opzPersone} />
                  <div className="act"><Invia>Salva</Invia></div>
                </form>
              ),
              azioni: !g.restituitaIl && <form action={restituisciGaranzia} className="inline"><Ritorno a={ritorno} /><input type="hidden" name="id" value={g.id} /><Invia className="link">Restituita / chiusa</Invia></form>,
            }))}
          />
          <Aggiungi label="Aggiungi garanzia">
            <form action={aggiungiGaranzia} className="form">
              <Ritorno a={ritorno} />{hid}
              <CampiGaranzia persone={opzPersone} />
              <div className="act"><Invia>Aggiungi</Invia></div>
            </form>
          </Aggiungi>
        </Card>

        <Card titolo="Documenti del contratto">
          <ElencoDocumenti p={p} lista={`documenti:${id}`} ritorno={ritorno} docs={p.documenti.filter((d) => d.contrattoId === id)} oggi={oggi} />
          <CaricaDocumento ritorno={ritorno} collega={{ contrattoId: id, immobileId: imm?.id }} />
        </Card>

        <Card titolo="Modifiche">
          <Aggiungi label="Modifica condizioni">
            <form action={modificaContratto} className="form">
              <Ritorno a={ritorno} /><input type="hidden" name="id" value={id} />
              <CampiContratto v={c} />
              <div className="act"><Invia>Salva</Invia></div>
              <p className="note full">Per cambiare il canone usa &quot;Nuovo canone&quot;, così resta lo storico.</p>
            </form>
          </Aggiungi>
          {c.stato === "attivo" ? (
            <Aggiungi label="Cessa il contratto (disdetta, risoluzione)">
              <form action={cessaContratto} className="form">
                <Ritorno a={ritorno} /><input type="hidden" name="id" value={id} />
                <label>Data di cessazione<input type="date" name="data" required defaultValue={oggi} /></label>
                <label className="chk"><input type="checkbox" name="sfitto" />Aggiungi un periodo &quot;sfitto&quot; dal giorno dopo nei periodi dell&apos;immobile</label>
                <div className="act"><Invia className="btn" conferma="Confermi la cessazione del contratto?">Cessa</Invia></div>
              </form>
            </Aggiungi>
          ) : (
            <form action={riattivaContratto} className="mt"><Ritorno a={ritorno} /><input type="hidden" name="id" value={id} /><Invia className="btn ghost">Annulla la cessazione</Invia></form>
          )}
        </Card>
      </div>
    </>
  );
}

function RinnovoDisdetta({ p, c, oggi }: { p: Portafoglio; c: Portafoglio["contratti"][number]; oggi: string }) {
  const s = statoRinnovo(c, oggi);
  const r = s.regola;
  const lettere: { tipo: "disdetta" | "diniego"; t: Tappa; label: string }[] = [];
  if (s.utile?.tipo === "prima") lettere.push({ tipo: "diniego", t: s.utile, label: `Lettera di diniego di rinnovo (prima scadenza del ${data(s.utile.data)})` });
  const libera = s.libera ?? (s.prossima && s.prossima.tipo !== "prima" ? s.prossima : null);
  if (libera) lettere.push({ tipo: "disdetta", t: libera, label: libera.tipo === "finale" ? `Lettera di cessazione alla scadenza del ${data(libera.data)}` : `Lettera di disdetta per la scadenza del ${data(libera.data)}` });
  const mancanti = lettere.length ? preparaLettera(p, c, oggi, lettere[0].tipo, lettere[0].t).mancanti : [];
  const passato = s.prossima && s.utile && s.prossima.data !== s.utile.data && s.prossima.tipo !== "finale";
  return (
    <Card titolo="Rinnovo e disdetta">
      {c.cessatoIl ? <p className="sub">Contratto cessato il {data(c.cessatoIl)}.</p> : (
        <KV voci={[
          ["Regola", <>{r.descrizione}{r.norma ? <div className="sub">{r.norma}</div> : null}</>],
          ["Preavviso", r.preavvisoMesi ? `${r.preavvisoMesi} mesi${r.corretta ? " (corretto a mano)" : ""}` : "–"],
          ["Prossima scadenza", s.scaduto ? <>{data(c.dataFine)} <Tag tono="m">Scaduto</Tag></> : s.prossima ? <>{data(s.prossima.data)}{s.prossima.stimata ? <span className="sub"> · stimata</span> : null}{s.prossima.tipo === "prima" ? <span className="sub"> · prima scadenza</span> : null}</> : "–"],
          ...(s.utile?.tipo === "prima" ? [["Diniego motivato entro", <>{data(s.utile.entro)}<div className="sub">solo per i motivi di legge</div></>] as [string, React.ReactNode]] : []),
          ...(s.libera ? [[s.libera.tipo === "finale" ? "Comunicazione entro" : "Disdetta libera entro", <>{data(s.libera.entro)}<div className="sub">per la scadenza del {data(s.libera.data)}</div></>] as [string, React.ReactNode]] : []),
        ]} />
      )}
      {passato && <p className="note">Il termine per la scadenza del {data(s.prossima!.data)} è passato: senza accordo diverso il contratto prosegue fino alla scadenza successiva.</p>}
      {r.nota && <p className="note">{r.nota}</p>}
      {!c.cessatoIl && lettere.length > 0 && (
        <>
          <div className="actions mt">
            {lettere.map((l) => <a key={l.tipo} className="btn sm ghost" style={{ textDecoration: "none" }} href={`/contratti/${c.id}/lettera?tipo=${l.tipo}&scadenza=${l.t.data}`} download>{l.label} (Word)</a>)}
          </div>
          <p className="note">Lettera precompilata da rivedere: i dati mancanti sono evidenziati in giallo. Il termine conta dal ricevimento: inviala per PEC o raccomandata A/R in tempo.</p>
          {mancanti.length > 0 && <p className="note">Dati da completare (in Titolari, Inquilini o nel contratto): {mancanti.join("; ")}.</p>}
        </>
      )}
    </Card>
  );
}
