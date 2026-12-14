import { eventiImmobile } from "@/lib/eventi";
import { data } from "@/lib/formato";
import { Card, Tag, Vuoto } from "@/components/ui";
import type { PropsScheda } from "./tipi";

export function Storico({ ctx: { p }, imm }: PropsScheda) {
  const ev = eventiImmobile(p, imm.id);
  return (
    <Card titolo="Storico delle situazioni">
      <p className="note" style={{ marginTop: 0 }}>Ogni cambiamento di catasto, titolari, stato, contratti, canoni e amministratore resta qui. Per vedere com&apos;era tutto a una data usa &quot;Situazione al&quot; nella panoramica.</p>
      {ev.length ? (
        <div className="tl mt">
          {ev.map((e, i) => (
            <div className="ev" key={i}>
              <div className="sub">{data(e.data)} <Tag>{e.tipo}</Tag></div>
              <div>{e.testo}</div>
            </div>
          ))}
        </div>
      ) : (
        <Vuoto>Nessun evento.</Vuoto>
      )}
    </Card>
  );
}
