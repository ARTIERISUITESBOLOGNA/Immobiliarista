import Link from "next/link";
import { contesto } from "@/lib/contesto";
import { canoneAl, catastoAl, contrattiDiImmobile, contrattoAttivoAl, quotaImmobile, quoteAl, statoAl, unitaDi, valoreRiferimento } from "@/lib/calcoli";
import { euro } from "@/lib/formato";
import { Testata, TagStato, Card, Messaggio, Vuoto } from "@/components/ui";
import { SceltaTitolare } from "@/components/SceltaTitolare";
import { Elenco } from "@/components/Elenco";
import { ModuloImmobile } from "@/components/ModuloImmobile";
import { impostazioneOrdine } from "@/lib/ordinamento";

export const metadata = { title: "Immobili" };

export default async function Immobili({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { p, oggi, titolare } = await contesto();
  const archiviati = sp.archiviati === "1";
  const ritorno = archiviati ? "/immobili?archiviati=1" : "/immobili";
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
      <Messaggio sp={sp} />
      <div className="filters">
        <Link href="/immobili" className={!archiviati ? "on" : ""}>Attivi</Link>
        <Link href="/immobili?archiviati=1" className={archiviati ? "on" : ""}>Archiviati</Link>
      </div>
      <Card>
        <Elenco
          imp={impostazioneOrdine(p, "immobili")}
          classe="stack"
          colonne={[{ titolo: "Immobile" }, { titolo: "Stato" }, { titolo: "Catasto" }, { titolo: "Titolari" }, { titolo: "Canone mensile", n: true }, { titolo: "Valore", n: true }]}
          vuoto={<Vuoto>Nessun immobile. <Link href="/immobili/nuovo">Aggiungi il primo</Link>.</Vuoto>}
          voci={lista.map((i) => {
            const us = unitaDi(p, i.id);
            const cat = us.map((u) => catastoAl(p, u.id, oggi)).filter(Boolean);
            const tit = [...new Map(us.flatMap((u) => quoteAl(p, u.id, oggi)).map((q) => [q.soggettoId + q.diritto, q])).values()];
            const canone = contrattiDiImmobile(p, i.id).filter((c) => c.profilo !== "breve" && contrattoAttivoAl(c, oggi)).reduce((s, c) => s + canoneAl(p, c.id, oggi), 0);
            return {
              id: i.id, alfa: i.nome, seq: i.seq,
              celle: [
                <><Link href={`/immobili/${i.id}`}><b>{i.nome}</b></Link><div className="sub">{i.comune}{i.provincia ? ` (${i.provincia})` : ""} · {i.tipologia ?? ""}</div></>,
                <TagStato stato={statoAl(p, i.id, oggi)?.stato} />,
                cat.map((c) => `${c!.categoria} · ${euro(c!.rendita)}`).join(", ") || "–",
                tit.map((q) => `${p.soggetti.find((s) => s.id === q.soggettoId)?.nome} ${q.percentuale}%`).join(", "),
                canone ? euro(canone) : "–",
                euro(valoreRiferimento(p, i.id)?.valore),
              ],
              modulo: <ModuloImmobile imm={i} ritorno={ritorno} />,
            };
          })}
        />
      </Card>
    </>
  );
}
