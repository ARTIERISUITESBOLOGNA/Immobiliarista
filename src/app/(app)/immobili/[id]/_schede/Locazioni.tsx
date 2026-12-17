import Link from "next/link";
import { canoneAl, contrattiDiImmobile, contrattoAttivoAl, inquiliniDiContratto, unitaDi } from "@/lib/calcoli";
import { euro, data, et } from "@/lib/formato";
import { Card, Tag, Vuoto } from "@/components/ui";
import { Elenco } from "@/components/Elenco";
import { impostazioneOrdine } from "@/lib/ordinamento";
import type { PropsScheda } from "./tipi";

export function Locazioni({ ctx: { p, oggi }, imm }: PropsScheda) {
  const contratti = contrattiDiImmobile(p, imm.id).sort((a, b) => b.dataInizio.localeCompare(a.dataInizio));
  const unita = unitaDi(p, imm.id);
  const ids = new Set(unita.map((u) => u.id));
  const anno = oggi.slice(0, 4);
  const pren = p.prenotazioni.filter((b) => ids.has(b.unitaId) && b.arrivo.startsWith(anno));
  return (
    <div className="grid">
      <Card titolo="Contratti" azioni={<Link className="link" href={`/contratti/nuovo?unita=${unita[0]?.id ?? ""}`}>Nuovo contratto</Link>}>
        <Elenco
          imp={impostazioneOrdine(p, `contratti:${imm.id}`)}
          classe="stack"
          colonne={[{ titolo: "Contratto" }, { titolo: "Conduttori" }, { titolo: "Periodo" }, { titolo: "Regime" }, { titolo: "Canone", n: true }, { titolo: "Stato" }]}
          voci={contratti.map((c) => {
            const cond = inquiliniDiContratto(p, c.id).filter((x) => x.ruolo !== "garante");
            return {
              id: c.id, alfa: `${cond[0]?.inquilino.nome ?? ""} ${c.tipo}`, seq: c.seq,
              celle: [
                <><Link href={`/contratti/${c.id}`}>{c.tipo}</Link><div className="sub">{et(c.profilo)}</div></>,
                cond.map((x) => <div key={x.id}><Link href={`/inquilini/${x.inquilinoId}`}>{x.inquilino.nome}</Link></div>),
                `${data(c.dataInizio)} – ${c.profilo === "breve" ? "" : data(c.cessatoIl ?? c.dataFine)}`,
                `${et(c.regime)}${c.aliquotaCedolare ? ` ${c.aliquotaCedolare}%` : ""}`,
                c.profilo === "breve" ? "–" : euro(canoneAl(p, c.id, contrattoAttivoAl(c, oggi) ? oggi : c.cessatoIl ?? c.dataFine)),
                contrattoAttivoAl(c, oggi) ? <Tag tono="o">Attivo</Tag> : c.dataInizio > oggi ? <Tag tono="w">Futuro</Tag> : <Tag>Concluso</Tag>,
              ],
              azioni: <Link className="link" href={`/contratti/${c.id}`}>Apri e modifica</Link>,
            };
          })}
          vuoto={<Vuoto>Nessun contratto.</Vuoto>}
        />
      </Card>
      {pren.length > 0 && (
        <Card titolo={`Affitti brevi ${anno}`}>
          <table>
            <thead><tr><th>Arrivo</th><th>Canale</th><th>Ospite</th><th className="n">Lordo</th><th className="n">Commissione</th><th className="n">Netto</th></tr></thead>
            <tbody>
              {pren.sort((a, b) => a.arrivo.localeCompare(b.arrivo)).map((b) => (
                <tr key={b.id}><td>{data(b.arrivo)}</td><td>{b.canale}</td><td>{b.ospite ?? ""}</td><td className="n">{euro(b.lordo)}</td><td className="n">{euro(b.commissione)}</td><td className="n">{euro(b.lordo - (b.commissione ?? 0))}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="note">Le prenotazioni si gestiscono dalla scheda del contratto di locazione turistica.</p>
        </Card>
      )}
    </div>
  );
}
