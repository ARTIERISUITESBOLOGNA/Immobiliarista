import { meseBreve, euro } from "@/lib/formato";

/** Grafico a barre entrate/uscite per mese (HTML puro, accessibile tramite la tabella sottostante). */
export function Barre({ mesi }: { mesi: { mese: string; entrate: number; uscite: number }[] }) {
  const max = Math.max(1, ...mesi.flatMap((m) => [m.entrate, m.uscite]));
  return (
    <>
      <div className="legend">
        <span><i style={{ background: "var(--blue2)" }} />Entrate</span>
        <span><i style={{ background: "var(--mag)" }} />Uscite</span>
      </div>
      <div className="bars" style={{ gridTemplateColumns: `repeat(${mesi.length},minmax(0,1fr))` }} aria-hidden="true">
        {mesi.map((m) => (
          <div className="bar" key={m.mese} title={`${meseBreve(m.mese)}: entrate ${euro(m.entrate)}, uscite ${euro(m.uscite)}`}>
            <div className="pair">
              <i className="in" style={{ height: `${(m.entrate / max) * 100}%` }} />
              <i className="out" style={{ height: `${(m.uscite / max) * 100}%` }} />
            </div>
            <span>{meseBreve(m.mese)}</span>
          </div>
        ))}
      </div>
    </>
  );
}
