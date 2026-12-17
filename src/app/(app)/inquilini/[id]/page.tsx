import Link from "next/link";
import { notFound } from "next/navigation";
import { contesto } from "@/lib/contesto";
import { canoneAl, contrattoAttivoAl, immobileDiUnita } from "@/lib/calcoli";
import { euro, data, et } from "@/lib/formato";
import { Aggiungi, Card, KV, Messaggio, Tag, Testata, Vuoto } from "@/components/ui";
import { Ritorno } from "@/components/campi";
import { CampiInquilino } from "@/components/campiInquilino";
import { ElencoDocumenti, CaricaDocumento } from "@/components/Documenti";
import { Invia } from "@/components/Invia";
import { aggiungiGaranzia, aggiungiNota, archiviaInquilino, eliminaNota, salvaInquilino } from "../../azioni/locazioni";
import { Elenco } from "@/components/Elenco";
import { CampiGaranzia, CampiNota } from "@/components/campiLocazione";
import { impostazioneOrdine } from "@/lib/ordinamento";

export const metadata = { title: "Inquilino" };

export default async function Inquilino({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { p, oggi } = await contesto();
  const i = p.inquilini.find((x) => x.id === id);
  if (!i) notFound();
  const ritorno = `/inquilini/${id}`;
  const legami = p.contrattiInquilini.filter((ci) => ci.inquilinoId === id).sort((a, b) => b.dal.localeCompare(a.dal));
  const garanzie = p.garanzie.filter((g) => g.inquilinoId === id);
  const note = p.note.filter((n) => n.inquilinoId === id).sort((a, b) => b.data.localeCompare(a.data));
  const docs = p.documenti.filter((d) => d.inquilinoId === id);
  const comunicazioni = p.comunicazioni.filter((c) => c.inquilinoId === id);

  return (
    <>
      <Testata titolo={i.nome} crumb={{ href: "/inquilini", label: "Inquilini" }} sotto={<>{et(i.tipo)}{i.archiviatoIl && <> · archiviato il {data(i.archiviatoIl)}</>}</>} />
      <Messaggio sp={sp} />
      <div className="grid two" style={{ marginTop: 0 }}>
        <div className="grid" style={{ alignContent: "start" }}>
          <Card titolo="Anagrafica">
            <KV voci={[
              [i.tipo === "societa" ? "Partita IVA" : "Codice fiscale", i.partitaIva ?? i.codiceFiscale],
              [i.tipo === "societa" ? "Legale rappresentante" : "Nascita", i.tipo === "societa" ? i.legaleRappresentante : i.nascita],
              ["Residenza / sede", i.residenza],
              ["Email", i.email],
              ["Telefono", i.telefono],
              ["IBAN", i.iban],
            ]} />
            <Aggiungi label="Modifica anagrafica">
              <form action={salvaInquilino} className="form">
                <Ritorno a={ritorno} /><input type="hidden" name="id" value={id} />
                <CampiInquilino v={i} />
                <div className="act"><Invia>Salva</Invia></div>
              </form>
            </Aggiungi>
          </Card>
          <Card titolo="Contratti">
            {legami.length ? legami.map((ci) => {
              const c = p.contratti.find((x) => x.id === ci.contrattoId)!;
              const attivo = contrattoAttivoAl(c, oggi) && !ci.al;
              return (
                <div key={ci.id} className="ev">
                  <Link href={`/contratti/${c.id}`}><b>{immobileDiUnita(p, c.unitaId)?.nome}</b></Link> · {c.tipo} {attivo ? <Tag tono="o">Attivo</Tag> : <Tag>Concluso</Tag>}
                  <div className="sub">{et(ci.ruolo)} dal {data(ci.dal)}{ci.al ? ` al ${data(ci.al)}` : ""} · canone {euro(canoneAl(p, c.id, attivo ? oggi : ci.al ?? c.cessatoIl ?? c.dataFine))}</div>
                </div>
              );
            }) : <Vuoto>Nessun contratto.</Vuoto>}
          </Card>
          <Card titolo="Garanzie">
            <Elenco
              imp={impostazioneOrdine(p, `garanzie-inq:${id}`)}
              vuoto={<Vuoto>Nessuna garanzia. Si aggiungono dalla scheda del contratto.</Vuoto>}
              voci={garanzie.map((g) => ({
                id: g.id, alfa: et(g.tipo), seq: g.seq,
                celle: [
                  <div key="g">
                    <b>{et(g.tipo)}</b> {g.importo ? `· ${euro(g.importo)}` : ""} {g.restituitaIl ? <Tag>Restituita</Tag> : g.scadenza && g.scadenza < oggi ? <Tag tono="m">Scaduta</Tag> : <Tag tono="o">In corso</Tag>}
                    <div className="sub">{[g.descrizione, g.versataIl && `versata ${data(g.versataIl)}`, g.scadenza && `scade ${data(g.scadenza)}`, g.restituitaIl && `restituita ${data(g.restituitaIl)}`].filter(Boolean).join(" · ")}</div>
                  </div>,
                ],
                modulo: (
                  <form action={aggiungiGaranzia} className="form">
                    <Ritorno a={ritorno} /><input type="hidden" name="id" value={g.id} />
                    <CampiGaranzia v={g} persone={[[id, i.nome]]} />
                    <div className="act"><Invia>Salva</Invia></div>
                  </form>
                ),
              }))}
            />
          </Card>
        </div>
        <div className="grid" style={{ alignContent: "start" }}>
          <Card titolo="Note e comunicazioni">
            <form action={aggiungiNota} className="form">
              <Ritorno a={ritorno} /><input type="hidden" name="inquilinoId" value={id} />
              <CampiNota oggi={oggi} />
              <div className="act"><Invia>Aggiungi nota</Invia></div>
            </form>
            <div className="mt">
              <Elenco
                imp={impostazioneOrdine(p, `note:${id}`)}
                voci={note.map((n) => ({
                  id: n.id, alfa: n.testo, seq: n.seq,
                  celle: [
                    <div key="n">
                      <div className="sub">{data(n.data)} · {n.canale}{n.autore ? ` · ${n.autore}` : ""} {n.richiestaIntervento && <Tag tono="w">Intervento</Tag>}</div>
                      <div style={{ whiteSpace: "pre-line" }}>{n.testo}</div>
                    </div>,
                  ],
                  modulo: (
                    <form action={aggiungiNota} className="form">
                      <Ritorno a={ritorno} /><input type="hidden" name="id" value={n.id} />
                      <CampiNota v={n} oggi={oggi} />
                      <div className="act"><Invia>Salva</Invia></div>
                    </form>
                  ),
                  azioni: <form action={eliminaNota} className="inline"><Ritorno a={ritorno} /><input type="hidden" name="id" value={n.id} /><Invia className="link" conferma="Eliminare la nota?">Elimina</Invia></form>,
                }))}
              />
              {comunicazioni.map((c) => (
                <div key={c.id} className="ev"><div className="sub">{data(c.ricevutaIl.toISOString().slice(0, 10))} · {et(c.canale)}</div><div>{c.oggetto}</div></div>
              ))}
              {!note.length && !comunicazioni.length && <Vuoto>Nessuna nota.</Vuoto>}
            </div>
          </Card>
          <Card titolo="Documenti">
            <ElencoDocumenti p={p} lista={`documenti:${id}`} ritorno={ritorno} docs={docs} oggi={oggi} />
            <CaricaDocumento ritorno={ritorno} collega={{ inquilinoId: id }} />
          </Card>
          <form action={archiviaInquilino}>
            <Ritorno a={ritorno} /><input type="hidden" name="id" value={id} />
            {i.archiviatoIl && <input type="hidden" name="riattiva" value="true" />}
            <Invia className="btn ghost">{i.archiviatoIl ? "Riattiva" : "Archivia inquilino"}</Invia>
          </form>
        </div>
      </div>
    </>
  );
}
