import Link from "next/link";
import { contesto } from "@/lib/contesto";
import { statoLettura } from "@/lib/estrazione";
import { AggiornaAutomatico } from "@/components/AggiornaAutomatico";
import { Card, Messaggio, Testata } from "@/components/ui";
import { ElencoDocumenti, CaricaDocumento } from "@/components/Documenti";

export const metadata = { title: "Documenti" };

export default async function Documenti({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { p, oggi } = await contesto();
  const filtro = sp.filtro ?? "tutti";
  const q = (sp.q ?? "").toLowerCase();
  const docs = p.documenti
    .filter((d) => (filtro === "scadenza" ? d.scadenza && d.scadenza <= oggi.replace(/^(\d{4})/, (y) => String(+y + 1)) : filtro === "daconfermare" ? d.statoEstrazione === "da_confermare" : filtro === "errori" ? d.statoEstrazione === "errore" : true))
    .filter((d) => !q || d.nomeFile.toLowerCase().includes(q) || (d.tipo ?? "").toLowerCase().includes(q));
  const lettura = await statoLettura();
  const qs = new URLSearchParams({ filtro, ...(sp.q ? { q: sp.q } : {}) }).toString();
  const ritornoDoc = `/documenti?${qs}`;
  return (
    <>
      <Testata titolo="Documenti" sotto="Archivio di contratti, visure, riparti, comunicazioni e documenti degli inquilini" />
      <Messaggio sp={sp} />
      {!lettura.ok && <div className="avviso">{lettura.problema} I documenti si caricano comunque. Vedi <Link href="/impostazioni">Impostazioni</Link>.</div>}
      <AggiornaAutomatico attivo={p.documenti.some((d) => d.statoEstrazione === "in_corso")} />
      <form className="filters" method="get">
        {[["tutti", "Tutti"], ["daconfermare", "Da confermare"], ["scadenza", "Con scadenza entro un anno"], ["errori", "Errori di lettura"]].map(([v, l]) => <Link key={v} href={`?filtro=${v}`} className={filtro === v ? "on" : ""}>{l}</Link>)}
        <input type="hidden" name="filtro" value={filtro} />
        <input type="search" name="q" defaultValue={sp.q ?? ""} placeholder="Cerca per nome o tipo" style={{ maxWidth: 280 }} aria-label="Cerca" />
      </form>
      <Card>
        <ElencoDocumenti p={p} lista={"documenti"} ritorno={ritornoDoc} docs={docs} oggi={oggi} />
        <CaricaDocumento ritorno="/documenti" collega={{}} label="Carica documenti (puoi collegarli dopo a immobile, contratto, inquilino o condominio)" />
      </Card>
    </>
  );
}
