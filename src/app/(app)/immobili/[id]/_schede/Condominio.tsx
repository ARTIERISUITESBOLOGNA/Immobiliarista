import Link from "next/link";
import { amministratoreAl, unitaDi } from "@/lib/calcoli";
import { euro, data, numero } from "@/lib/formato";
import { Card, Tag, Vuoto } from "@/components/ui";
import { SpesePerVoce } from "@/components/SpesePerVoce";
import type { PropsScheda } from "./tipi";

export function CondominioScheda({ ctx: { p, oggi }, imm }: PropsScheda) {
  const unita = unitaDi(p, imm.id);
  const legami = p.unitaCondominio.filter((uc) => unita.some((u) => u.id === uc.unitaId));
  if (!legami.length)
    return (
      <Card>
        <Vuoto>
          Nessun condominio collegato. Collegalo da <Link href="/condomini">Condomini</Link> (crea il condominio e aggiungi l&apos;unità).
        </Vuoto>
      </Card>
    );
  return (
    <div className="grid">
      {legami.map((uc) => {
        const c = p.condomini.find((x) => x.id === uc.condominioId)!;
        const u = unita.find((x) => x.id === uc.unitaId)!;
        const amm = amministratoreAl(p, c.id, oggi);
        const rate = p.rate.filter((r) => r.condominioId === c.id && r.unitaId === u.id).sort((a, b) => a.scadenza.localeCompare(b.scadenza));
        const prossime = rate.filter((r) => !r.pagataIl).slice(0, 6);
        const annoCorr = oggi.slice(0, 4);
        const pagatoAnno = rate.filter((r) => r.pagataIl?.startsWith(annoCorr)).reduce((s, r) => s + r.importo, 0);
        const dovutoAnno = rate.filter((r) => r.scadenza.startsWith(annoCorr)).reduce((s, r) => s + r.importo, 0);
        return (
          <div key={uc.id} className="grid">
            <Card titolo={<h2><Link href={`/condomini/${c.id}`}>{c.nome}</Link> · {u.etichetta}</h2>}>
              <div className="kv">
                <div><span>Amministratore</span><b>{amm?.studio ?? "–"}</b></div>
                <div><span>Contatti</span><b>{[amm?.email, amm?.pec, amm?.telefono].filter(Boolean).join(" · ") || "–"}</b></div>
                <div><span>IBAN</span><b className="mono">{amm?.iban ?? "–"}</b></div>
                <div><span>Millesimi di proprietà</span><b>{numero(uc.millesimi)}</b></div>
                <div><span>Rate {annoCorr}</span><b>{euro(pagatoAnno)} pagate su {euro(dovutoAnno)}</b></div>
              </div>
            </Card>
            <Card titolo="Spese per voce, dai riparti">
              <SpesePerVoce p={p} unitaId={u.id} condominioId={c.id} />
            </Card>
            <Card titolo="Prossime rate" azioni={<Link className="link" href={`/condomini/${c.id}`}>Tutte le rate</Link>}>
              {prossime.length ? (
                <table>
                  <tbody>
                    {prossime.map((r) => (
                      <tr key={r.id}>
                        <td>{data(r.scadenza)}</td>
                        <td>{r.descrizione}</td>
                        <td>{r.scadenza < oggi ? <Tag tono="m">Scaduta</Tag> : <Tag>Da pagare</Tag>}</td>
                        <td className="n">{euro(r.importo)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <Vuoto>Nessuna rata da pagare.</Vuoto>
              )}
            </Card>
          </div>
        );
      })}
    </div>
  );
}
