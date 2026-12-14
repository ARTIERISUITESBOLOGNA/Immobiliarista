import Link from "next/link";
import { contesto } from "@/lib/contesto";
import { cashFlow, filtraPerSoggetto, quotaImmobile, scadenzeTra, statoAl, valoreRiferimento, rendimento } from "@/lib/calcoli";
import { aggiungiGiorni, aggiungiMesi } from "@/lib/date";
import { euro, data } from "@/lib/formato";
import { Card, DataBox, Kpi, Testata, Vuoto, Tag } from "@/components/ui";
import { SceltaTitolare } from "@/components/SceltaTitolare";
import { Barre } from "@/components/Barre";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const { p, oggi, titolare } = await contesto();
  const mese = oggi.slice(0, 7);
  const immobili = p.immobili.filter((i) => !i.archiviatoIl && quotaImmobile(p, i.id, titolare, oggi) > 0);

  const tutte = filtraPerSoggetto(p, scadenzeTra(p, aggiungiGiorni(oggi, -365), aggiungiGiorni(oggi, 30)), titolare, oggi);
  const ritardo = tutte.filter((s) => !s.fatta && s.data < oggi);
  const prossime = tutte.filter((s) => !s.fatta && s.data >= oggi);

  const cf = cashFlow(p, mese, aggiungiMesi(`${mese}-01`, 11).slice(0, 7), titolare);
  const corrente = cf[0];
  const anno = cf.reduce((s, m) => ({ e: s.e + m.entratePreviste, u: s.u + m.uscitePreviste }), { e: 0, u: 0 });

  const valore = immobili.reduce((s, i) => s + (valoreRiferimento(p, i.id)?.valore ?? 0) * quotaImmobile(p, i.id, titolare, oggi), 0);
  const sfitti = immobili.filter((i) => statoAl(p, i.id, oggi)?.stato === "sfitto");
  const daConfermare = p.documenti.filter((d) => d.statoEstrazione === "da_confermare");
  const daAbbinare = p.righe.filter((r) => !r.abbinamentoConfermato);
  const rend = immobili.map((i) => ({ i, r: rendimento(p, i.id, oggi, titolare) })).filter((x) => x.r.suValore != null && x.r.entrate > 0);

  return (
    <>
      <Testata titolo="Dashboard" sotto={`Situazione al ${data(oggi)} · ${immobili.length} immobili`} azioni={<SceltaTitolare soggetti={p.soggetti} attuale={titolare} />} />
      <div className="grid kpis">
        <Kpi l="Entrate previste nel mese" v={euro(corrente?.entratePreviste ?? 0)} href="/cashflow" />
        <Kpi l="Uscite previste nel mese" v={euro(corrente?.uscitePreviste ?? 0)} href="/cashflow" />
        <Kpi l="Netto previsto 12 mesi" v={euro(anno.e - anno.u)} href="/cashflow" />
        <Kpi l="Scadenze in ritardo" v={ritardo.length} alert={ritardo.length > 0} href="/scadenze?vista=ritardo" />
        <Kpi l="Da confermare" v={daConfermare.length + daAbbinare.length} alert={daConfermare.length + daAbbinare.length > 0} href="/comunicazioni" />
        <Kpi l="Valore stimato (quota)" v={euro(valore)} href="/immobili" />
      </div>

      <div className="grid two">
        <Card titolo="Scadenze" azioni={<Link className="link" href="/scadenze">Scadenzario completo</Link>}>
          {ritardo.length > 0 && <h3 className="pill-m" style={{ margin: "4px 0 6px" }}>In ritardo</h3>}
          {ritardo.slice(0, 8).map((s) => (
            <RigaScadenza key={s.chiave} s={s} late />
          ))}
          <h3 style={{ margin: "14px 0 6px" }}>Prossimi 30 giorni</h3>
          {prossime.length ? prossime.slice(0, 10).map((s) => <RigaScadenza key={s.chiave} s={s} />) : <Vuoto>Nessuna scadenza.</Vuoto>}
        </Card>
        <div className="grid" style={{ alignContent: "start" }}>
          <Card titolo="Cash flow previsto, 12 mesi" azioni={<Link className="link" href="/cashflow">Dettaglio</Link>}>
            <Barre mesi={cf.map((m) => ({ mese: m.mese, entrate: m.entratePreviste, uscite: m.uscitePreviste }))} />
          </Card>
          <Card titolo="Da fare">
            {daConfermare.map((d) => (
              <div className="row" key={d.id} style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
                <div>
                  <Link href={`/documenti/${d.id}`}>{d.nomeFile}</Link>
                  <div className="sub">Dati estratti da confermare</div>
                </div>
                <Tag tono="w">Da confermare</Tag>
              </div>
            ))}
            {daAbbinare.length > 0 && (
              <div className="row" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
                <div>
                  <Link href="/comunicazioni">{daAbbinare.length} righe di riparto da abbinare</Link>
                  <div className="sub">Conferma a quale tua unità corrispondono</div>
                </div>
                <Tag tono="w">Da verificare</Tag>
              </div>
            )}
            {sfitti.map((i) => (
              <div className="row" key={i.id} style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
                <div>
                  <Link href={`/immobili/${i.id}`}>{i.nome}</Link>
                  <div className="sub">Sfitto dal {data(statoAl(p, i.id, oggi)?.dal)}</div>
                </div>
                <Tag tono="m">Sfitto</Tag>
              </div>
            ))}
            {!daConfermare.length && !daAbbinare.length && !sfitti.length && <Vuoto>Niente in sospeso.</Vuoto>}
          </Card>
          {rend.length > 0 && (
            <Card titolo="Rendimento netto stimato">
              <table>
                <thead><tr><th>Immobile</th><th className="n">Netto 12 mesi</th><th className="n">su valore</th></tr></thead>
                <tbody>
                  {rend.sort((a, b) => (b.r.suValore ?? 0) - (a.r.suValore ?? 0)).slice(0, 6).map(({ i, r }) => (
                    <tr key={i.id}><td><Link href={`/immobili/${i.id}`}>{i.nome}</Link></td><td className="n">{euro(r.netto)}</td><td className="n">{r.suValore!.toFixed(1).replace(".", ",")}%</td></tr>
                  ))}
                </tbody>
              </table>
              <p className="note">Canoni dei prossimi 12 mesi (affitti brevi: anno precedente) meno condominio e IMU, sul valore di riferimento.</p>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function RigaScadenza({ s, late }: { s: import("@/lib/calcoli").Scadenza; late?: boolean }) {
  return (
    <div className="row">
      <DataBox d={s.data} late={late} />
      <div>
        {s.link ? <Link href={s.link}>{s.titolo}</Link> : s.titolo}
        <div className="sub">{s.categoria}</div>
      </div>
      <div className="amt">{s.importo != null ? (s.entrata ? "+" : "−") + euro(s.importo) : ""}</div>
    </div>
  );
}
