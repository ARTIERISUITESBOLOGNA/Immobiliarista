import Link from "next/link";
import { contesto } from "@/lib/contesto";
import { contrattoAttivoAl, immobileDiUnita } from "@/lib/calcoli";
import { et } from "@/lib/formato";
import { Card, Messaggio, Tag, Testata, Vuoto } from "@/components/ui";
import { Ritorno } from "@/components/campi";
import { CampiInquilino } from "@/components/campiInquilino";
import { Invia } from "@/components/Invia";
import { Elenco } from "@/components/Elenco";
import { impostazioneOrdine } from "@/lib/ordinamento";
import { salvaInquilino } from "../azioni/locazioni";

export const metadata = { title: "Inquilini" };

export default async function Inquilini({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { p, oggi } = await contesto();
  const archiviati = sp.archiviati === "1";
  const q = (sp.q ?? "").toLowerCase();
  const qs = new URLSearchParams({ ...(archiviati ? { archiviati: "1" } : {}), ...(sp.q ? { q: sp.q } : {}) }).toString();
  const ritorno = `/inquilini${qs ? `?${qs}` : ""}`;
  const lista = p.inquilini
    .filter((i) => (archiviati ? !!i.archiviatoIl : !i.archiviatoIl))
    .filter((i) => !q || [i.nome, i.codiceFiscale, i.email, i.telefono].some((x) => x?.toLowerCase().includes(q)))
    .sort((a, b) => a.nome.localeCompare(b.nome));
  return (
    <>
      <Testata titolo="Inquilini" sotto="Conduttori, co-conduttori e garanti" azioni={<Link className="btn" href="/inquilini/nuovo" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Nuovo inquilino</Link>} />
      <Messaggio sp={sp} />
      <form className="filters" method="get">
        <Link href="/inquilini" className={!archiviati ? "on" : ""}>Attivi</Link>
        <Link href="/inquilini?archiviati=1" className={archiviati ? "on" : ""}>Archiviati</Link>
        <input type="search" name="q" defaultValue={sp.q ?? ""} placeholder="Cerca nome, codice fiscale, email" style={{ maxWidth: 320 }} aria-label="Cerca" />
        {archiviati && <input type="hidden" name="archiviati" value="1" />}
      </form>
      <Card>
        <Elenco
          imp={impostazioneOrdine(p, "inquilini")}
          classe="stack"
          colonne={[{ titolo: "Nome" }, { titolo: "Immobile e ruolo" }, { titolo: "Contatti" }, { titolo: "Documenti" }]}
          vuoto={<Vuoto>Nessun inquilino.</Vuoto>}
          voci={lista.map((i) => {
            const legami = p.contrattiInquilini.filter((ci) => ci.inquilinoId === i.id);
            const attivi = legami.filter((ci) => { const c = p.contratti.find((x) => x.id === ci.contrattoId); return c && contrattoAttivoAl(c, oggi) && !ci.al; });
            const docs = p.documenti.filter((d) => d.inquilinoId === i.id);
            const scaduti = docs.filter((d) => d.scadenza && d.scadenza < oggi).length;
            return {
              id: i.id, alfa: i.nome, seq: i.seq,
              celle: [
                <><Link href={`/inquilini/${i.id}`}><b>{i.nome}</b></Link><div className="sub">{i.codiceFiscale ?? i.partitaIva ?? ""}</div></>,
                (attivi.length ? attivi : legami.slice(-1)).map((ci) => { const c = p.contratti.find((x) => x.id === ci.contrattoId)!; return <div key={ci.id}>{immobileDiUnita(p, c.unitaId)?.nome} · {et(ci.ruolo).toLowerCase()}{!attivi.length && " (concluso)"}</div>; }),
                [i.email, i.telefono].filter(Boolean).join(" · ") || "–",
                <>{docs.length} {scaduti > 0 && <Tag tono="m">{scaduti} scaduti</Tag>}</>,
              ],
              modulo: (
                <form action={salvaInquilino} className="form">
                  <Ritorno a={ritorno} /><input type="hidden" name="id" value={i.id} />
                  <CampiInquilino v={i} />
                  <div className="act"><Invia>Salva</Invia></div>
                </form>
              ),
            };
          })}
        />
      </Card>
    </>
  );
}
