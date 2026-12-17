import Link from "next/link";
import { contesto } from "@/lib/contesto";
import { amministratoreAl, immobileDiUnita } from "@/lib/calcoli";
import { euro, numIt } from "@/lib/formato";
import { Elenco } from "@/components/Elenco";
import { impostazioneOrdine } from "@/lib/ordinamento";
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
        <Elenco
          imp={impostazioneOrdine(p, "condomini")}
          classe="stack"
          colonne={[{ titolo: "Condominio" }, { titolo: "Unità" }, { titolo: "Amministratore" }, { titolo: `Rate ${anno}`, n: true }, { titolo: "Da fare" }]}
          vuoto={<Vuoto>Nessun condominio.</Vuoto>}
          voci={[...p.condomini].sort((a, b) => a.nome.localeCompare(b.nome)).map((c) => {
            const amm = amministratoreAl(p, c.id, oggi);
            const uc = p.unitaCondominio.filter((x) => x.condominioId === c.id);
            const rate = p.rate.filter((r) => r.condominioId === c.id && r.scadenza.startsWith(anno));
            const scadute = p.rate.filter((r) => r.condominioId === c.id && !r.pagataIl && r.scadenza < oggi).length;
            const esIds = new Set(p.esercizi.filter((e) => e.condominioId === c.id).map((e) => e.id));
            const daAbbinare = p.righe.filter((r) => esIds.has(r.esercizioId) && !r.abbinamentoConfermato).length;
            return {
              id: c.id, alfa: c.nome, seq: c.seq,
              celle: [
                <><Link href={`/condomini/${c.id}`}><b>{c.nome}</b></Link><div className="sub">{c.indirizzo ?? ""}</div></>,
                uc.map((x) => { const imm = immobileDiUnita(p, x.unitaId); return <div key={x.id}>{imm?.nome} {x.millesimi ? `· ${numIt(x.millesimi)}‰` : ""}</div>; }),
                amm?.studio ?? "–",
                euro(rate.reduce((s, r) => s + r.importo, 0)),
                <>{scadute > 0 && <Tag tono="m">{scadute} rate scadute</Tag>} {daAbbinare > 0 && <Tag tono="w">{daAbbinare} righe da abbinare</Tag>}</>,
              ],
              modulo: (
                <form action={salvaCondominio} className="form">
                  <Ritorno a="/condomini" /><input type="hidden" name="id" value={c.id} />
                  <label className="full">Nome<input name="nome" required defaultValue={c.nome} /></label>
                  <label>Indirizzo<input name="indirizzo" defaultValue={c.indirizzo ?? ""} /></label>
                  <label>Codice fiscale<input name="codiceFiscale" defaultValue={c.codiceFiscale ?? ""} /></label>
                  <label className="full">Note<input name="note" defaultValue={c.note ?? ""} /></label>
                  <p className="note full">Amministratore, unità e rate si modificano nella <Link href={`/condomini/${c.id}`}>scheda del condominio</Link>.</p>
                  <div className="act"><Invia>Salva</Invia></div>
                </form>
              ),
            };
          })}
        />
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
          <label>Millesimi<input inputMode="decimal" autoComplete="off" name="millesimi" /></label>
          <div className="act"><Invia>Crea</Invia></div>
        </form>
      </Aggiungi>
    </>
  );
}
