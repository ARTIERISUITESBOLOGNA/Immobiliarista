import { notFound } from "next/navigation";
import Link from "next/link";
import { contesto } from "@/lib/contesto";
import { statoAl } from "@/lib/calcoli";
import { data } from "@/lib/formato";
import { Messaggio, TagStato, Tabs, Testata } from "@/components/ui";
import { Panoramica } from "./_schede/Panoramica";
import { Catasto } from "./_schede/Catasto";
import { CondominioScheda } from "./_schede/Condominio";
import { Locazioni } from "./_schede/Locazioni";
import { Costi } from "./_schede/Costi";
import { Storico } from "./_schede/Storico";
import { ElencoDocumenti, CaricaDocumento } from "@/components/Documenti";
import { Card } from "@/components/ui";

const SCHEDE = [
  ["panoramica", "Panoramica"], ["catasto", "Catasto e titolari"], ["condominio", "Condominio"], ["locazioni", "Locazioni"],
  ["costi", "Costi e valore"], ["documenti", "Documenti"], ["storico", "Storico"],
] as const;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { p } = await contesto();
  return { title: p.immobili.find((i) => i.id === id)?.nome ?? "Immobile" };
}

export default async function Immobile({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await contesto();
  const { p, oggi } = ctx;
  const imm = p.immobili.find((i) => i.id === id);
  if (!imm) notFound();
  const scheda = SCHEDE.some(([k]) => k === sp.tab) ? sp.tab! : "panoramica";
  const al = sp.al && /^\d{4}-\d{2}-\d{2}$/.test(sp.al) ? sp.al : oggi;
  const base = `/immobili/${id}`;
  const ritorno = `${base}?tab=${scheda}${al !== oggi ? `&al=${al}` : ""}`;
  const props = { ctx, imm, al, ritorno };

  return (
    <>
      <Testata
        titolo={imm.nome}
        crumb={{ href: "/immobili", label: "Immobili" }}
        sotto={<>{imm.indirizzo}, {imm.comune}{imm.provincia ? ` (${imm.provincia})` : ""} · <TagStato stato={statoAl(p, id, al)?.stato} />{imm.archiviatoIl && <> · archiviato il {data(imm.archiviatoIl)}</>}</>}
        azioni={
          ["panoramica", "catasto"].includes(scheda) ? (
            <form className="sel" method="get">
              <input type="hidden" name="tab" value={scheda} />
              <label className="sel">Situazione al<input type="date" name="al" defaultValue={al} style={{ width: "auto" }} /></label>
              <button className="btn ghost sm" type="submit">Mostra</button>
              {al !== oggi && <Link className="link" href={`${base}?tab=${scheda}`}>Oggi</Link>}
            </form>
          ) : undefined
        }
      />
      <Messaggio sp={sp} />
      {al !== oggi && <div className="avviso">Stai vedendo la situazione al {data(al)}.</div>}
      <Tabs attiva={scheda} voci={SCHEDE.map(([k, l]) => ({ id: k, label: l, href: `${base}?tab=${k}${al !== oggi && (k === "panoramica" || k === "catasto") ? `&al=${al}` : ""}` }))} />
      <div className="mt">
        {scheda === "panoramica" && <Panoramica {...props} />}
        {scheda === "catasto" && <Catasto {...props} />}
        {scheda === "condominio" && <CondominioScheda {...props} />}
        {scheda === "locazioni" && <Locazioni {...props} />}
        {scheda === "costi" && <Costi {...props} />}
        {scheda === "storico" && <Storico {...props} />}
        {scheda === "documenti" && (
          <Card titolo="Documenti dell'immobile">
            <ElencoDocumenti p={p} lista={`documenti:${id}`} ritorno={ritorno} docs={p.documenti.filter((d) => d.immobileId === id)} oggi={oggi} />
            <CaricaDocumento ritorno={ritorno} collega={{ immobileId: id }} />
          </Card>
        )}
      </div>
    </>
  );
}
