import { catastoAl, quoteAl, unitaDi } from "@/lib/calcoli";
import { validaAl } from "@/lib/date";
import { euro, data, et } from "@/lib/formato";
import { Aggiungi, Card, Tag } from "@/components/ui";
import { CampiCatasto, CampiQuote, Ritorno } from "@/components/campi";
import { Invia } from "@/components/Invia";
import { cambiaTitolarita, modificaUnita, nuovaUnita, nuovaVersioneCatasto } from "../../../azioni/immobili";
import { impostazioneOrdine, ordina } from "@/lib/ordinamento";
import type { PropsScheda } from "./tipi";

type Unita = PropsScheda["ctx"]["p"]["unita"][number];

/** Nome, scala e interno di un'unità: usato nella panoramica e nella scheda catasto. */
export function ModuloUnita({ u, ritorno }: { u: Unita; ritorno: string }) {
  return (
    <form action={modificaUnita} className="form">
      <Ritorno a={ritorno} />
      <input type="hidden" name="id" value={u.id} />
      <label>Nome<input name="etichetta" required defaultValue={u.etichetta} /></label>
      <label>Scala<input name="scala" defaultValue={u.scala ?? ""} /></label>
      <label>Interno<input name="interno" defaultValue={u.interno ?? ""} /></label>
      <div className="act"><Invia>Salva</Invia></div>
    </form>
  );
}

export function Catasto({ ctx: { p, oggi }, imm, al, ritorno }: PropsScheda) {
  const ord = impostazioneOrdine(p, `unita:${imm.id}`);
  const unita = ordina(unitaDi(p, imm.id).map((u) => ({ ...u, alfa: u.etichetta })), ord.modo, ord.ordine);
  return (
    <div className="grid">
      {unita.map((u) => {
        const versioni = p.catasto.filter((v) => v.unitaId === u.id).sort((a, b) => b.dal.localeCompare(a.dal));
        const attuale = catastoAl(p, u.id, al);
        const quote = p.quote.filter((q) => q.unitaId === u.id);
        const date = [...new Set(quote.map((q) => q.dal))].sort().reverse();
        return (
          <Card key={u.id} titolo={`${u.etichetta}${u.scala ? ` · scala ${u.scala}` : ""}${u.interno ? ` · int. ${u.interno}` : ""}`}>
            <h3>Dati catastali</h3>
            <div className="scroll">
              <table className="stack">
                <thead><tr><th>Validità</th><th>Identificativi</th><th>Categoria</th><th>Consistenza</th><th className="n">Rendita</th><th>Causale</th></tr></thead>
                <tbody>
                  {versioni.map((v) => (
                    <tr key={v.id} style={v.id === attuale?.id ? { fontWeight: 600 } : { color: "var(--soft)" }}>
                      <td>dal {data(v.dal)}{v.al ? ` al ${data(v.al)}` : ""} {v.id === attuale?.id && <Tag tono="o">{al === oggi ? "attuale" : "alla data"}</Tag>}</td>
                      <td>{v.comuneCatastale ?? ""} {v.sezione ? `sez. ${v.sezione} ` : ""}fg. {v.foglio ?? "–"} part. {v.particella ?? "–"} sub. {v.subalterno ?? "–"}</td>
                      <td>{v.categoria}{v.classe ? ` cl. ${v.classe}` : ""}</td>
                      <td>{v.consistenza ?? "–"}{v.superficieCatastale ? ` · ${v.superficieCatastale} m²` : ""}</td>
                      <td className="n">{euro(v.rendita)}</td>
                      <td>{v.causale ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Aggiungi label="Variazione catastale o correzione">
              <form action={nuovaVersioneCatasto} className="form">
                <Ritorno a={ritorno} />
                <input type="hidden" name="unitaId" value={u.id} />
                <label>Valida dal*<input type="date" name="dal" required defaultValue={oggi} /></label>
                <label className="full">Causale<input name="causale" placeholder="es. DOCFA per frazionamento, rettifica rendita" /></label>
                <CampiCatasto v={versioni[0]} />
                <div className="act"><Invia>Registra</Invia></div>
                <p className="note full">Con una data nuova la versione attuale si chiude il giorno prima. Con la stessa data di inizio della versione attuale si corregge un errore.</p>
              </form>
            </Aggiungi>

            <h3 className="mt">Titolarità</h3>
            {date.map((d) => {
              const qs = quote.filter((q) => q.dal === d);
              const attiva = qs.some((q) => validaAl(q, al));
              return (
                <div key={d} className="ev" style={attiva ? {} : { color: "var(--soft)" }}>
                  <b>dal {data(d)}{qs[0].al ? ` al ${data(qs[0].al)}` : ""}</b> {attiva && <Tag tono="o">{al === oggi ? "attuale" : "alla data"}</Tag>}
                  {qs[0].causale && <span className="sub"> · {qs[0].causale}</span>}
                  <div>{qs.map((q) => `${p.soggetti.find((s) => s.id === q.soggettoId)?.nome} ${q.percentuale}% ${et(q.diritto).toLowerCase()}${q.abitazionePrincipale ? " · abitazione principale" : ""}`).join(" · ")}</div>
                </div>
              );
            })}
            <Aggiungi label="Nuova situazione di titolarità (compravendita, donazione, successione…)">
              <form action={cambiaTitolarita} className="form">
                <Ritorno a={ritorno} />
                <input type="hidden" name="unitaId" value={u.id} />
                <label>Dal*<input type="date" name="dal" required defaultValue={oggi} /></label>
                <label className="full">Causale<input name="causale" placeholder="es. Successione, donazione, acquisto quota" /></label>
                <CampiQuote soggetti={p.soggetti} valori={quoteAl(p, u.id, oggi)} />
                <div className="act"><Invia>Registra</Invia></div>
                <p className="note full">Indica la situazione completa dopo il cambiamento. Quella precedente resta nello storico.</p>
              </form>
            </Aggiungi>
            <Aggiungi label="Modifica nome, scala, interno dell'unità">
              <ModuloUnita u={u} ritorno={ritorno} />
            </Aggiungi>
          </Card>
        );
      })}
      <Aggiungi label="Aggiungi un'unità (box, cantina, pertinenza…)">
        <form action={nuovaUnita} className="form">
          <Ritorno a={ritorno} />
          <input type="hidden" name="immobileId" value={imm.id} />
          <label>Nome*<input name="etichetta" required placeholder="Box auto" /></label>
          <label>Scala<input name="scala" /></label>
          <label>Interno<input name="interno" /></label>
          <label>Dal*<input type="date" name="dal" required defaultValue={oggi} /></label>
          <CampiCatasto />
          <CampiQuote soggetti={p.soggetti} valori={unita[0] ? quoteAl(p, unita[0].id, oggi) : undefined} />
          <div className="act"><Invia>Aggiungi unità</Invia></div>
        </form>
      </Aggiungi>
    </div>
  );
}
