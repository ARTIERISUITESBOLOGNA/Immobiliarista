import Link from "next/link";
import { contesto } from "@/lib/contesto";
import { filtraPerSoggetto, scadenzeTra, type Scadenza } from "@/lib/calcoli";
import { aggiungiGiorni } from "@/lib/date";
import { euro, data, numIt } from "@/lib/formato";
import { Ritorno } from "@/components/campi";
import { Aggiungi, Card, DataBox, Messaggio, Testata, Vuoto, Opzioni } from "@/components/ui";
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
  const immobili: [string, string][] = p.immobili.map((i) => [i.id, i.nome]);
  const rp = { oggi, immobili, manuali: p.scadenze, ritorno: `/scadenze${q({})}` };

  return (
    <>
      <Testata titolo="Scadenzario" sotto="Calcolato da contratti, rate, garanzie, documenti, imposte e scadenze inserite a mano" azioni={<SceltaTitolare soggetti={p.soggetti} attuale={titolare} />} />
      <Messaggio sp={sp} />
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
          {ritardo.map((s) => <Riga key={s.chiave} s={s} late {...rp} />)}
        </Card>
      )}
      {vista !== "ritardo" && (
        <Card titolo={vista === "tutte" ? "Ultimi 12 mesi e prossimi" : `Prossimi ${giorni} giorni`} className="mt" azioni={<Link className="link" href={q({ giorni: String(giorni + 180) })}>Mostra altri 6 mesi</Link>}>
          {future.length ? future.map((s) => <Riga key={s.chiave} s={s} {...rp} />) : <Vuoto>Nessuna scadenza.</Vuoto>}
        </Card>
      )}
      <Aggiungi label="Nuova scadenza manuale">
        <form action={nuovaScadenza} className="form">
          <Ritorno a={`/scadenze${q({})}`} />
          <CampiScadenza oggi={oggi} immobili={immobili} />
          <div className="act"><Invia>Aggiungi</Invia></div>
        </form>
      </Aggiungi>
    </>
  );
}

type Manuale = { id: string; data: string; titolo: string; categoria: string; importo: number | null; immobileId: string | null; note: string | null };

function CampiScadenza({ v, oggi, immobili }: { v?: Manuale; oggi: string; immobili: [string, string][] }) {
  return (
    <>
      <label>Data<input type="date" name="data" required defaultValue={v?.data ?? oggi} /></label>
      <label className="full">Descrizione<input name="titolo" required defaultValue={v?.titolo ?? ""} /></label>
      <label>Categoria<select name="categoria" defaultValue={v?.categoria ?? "Altro"}><Opzioni voci={CATEGORIE.map((c) => [c, c])} /></select></label>
      <label>Importo (€)<input inputMode="decimal" autoComplete="off" name="importo" defaultValue={numIt(v?.importo)} /></label>
      <label>Immobile<select name="immobileId" defaultValue={v?.immobileId ?? ""}><Opzioni vuota="Nessuno" voci={immobili} /></select></label>
      <label className="full">Note<input name="note" defaultValue={v?.note ?? ""} /></label>
    </>
  );
}

function Riga({ s, late, oggi, immobili, manuali, ritorno }: { s: Scadenza; late?: boolean; oggi: string; immobili: [string, string][]; manuali: Manuale[]; ritorno: string }) {
  const m = s.manuale ? manuali.find((x) => x.id === s.chiave.split(":")[1]) : undefined;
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
        {m && (
          <details className="modifica-scadenza">
            <summary className="btn ghost sm">Modifica</summary>
            <form action={nuovaScadenza} className="form">
              <Ritorno a={ritorno} /><input type="hidden" name="id" value={m.id} />
              <CampiScadenza v={m} oggi={oggi} immobili={immobili} />
              <div className="act"><Invia>Salva</Invia></div>
            </form>
          </details>
        )}
        {s.manuale && (
          <form action={eliminaScadenza}><input type="hidden" name="id" value={s.chiave.split(":")[1]} /><Invia className="btn ghost sm" conferma="Eliminare la scadenza?">Elimina</Invia></form>
        )}
      </div>
    </div>
  );
}
