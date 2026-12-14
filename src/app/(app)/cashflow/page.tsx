import Link from "next/link";
import { contesto } from "@/lib/contesto";
import { cashFlow } from "@/lib/calcoli";
import { aggiungiMesi } from "@/lib/date";
import { euro, nomeMese } from "@/lib/formato";
import { Card, Kpi, Testata } from "@/components/ui";
import { SceltaTitolare } from "@/components/SceltaTitolare";
import { Barre } from "@/components/Barre";

export const metadata = { title: "Cash flow" };

export default async function CashFlow({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { p, oggi, titolare } = await contesto();
  const vista = sp.vista ?? "prossimi";
  const meseOggi = oggi.slice(0, 7);
  const [da, a] =
    vista === "passati" ? [aggiungiMesi(`${meseOggi}-01`, -12).slice(0, 7), aggiungiMesi(`${meseOggi}-01`, -1).slice(0, 7)]
    : /^\d{4}$/.test(vista) ? [`${vista}-01`, `${vista}-12`]
    : [meseOggi, aggiungiMesi(`${meseOggi}-01`, 11).slice(0, 7)];
  const cf = cashFlow(p, da, a, titolare);
  const tot = cf.reduce((s, m) => ({ e: s.e + m.entratePreviste, u: s.u + m.uscitePreviste, er: s.er + m.entrateRegistrate, ur: s.ur + m.usciteRegistrate }), { e: 0, u: 0, er: 0, ur: 0 });
  const voci = [...new Set(cf.flatMap((m) => m.dettaglio.map((d) => `${d.entrata ? "+" : "-"}${d.voce}`)))].sort();
  const anno = Number(oggi.slice(0, 4));

  return (
    <>
      <Testata titolo="Cash flow" sotto="Previsto da contratti, prenotazioni, rate, IMU, mutui e scadenze; registrato da incassi e pagamenti segnati" azioni={<SceltaTitolare soggetti={p.soggetti} attuale={titolare} />} />
      <div className="filters">
        {[["prossimi", "Prossimi 12 mesi"], ["passati", "Ultimi 12 mesi"], [String(anno - 1), String(anno - 1)], [String(anno), String(anno)], [String(anno + 1), String(anno + 1)]].map(([v, l]) => (
          <Link key={v} href={`?vista=${v}`} className={vista === v ? "on" : ""}>{l}</Link>
        ))}
      </div>
      <div className="grid kpis">
        <Kpi l="Entrate previste" v={euro(tot.e)} />
        <Kpi l="Uscite previste" v={euro(tot.u)} />
        <Kpi l="Netto previsto" v={euro(tot.e - tot.u)} alert={tot.e - tot.u < 0} />
        <Kpi l="Incassi registrati" v={euro(tot.er)} />
      </div>
      <Card titolo="Andamento" className="mt">
        <Barre mesi={cf.map((m) => ({ mese: m.mese, entrate: m.entratePreviste, uscite: m.uscitePreviste }))} />
      </Card>
      <Card titolo="Dettaglio per mese" className="mt">
        <div className="scroll">
          <table>
            <thead>
              <tr><th>Voce</th>{cf.map((m) => <th key={m.mese} className="n">{nomeMese(m.mese).slice(0, 3)} {m.mese.slice(2, 4)}</th>)}<th className="n">Totale</th></tr>
            </thead>
            <tbody>
              {voci.map((v) => {
                const entrata = v.startsWith("+");
                const nome = v.slice(1);
                const val = cf.map((m) => m.dettaglio.filter((d) => d.voce === nome && d.entrata === entrata).reduce((s, d) => s + d.importo, 0));
                return (
                  <tr key={v}>
                    <td>{entrata ? "" : "− "}{nome}</td>
                    {val.map((x, i) => <td key={i} className="n">{x ? euro(entrata ? x : -x) : ""}</td>)}
                    <td className="n"><b>{euro((entrata ? 1 : -1) * val.reduce((s, x) => s + x, 0))}</b></td>
                  </tr>
                );
              })}
              <tr style={{ fontWeight: 700 }}>
                <td>Netto previsto</td>
                {cf.map((m) => <td key={m.mese} className={`n ${m.entratePreviste - m.uscitePreviste < 0 ? "pill-m" : ""}`}>{euro(m.entratePreviste - m.uscitePreviste)}</td>)}
                <td className="n">{euro(tot.e - tot.u)}</td>
              </tr>
              <tr className="muted">
                <td>Registrato (entrate − uscite)</td>
                {cf.map((m) => <td key={m.mese} className="n">{m.entrateRegistrate || m.usciteRegistrate ? euro(m.entrateRegistrate - m.usciteRegistrate) : ""}</td>)}
                <td className="n">{euro(tot.er - tot.ur)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="note">Con un titolare selezionato gli importi sono per la sua quota. La cedolare secca e le imposte sui redditi non sono incluse (vedi Fisco). Il collegamento al conto bancario è previsto in una fase successiva.</p>
      </Card>
    </>
  );
}
