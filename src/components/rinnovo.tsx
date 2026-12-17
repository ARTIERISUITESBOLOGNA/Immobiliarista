import { statoRinnovo, type DatiRinnovo, type StatoRinnovo } from "@/lib/rinnovi";
import { aggiungiGiorni } from "@/lib/date";
import { data } from "@/lib/formato";
import { Tag } from "./ui";

/** Cella "Prossima scadenza" dell'elenco contratti. */
export function CellaScadenza({ c, oggi, s = statoRinnovo(c, oggi) }: { c: DatiRinnovo; oggi: string; s?: StatoRinnovo }) {
  if (c.cessatoIl) return <>{data(c.cessatoIl)} <Tag>Cessato</Tag></>;
  if (c.profilo === "breve") return <>–</>;
  if (s.scaduto) return <>{data(c.dataFine)} <Tag tono="m">Scaduto</Tag><div className="sub">nessun rinnovo tacito: chiudi o proroga</div></>;
  if (!s.prossima) return <>{data(c.dataFine)}</>;
  const t = s.prossima;
  return (
    <>
      {data(t.data)}
      <div className="sub">
        {t.stimata ? "stimata" : "da contratto"}
        {t.tipo === "prima" ? " · prima scadenza" : t.tipo === "finale" ? " · fine, senza rinnovo" : " · poi rinnovo tacito"}
      </div>
    </>
  );
}

/** Cella "Disdetta entro" dell'elenco contratti. */
export function CellaDisdetta({ c, oggi, s = statoRinnovo(c, oggi) }: { c: DatiRinnovo; oggi: string; s?: StatoRinnovo }) {
  if (c.cessatoIl || c.profilo === "breve" || s.scaduto) return <>–</>;
  if (s.prossima?.tipo === "finale") return <>–<div className="sub">finisce alla scadenza</div></>;
  if (!s.utile) return <>–{s.regola.rinnovoMesi == null && <div className="sub">tipo non riconosciuto</div>}</>;
  const presto = (d: string) => d <= aggiungiGiorni(oggi, 90);
  const passato = s.prossima && s.prossima.data !== s.utile.data;
  return (
    <>
      {s.utile.tipo === "prima" ? (
        <>
          <span>Diniego motivato entro {data(s.utile.entro)}</span> {presto(s.utile.entro) && <Tag tono="w">Presto</Tag>}
          <div className="sub">solo motivi di legge</div>
          {s.libera && <div>Disdetta libera entro {data(s.libera.entro)}<div className="sub">per la scadenza del {data(s.libera.data)}</div></div>}
        </>
      ) : (
        <>
          {data(s.utile.entro)} {presto(s.utile.entro) && <Tag tono="w">Presto</Tag>}
          <div className="sub">{passato ? `termine per il ${data(s.prossima!.data)} passato; ` : ""}per la scadenza del {data(s.utile.data)}</div>
        </>
      )}
    </>
  );
}
