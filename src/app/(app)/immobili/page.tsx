import Link from "next/link";
import { contesto } from "@/lib/contesto";
import { canoneAl, catastoAl, contrattiDiImmobile, contrattoAttivoAl, quotaImmobile, quoteAl, statoAl, unitaDi, valoreRiferimento } from "@/lib/calcoli";
import { euro } from "@/lib/formato";
import { Testata, TagStato, Card, Vuoto } from "@/components/ui";
import { SceltaTitolare } from "@/components/SceltaTitolare";

export const metadata = { title: "Immobili" };

export default async function Immobili({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { p, oggi, titolare } = await contesto();
  const archiviati = sp.archiviati === "1";
  const lista = p.immobili
    .filter((i) => (archiviati ? !!i.archiviatoIl : !i.archiviatoIl))
    .filter((i) => quotaImmobile(p, i.id, titolare, i.archiviatoIl ?? oggi) > 0)
    .sort((a, b) => a.comune.localeCompare(b.comune) || a.nome.localeCompare(b.nome));
  return (
    <>
      <Testata
        titolo="Immobili"
        sotto={`${lista.length} ${archiviati ? "archiviati" : "attivi"}`}
        azioni={
          <>
            <SceltaTitolare soggetti={p.soggetti} attuale={titolare} />
            <Link className="btn ghost" href="/importa" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Importa CSV</Link>
            <Link className="btn" href="/immobili/nuovo" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Nuovo immobile</Link>
          </>
        }
      />
      <div className="filters">
        <Link href="/immobili" className={!archiviati ? "on" : ""}>Attivi</Link>
        <Link href="/immobili?archiviati=1" className={archiviati ? "on" : ""}>Archiviati</Link>
      </div>
      <Card>
        {lista.length === 0 ? (
          <Vuoto>Nessun immobile. <Link href="/immobili/nuovo">Aggiungi il primo</Link>.</Vuoto>
        ) : (
          <div className="scroll">
            <table className="stack">
              <thead>
                <tr><th>Immobile</th><th>Stato</th><th>Catasto</th><th>Titolari</th><th className="n">Canone mensile</th><th className="n">Valore</th></tr>
              </thead>
              <tbody>
                {lista.map((i) => {
                  const us = unitaDi(p, i.id);
                  const cat = us.map((u) => catastoAl(p, u.id, oggi)).filter(Boolean);
                  const tit = [...new Map(us.flatMap((u) => quoteAl(p, u.id, oggi)).map((q) => [q.soggettoId + q.diritto, q])).values()];
                  const canone = contrattiDiImmobile(p, i.id).filter((c) => c.profilo !== "breve" && contrattoAttivoAl(c, oggi)).reduce((s, c) => s + canoneAl(p, c.id, oggi), 0);
                  return (
                    <tr key={i.id}>
                      <td><Link href={`/immobili/${i.id}`}><b>{i.nome}</b></Link><div className="sub">{i.comune}{i.provincia ? ` (${i.provincia})` : ""} · {i.tipologia ?? ""}</div></td>
                      <td><TagStato stato={statoAl(p, i.id, oggi)?.stato} /></td>
                      <td>{cat.map((c) => `${c!.categoria} · ${euro(c!.rendita)}`).join(", ") || "–"}</td>
                      <td>{tit.map((q) => `${p.soggetti.find((s) => s.id === q.soggettoId)?.nome} ${q.percentuale}%`).join(", ")}</td>
                      <td className="n">{canone ? euro(canone) : "–"}</td>
                      <td className="n">{euro(valoreRiferimento(p, i.id)?.valore)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
