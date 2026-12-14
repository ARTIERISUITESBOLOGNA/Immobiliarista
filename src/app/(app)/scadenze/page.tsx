import Link from "next/link";
import { contesto } from "@/lib/contesto";
import { filtraPerSoggetto, scadenzeTra, type Scadenza } from "@/lib/calcoli";
import { aggiungiGiorni } from "@/lib/date";
import { euro, data } from "@/lib/formato";
import { Aggiungi, Card, DataBox, Testata, Vuoto, Opzioni } from "@/components/ui";
import { SceltaTitolare } from "@/components/SceltaTitolare";
import { Invia } from "@/components/Invia";
import { nuovaScadenza, riapri, segnaFatta, eliminaScadenza } from "../azioni/scadenze";

export const metadata = { title: "Scadenzario" };
const CATEGORIE: Scadenza["categoria"][] = ["Canoni", "Condominio", "Fisco", "Locazioni", "Inquilini", "Documenti", "Manutenzioni", "Mutui", "Altro"];

export default async function Scadenze({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { p, oggi, titolare } = await contesto();
  const vista = sp.vista ?? "aperte";
  const cat = sp.cat ?? "";
  const giorni = Number(sp.giorni ?? 180);
  const da = aggiungiGiorni(oggi, -365);
  const a = vista === "ritardo" ? aggiungiGiorni(oggi, -1) : aggiungiGiorni(oggi, giorni);
  let lista = filtraPerSoggetto(p, scadenzeTra(p, da, a), titolare, oggi);
  if (vista !== "tutte") lista = lista.filter((s) => !s.fatta);
  if (cat) lista = lista.filter((s) => s.categoria === cat);
  const ritardo = lista.filter((s) => !s.fatta && s.data < oggi);
  const future = lista.filter((s) => s.data >= oggi || (s.fatta && vista === "tutte"));
  const q = (o: Record<string, string>) => "?" + new URLSearchParams({ vista, cat, giorni: String(giorni), ...o }).toString();

  return (
    <>
      <Testata titolo="Scadenzario" sotto="Calcolato da contratti, rate, garanzie, documenti, imposte e scadenze inserite a mano" azioni={<SceltaTitolare soggetti={p.soggetti} attuale={titolare} />} />
      <div className="filters">
        {[["aperte", "Da fare"], ["ritardo", "In ritardo"], ["tutte", "Tutte, anche fatte"]].map(([v, l]) => (
          <Link key={v} href={q({ vista: v })} className={vista === v ? "on" : ""}>{l}</Link>
        ))}
      </div>
      <div className="filters">
        <Link href={q({ cat: "" })} className={!cat ? "on" : ""}>Tutte le categorie</Link>
        {CATEGORIE.map((c) => (
          <Link key={c} href={q({ cat: c })} className={cat === c ? "on" : ""}>{c}</Link>
        ))}
      </div>
      {ritardo.length > 0 && (
        <Card titolo={`In ritardo (${ritardo.length})`} className="mt">
          {ritardo.map((s) => <Riga key={s.chiave} s={s} late oggi={oggi} />)}
        </Card>
      )}
      {vista !== "ritardo" && (
        <Card titolo={vista === "tutte" ? "Ultimi 12 mesi e prossimi" : `Prossimi ${giorni} giorni`} className="mt" azioni={<Link className="link" href={q({ giorni: String(giorni + 180) })}>Mostra altri 6 mesi</Link>}>
          {future.length ? future.map((s) => <Riga key={s.chiave} s={s} oggi={oggi} />) : <Vuoto>Nessuna scadenza.</Vuoto>}
        </Card>
      )}
      <Aggiungi label="Nuova scadenza manuale">
        <form action={nuovaScadenza} className="form">
          <label>Data<input type="date" name="data" required defaultValue={oggi} /></label>
          <label className="full">Descrizione<input name="titolo" required /></label>
          <label>Categoria<select name="categoria"><Opzioni voci={CATEGORIE.map((c) => [c, c])} /></select></label>
          <label>Importo (€)<input type="number" step="0.01" name="importo" /></label>
          <label>Immobile<select name="immobileId"><Opzioni vuota="Nessuno" voci={p.immobili.map((i) => [i.id, i.nome])} /></select></label>
          <div className="act"><Invia>Aggiungi</Invia></div>
        </form>
      </Aggiungi>
    </>
  );
}

function Riga({ s, late, oggi }: { s: Scadenza; late?: boolean; oggi: string }) {
  return (
    <div className="row" style={{ gridTemplateColumns: "64px minmax(0,1fr) auto auto" }}>
      <DataBox d={s.data} late={late} />
      <div>
        {s.link ? <Link href={s.link}>{s.titolo}</Link> : s.titolo}
        <div className="sub">{s.categoria}{s.fatta ? " · fatta" : ""}{late ? ` · scaduta il ${data(s.data)}` : ""}</div>
      </div>
      <div className="amt">{s.importo != null ? (s.entrata ? "+" : "−") + euro(s.importo) : ""}</div>
      <div className="actions">
        {s.fatta ? (
          <form action={riapri}><input type="hidden" name="chiave" value={s.chiave} /><Invia className="btn ghost sm">Riapri</Invia></form>
        ) : (
          <form action={segnaFatta}>
            <input type="hidden" name="chiave" value={s.chiave} />
            <input type="hidden" name="data" value={s.data < oggi ? oggi : s.data} />
            <Invia className="btn sm">{s.categoria === "Canoni" ? "Incassato" : s.categoria === "Condominio" ? "Pagata" : "Fatta"}</Invia>
          </form>
        )}
        {s.manuale && (
          <form action={eliminaScadenza}><input type="hidden" name="id" value={s.chiave.split(":")[1]} /><Invia className="btn ghost sm" conferma="Eliminare la scadenza?">Elimina</Invia></form>
        )}
      </div>
    </div>
  );
}
