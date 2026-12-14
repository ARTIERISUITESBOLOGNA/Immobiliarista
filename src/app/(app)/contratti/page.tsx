import Link from "next/link";
import { contesto } from "@/lib/contesto";
import { canoneAl, contrattoAttivoAl, immobileDiUnita, inquiliniDiContratto, quotaReddito } from "@/lib/calcoli";
import { aggiungiMesi } from "@/lib/date";
import { euro, data, et } from "@/lib/formato";
import { Card, Tag, Testata, Vuoto } from "@/components/ui";
import { SceltaTitolare } from "@/components/SceltaTitolare";

export const metadata = { title: "Contratti" };

export default async function Contratti({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { p, oggi, titolare } = await contesto();
  const vista = sp.vista ?? "attivi";
  const lista = p.contratti
    .filter((c) => quotaReddito(p, c.unitaId, titolare, oggi) > 0 || !titolare)
    .filter((c) => (vista === "attivi" ? contrattoAttivoAl(c, oggi) || c.dataInizio > oggi : vista === "cessati" ? !contrattoAttivoAl(c, oggi) && c.dataInizio <= oggi : true))
    .sort((a, b) => (immobileDiUnita(p, a.unitaId)?.nome ?? "").localeCompare(immobileDiUnita(p, b.unitaId)?.nome ?? ""));
  const totale = lista.filter((c) => c.profilo !== "breve" && contrattoAttivoAl(c, oggi)).reduce((s, c) => s + canoneAl(p, c.id, oggi) * quotaReddito(p, c.unitaId, titolare, oggi), 0);
  const tra6 = aggiungiMesi(oggi, 6);
  return (
    <>
      <Testata
        titolo="Contratti di locazione"
        sotto={`Canoni attivi: ${euro(totale)} al mese${titolare ? " (quota del titolare)" : ""}`}
        azioni={<><SceltaTitolare soggetti={p.soggetti} attuale={titolare} /><Link className="btn" href="/contratti/nuovo" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Nuovo contratto</Link></>}
      />
      <div className="filters">
        {[["attivi", "Attivi e futuri"], ["cessati", "Conclusi"], ["tutti", "Tutti"]].map(([v, l]) => <Link key={v} href={`?vista=${v}`} className={vista === v ? "on" : ""}>{l}</Link>)}
      </div>
      <Card>
        {lista.length ? (
          <div className="scroll">
            <table className="stack">
              <thead><tr><th>Immobile</th><th>Contratto</th><th>Conduttori</th><th>Scadenza</th><th>Regime</th><th className="n">Canone</th></tr></thead>
              <tbody>
                {lista.map((c) => {
                  const fine = c.cessatoIl ?? c.dataFine;
                  return (
                    <tr key={c.id}>
                      <td><Link href={`/contratti/${c.id}`}><b>{immobileDiUnita(p, c.unitaId)?.nome}</b></Link></td>
                      <td>{c.tipo}<div className="sub">{et(c.profilo)} · dal {data(c.dataInizio)}</div></td>
                      <td>{inquiliniDiContratto(p, c.id, contrattoAttivoAl(c, oggi) ? oggi : undefined).filter((x) => x.ruolo !== "garante").map((x) => x.inquilino.nome).join(", ") || "–"}</td>
                      <td>{c.profilo === "breve" ? "–" : data(fine)} {c.cessatoIl ? <Tag>Cessato</Tag> : c.profilo !== "breve" && fine <= tra6 ? <Tag tono="w">Entro 6 mesi</Tag> : null}</td>
                      <td>{et(c.regime)}{c.aliquotaCedolare && c.regime === "cedolare" ? ` ${c.aliquotaCedolare}%` : ""}</td>
                      <td className="n">{c.profilo === "breve" ? "a prenotazione" : euro(canoneAl(p, c.id, contrattoAttivoAl(c, oggi) ? oggi : fine))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <Vuoto>Nessun contratto.</Vuoto>}
      </Card>
    </>
  );
}
