import Link from "next/link";
import { contesto } from "@/lib/contesto";
import { cedolareAnno, imuAnno, immobileDiUnita, redditiAnno } from "@/lib/calcoli";
import { euro, euroC } from "@/lib/formato";
import { Card, Kpi, Tag, Testata, Vuoto } from "@/components/ui";
import { SceltaTitolare } from "@/components/SceltaTitolare";

export const metadata = { title: "Fisco" };

export default async function Fisco({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { p, oggi, titolare } = await contesto();
  const annoOggi = Number(oggi.slice(0, 4));
  const anno = Number(sp.anno ?? annoOggi);
  const imu = imuAnno(p, anno, titolare);
  const ced = cedolareAnno(p, anno, titolare);
  const totImu = imu.reduce((s, r) => s + r.importo, 0);
  const totCed = ced.reduce((s, r) => s + r.imposta, 0);
  const soggetti = titolare ? p.soggetti.filter((s) => s.id === titolare) : p.soggetti;
  const nome = (id: string) => p.soggetti.find((s) => s.id === id)?.nome ?? "?";
  const unitaNome = (uid: string) => `${immobileDiUnita(p, uid)?.nome ?? ""} · ${p.unita.find((u) => u.id === uid)?.etichetta ?? ""}`;

  return (
    <>
      <Testata titolo="Fisco" sotto="Stime di IMU, cedolare secca e redditi da locazione: da verificare con il commercialista" azioni={<SceltaTitolare soggetti={p.soggetti} attuale={titolare} />} />
      <div className="filters">
        {[annoOggi - 1, annoOggi, annoOggi + 1].map((a) => <Link key={a} href={`?anno=${a}`} className={anno === a ? "on" : ""}>{a}</Link>)}
      </div>
      <div className="grid kpis">
        <Kpi l={`IMU ${anno}`} v={euro(totImu)} />
        <Kpi l="Acconto 16 giugno" v={euro(totImu / 2)} />
        <Kpi l="Saldo 16 dicembre" v={euro(totImu / 2)} />
        <Kpi l={`Cedolare secca ${anno} stimata`} v={euro(totCed)} />
      </div>

      <Card titolo={`IMU ${anno} per unità`} className="mt">
        {imu.length ? (
          <div className="scroll">
            <table className="stack">
              <thead><tr><th>Unità</th><th>Titolare</th><th>Categoria</th><th className="n">Rendita</th><th className="n">Base imponibile</th><th className="n">Quota</th><th className="n">Aliquota</th><th className="n">IMU</th></tr></thead>
              <tbody>
                {imu.map((r, i) => (
                  <tr key={i}>
                    <td><Link href={`/immobili/${r.immobileId}?tab=catasto`}>{unitaNome(r.unitaId)}</Link></td>
                    <td>{nome(r.soggettoId)}</td>
                    <td>{r.categoria}</td>
                    <td className="n">{euroC(r.rendita)}</td>
                    <td className="n">{euro(r.base)}</td>
                    <td className="n">{r.quota}%{r.mesi < 12 && <div className="sub">{r.mesi}/12 mesi</div>}</td>
                    <td className="n">{String(r.aliquotaPerMille).replace(".", ",")}‰</td>
                    <td className="n">{r.esente ? <Tag tono="o">Esente</Tag> : euroC(r.importo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Vuoto>Nessuna unità soggetta.</Vuoto>}
        <p className="note">Base = rendita × 1,05 × moltiplicatore della categoria. Situazione al 31/12, senza ripartizione per mesi di possesso; esente l&apos;abitazione principale non di lusso. Le aliquote dei Comuni si impostano in <Link href="/impostazioni">Impostazioni</Link>.</p>
      </Card>

      <Card titolo={`Cedolare secca ${anno}`} className="mt">
        {ced.length ? (
          <table>
            <thead><tr><th>Contratto</th><th>Titolare</th><th className="n">Canoni di competenza</th><th className="n">Aliquota</th><th className="n">Imposta</th></tr></thead>
            <tbody>
              {ced.map((r, i) => {
                const c = p.contratti.find((x) => x.id === r.contrattoId)!;
                return (
                  <tr key={i}><td><Link href={`/contratti/${c.id}`}>{immobileDiUnita(p, c.unitaId)?.nome}</Link><div className="sub">{c.tipo}</div></td><td>{nome(r.soggettoId)}</td><td className="n">{euro(r.canoniAnno)}</td><td className="n">{r.aliquota}%</td><td className="n">{euroC(r.imposta)}</td></tr>
                );
              })}
            </tbody>
          </table>
        ) : <Vuoto>Nessun contratto in cedolare.</Vuoto>}
        <p className="note">Stima sui canoni da contratto. Gli affitti brevi (cedolare 21% o 26%) sono riepilogati sotto, per titolare.</p>
      </Card>

      <Card titolo={`Redditi da locazione ${anno} per titolare`} className="mt">
        <table>
          <thead><tr><th>Titolare</th><th className="n">Canoni (quota)</th><th className="n">Affitti brevi netti</th><th className="n">IMU</th></tr></thead>
          <tbody>
            {soggetti.map((s) => {
              const r = redditiAnno(p, anno, s.id);
              return <tr key={s.id}><td>{s.nome}</td><td className="n">{euro(r.canoni)}</td><td className="n">{euro(r.brevi)}</td><td className="n">{euro(imuAnno(p, anno, s.id).reduce((a, x) => a + x.importo, 0))}</td></tr>;
            })}
          </tbody>
        </table>
        <p className="note">Per le società i redditi seguono le regole IRES/IRAP: i valori qui sono solo un riepilogo dei canoni.</p>
      </Card>
    </>
  );
}
