import Link from "next/link";
import { contesto } from "@/lib/contesto";
import { amministratoreAl, immobileDiUnita } from "@/lib/calcoli";
import { euro } from "@/lib/formato";
import { Aggiungi, Card, Messaggio, Tag, Testata, Vuoto } from "@/components/ui";
import { Ritorno } from "@/components/campi";
import { Invia } from "@/components/Invia";
import { salvaCondominio } from "../azioni/condomini";

export const metadata = { title: "Condomini" };

export default async function Condomini({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { p, oggi } = await contesto();
  const anno = oggi.slice(0, 4);
  return (
    <>
      <Testata titolo="Condomini" sotto="Amministratori, rate e riparti per voce" azioni={<Link className="btn ghost" href="/importa" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Importa CSV</Link>} />
      <Messaggio sp={sp} />
      <Card>
        {p.condomini.length ? (
          <div className="scroll">
            <table className="stack">
              <thead><tr><th>Condominio</th><th>Unità</th><th>Amministratore</th><th className="n">Rate {anno}</th><th>Da fare</th></tr></thead>
              <tbody>
                {[...p.condomini].sort((a, b) => a.nome.localeCompare(b.nome)).map((c) => {
                  const amm = amministratoreAl(p, c.id, oggi);
                  const uc = p.unitaCondominio.filter((x) => x.condominioId === c.id);
                  const rate = p.rate.filter((r) => r.condominioId === c.id && r.scadenza.startsWith(anno));
                  const scadute = p.rate.filter((r) => r.condominioId === c.id && !r.pagataIl && r.scadenza < oggi).length;
                  const esIds = new Set(p.esercizi.filter((e) => e.condominioId === c.id).map((e) => e.id));
                  const daAbbinare = p.righe.filter((r) => esIds.has(r.esercizioId) && !r.abbinamentoConfermato).length;
                  return (
                    <tr key={c.id}>
                      <td><Link href={`/condomini/${c.id}`}><b>{c.nome}</b></Link><div className="sub">{c.indirizzo ?? ""}</div></td>
                      <td>{uc.map((x) => { const imm = immobileDiUnita(p, x.unitaId); return <div key={x.id}>{imm?.nome} {x.millesimi ? `· ${x.millesimi}‰` : ""}</div>; })}</td>
                      <td>{amm?.studio ?? "–"}</td>
                      <td className="n">{euro(rate.reduce((s, r) => s + r.importo, 0))}</td>
                      <td>{scadute > 0 && <Tag tono="m">{scadute} rate scadute</Tag>} {daAbbinare > 0 && <Tag tono="w">{daAbbinare} righe da abbinare</Tag>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <Vuoto>Nessun condominio.</Vuoto>}
      </Card>
      <Aggiungi label="Nuovo condominio">
        <form action={salvaCondominio} className="form">
          <Ritorno a="/condomini" />
          <label className="full">Nome*<input name="nome" required placeholder="Condominio Via Roma 10" /></label>
          <label>Indirizzo<input name="indirizzo" /></label>
          <label>Codice fiscale<input name="codiceFiscale" /></label>
          <label>Amministratore (studio)<input name="studio" /></label>
          <label>Email<input type="email" name="email" /></label>
          <label>PEC<input type="email" name="pec" /></label>
          <label>Telefono<input name="telefono" /></label>
          <label>IBAN<input name="iban" /></label>
          <label>In carica dal<input type="date" name="dal" defaultValue={oggi} /></label>
          <label>Tua unità<select name="unitaId"><option value="">—</option>{p.unita.map((u) => <option key={u.id} value={u.id}>{immobileDiUnita(p, u.id)?.nome} · {u.etichetta}</option>)}</select></label>
          <label>Millesimi<input type="number" step="0.001" name="millesimi" /></label>
          <div className="act"><Invia>Crea</Invia></div>
        </form>
      </Aggiungi>
    </>
  );
}
