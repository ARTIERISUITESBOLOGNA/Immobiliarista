import Link from "next/link";
import { contesto } from "@/lib/contesto";
import { contrattoAttivoAl, immobileDiUnita } from "@/lib/calcoli";
import { et } from "@/lib/formato";
import { Card, Tag, Testata, Vuoto } from "@/components/ui";

export const metadata = { title: "Inquilini" };

export default async function Inquilini({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { p, oggi } = await contesto();
  const archiviati = sp.archiviati === "1";
  const q = (sp.q ?? "").toLowerCase();
  const lista = p.inquilini
    .filter((i) => (archiviati ? !!i.archiviatoIl : !i.archiviatoIl))
    .filter((i) => !q || [i.nome, i.codiceFiscale, i.email, i.telefono].some((x) => x?.toLowerCase().includes(q)))
    .sort((a, b) => a.nome.localeCompare(b.nome));
  return (
    <>
      <Testata titolo="Inquilini" sotto="Conduttori, co-conduttori e garanti" azioni={<Link className="btn" href="/inquilini/nuovo" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Nuovo inquilino</Link>} />
      <form className="filters" method="get">
        <Link href="/inquilini" className={!archiviati ? "on" : ""}>Attivi</Link>
        <Link href="/inquilini?archiviati=1" className={archiviati ? "on" : ""}>Archiviati</Link>
        <input type="search" name="q" defaultValue={sp.q ?? ""} placeholder="Cerca nome, codice fiscale, email" style={{ maxWidth: 320 }} aria-label="Cerca" />
        {archiviati && <input type="hidden" name="archiviati" value="1" />}
      </form>
      <Card>
        {lista.length ? (
          <div className="scroll">
            <table className="stack">
              <thead><tr><th>Nome</th><th>Immobile e ruolo</th><th>Contatti</th><th>Documenti</th></tr></thead>
              <tbody>
                {lista.map((i) => {
                  const legami = p.contrattiInquilini.filter((ci) => ci.inquilinoId === i.id);
                  const attivi = legami.filter((ci) => { const c = p.contratti.find((x) => x.id === ci.contrattoId); return c && contrattoAttivoAl(c, oggi) && !ci.al; });
                  const docs = p.documenti.filter((d) => d.inquilinoId === i.id);
                  const scaduti = docs.filter((d) => d.scadenza && d.scadenza < oggi).length;
                  return (
                    <tr key={i.id}>
                      <td><Link href={`/inquilini/${i.id}`}><b>{i.nome}</b></Link><div className="sub">{i.codiceFiscale ?? i.partitaIva ?? ""}</div></td>
                      <td>{(attivi.length ? attivi : legami.slice(-1)).map((ci) => { const c = p.contratti.find((x) => x.id === ci.contrattoId)!; return <div key={ci.id}>{immobileDiUnita(p, c.unitaId)?.nome} · {et(ci.ruolo).toLowerCase()}{!attivi.length && " (concluso)"}</div>; })}</td>
                      <td>{[i.email, i.telefono].filter(Boolean).join(" · ") || "–"}</td>
                      <td>{docs.length} {scaduti > 0 && <Tag tono="m">{scaduti} scaduti</Tag>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <Vuoto>Nessun inquilino.</Vuoto>}
      </Card>
    </>
  );
}
