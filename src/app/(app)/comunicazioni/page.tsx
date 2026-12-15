import Link from "next/link";
import { contesto } from "@/lib/contesto";
import { statoLettura } from "@/lib/estrazione";
import { AggiornaAutomatico } from "@/components/AggiornaAutomatico";
import { data, et } from "@/lib/formato";
import { Card, Messaggio, Tag, Testata, Vuoto } from "@/components/ui";
import { Ritorno } from "@/components/campi";
import { Invia } from "@/components/Invia";
import { sincronizzaTutte } from "../azioni/impostazioni";
import { SchemaEstrazione } from "@/lib/estrazione";
import { schema } from "@/db";
import { eq } from "drizzle-orm";

export const metadata = { title: "Da confermare" };

export default async function DaConfermare({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { p, db, ws } = await contesto();
  const daConfermare = p.documenti.filter((d) => d.statoEstrazione === "da_confermare").sort((a, b) => +b.creatoIl - +a.creatoIl);
  const errori = p.documenti.filter((d) => d.statoEstrazione === "errore" || (d.statoEstrazione === "nessuna" && d.comunicazioneId));
  const esDaVerificare = p.esercizi.filter((e) => p.righe.some((r) => r.esercizioId === e.id && !r.abbinamentoConfermato));
  const comunicazioni = [...p.comunicazioni].sort((a, b) => +b.ricevutaIl - +a.ricevutaIl).slice(0, 50);
  const caselle = await db
    .select({ nome: schema.casellePosta.nome, ultimaSync: schema.casellePosta.ultimaSync, ultimoErrore: schema.casellePosta.ultimoErrore })
    .from(schema.casellePosta)
    .where(eq(schema.casellePosta.workspaceId, ws));
  const lettura = await statoLettura();
  const docPerCom = new Map(p.documenti.filter((d) => d.comunicazioneId).map((d) => [d.comunicazioneId!, d]));

  return (
    <>
      <Testata
        titolo="Da confermare"
        sotto="Comunicazioni e documenti letti automaticamente: niente entra nei tuoi dati finché non confermi"
        azioni={
          <form action={sincronizzaTutte}>
            <Ritorno a="/comunicazioni" />
            <Invia>Controlla la posta</Invia>
          </form>
        }
      />
      <Messaggio sp={sp} />
      {!caselle.length && <div className="avviso">Nessuna casella collegata. Aggiungi Gmail o PEC in <Link href="/impostazioni">Impostazioni</Link>, oppure carica i documenti a mano da <Link href="/documenti">Documenti</Link>.</div>}
      {!lettura.ok && <div className="avviso">{lettura.problema} La posta si importa comunque, ma i dati vanno inseriti a mano. Vedi <Link href="/impostazioni">Impostazioni</Link>.</div>}
      <AggiornaAutomatico attivo={p.documenti.some((d) => d.statoEstrazione === "in_corso")} />
      {caselle.map((c) => c.ultimoErrore && <div key={c.nome} className="avviso err">{c.nome}: {c.ultimoErrore}</div>)}

      <div className="grid">
        <Card titolo={`Dati da confermare (${daConfermare.length})`}>
          {daConfermare.length ? daConfermare.map((d) => {
            const est = SchemaEstrazione.safeParse(d.estrazione);
            return (
              <div key={d.id} className="row" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
                <div>
                  <Link href={`/documenti/${d.id}`}><b>{d.nomeFile}</b></Link>
                  <div className="sub">{est.success ? `${et(est.data.tipoDocumento.replace(/_/g, " "))} · ${est.data.riepilogo}` : d.tipo}</div>
                </div>
                <Link className="btn sm" href={`/documenti/${d.id}`} style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Rivedi</Link>
              </div>
            );
          }) : <Vuoto>Niente da confermare.</Vuoto>}
        </Card>

        {esDaVerificare.length > 0 && (
          <Card titolo="Righe di riparto da abbinare">
            {esDaVerificare.map((e) => {
              const c = p.condomini.find((x) => x.id === e.condominioId);
              const n = p.righe.filter((r) => r.esercizioId === e.id && !r.abbinamentoConfermato).length;
              return (
                <div key={e.id} className="row" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
                  <div><Link href={`/condomini/${e.condominioId}#riparti`}><b>{c?.nome}</b></Link><div className="sub">{et(e.tipo)} {e.anno} · {n} righe da verificare</div></div>
                  <Tag tono="w">Da abbinare</Tag>
                </div>
              );
            })}
          </Card>
        )}

        {errori.length > 0 && (
          <Card titolo="Non letti automaticamente">
            {errori.map((d) => (
              <div key={d.id} className="row" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
                <div><Link href={`/documenti/${d.id}`}>{d.nomeFile}</Link><div className="sub">{d.erroreEstrazione ?? "Da leggere"}</div></div>
                <Tag tono="m">Da gestire</Tag>
              </div>
            ))}
          </Card>
        )}

        <Card titolo="Ultime comunicazioni ricevute">
          {comunicazioni.length ? (
            <div className="scroll">
              <table className="stack">
                <thead><tr><th>Data</th><th>Da</th><th>Oggetto</th><th>Collegata a</th><th>Stato</th></tr></thead>
                <tbody>
                  {comunicazioni.map((c) => {
                    const d = docPerCom.get(c.id);
                    return (
                      <tr key={c.id}>
                        <td>{data(c.ricevutaIl.toISOString().slice(0, 10))}</td>
                        <td>{c.mittente}<div className="sub">{et(c.canale)}</div></td>
                        <td>{d ? <Link href={`/documenti/${d.id}`}>{c.oggetto}</Link> : c.oggetto}</td>
                        <td>{c.condominioId ? <Link href={`/condomini/${c.condominioId}`}>{p.condomini.find((x) => x.id === c.condominioId)?.nome}</Link> : c.inquilinoId ? <Link href={`/inquilini/${c.inquilinoId}`}>{p.inquilini.find((x) => x.id === c.inquilinoId)?.nome}</Link> : "–"}</td>
                        <td>{c.stato === "confermata" ? <Tag tono="o">Confermata</Tag> : c.stato === "scartata" ? <Tag>Scartata</Tag> : <Tag tono="w">Nuova</Tag>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <Vuoto>Nessuna comunicazione.</Vuoto>}
          {caselle.length > 0 && <p className="note">{caselle.map((c) => `${c.nome}: ultimo controllo ${c.ultimaSync ? c.ultimaSync.toLocaleString("it-IT") : "mai"}`).join(" · ")}</p>}
        </Card>
      </div>
    </>
  );
}
