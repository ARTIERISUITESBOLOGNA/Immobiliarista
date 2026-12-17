import Link from "next/link";
import { contesto } from "@/lib/contesto";
import { canoneAl, contrattoAttivoAl, immobileDiUnita, inquiliniDiContratto, quotaReddito } from "@/lib/calcoli";
import { aggiungiMesi } from "@/lib/date";
import { euro, data, et } from "@/lib/formato";
import { Card, Messaggio, Tag, Testata, Vuoto } from "@/components/ui";
import { Ritorno } from "@/components/campi";
import { CampiContratto } from "@/components/campiContratto";
import { Invia } from "@/components/Invia";
import { Elenco } from "@/components/Elenco";
import { impostazioneOrdine } from "@/lib/ordinamento";
import { modificaContratto } from "../azioni/locazioni";
import { SceltaTitolare } from "@/components/SceltaTitolare";

export const metadata = { title: "Contratti" };

export default async function Contratti({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { p, oggi, titolare } = await contesto();
  const vista = sp.vista ?? "attivi";
  const ritorno = `/contratti?vista=${vista}`;
  const lista = p.contratti
    .filter((c) => quotaReddito(p, c.unitaId, titolare, oggi) > 0 || !titolare)
    .filter((c) => (vista === "attivi" ? contrattoAttivoAl(c, oggi) || c.dataInizio > oggi : vista === "cessati" ? !contrattoAttivoAl(c, oggi) && c.dataInizio <= oggi : true))
    .sort((a, b) => (immobileDiUnita(p, a.unitaId)?.nome ?? "").localeCompare(immobileDiUnita(p, b.unitaId)?.nome ?? ""));
  const totale = lista.filter((c) => c.profilo !== "breve" && contrattoAttivoAl(c, oggi)).reduce((s, c) => s + canoneAl(p, c.id, oggi) * quotaReddito(p, c.unitaId, titolare, oggi), 0);
  const tra6 = aggiungiMesi(oggi, 6);
  return (
    <>
      <Testata
        titolo="Contratti di locazione"
        sotto={`Canoni attivi: ${euro(totale)} al mese${titolare ? " (quota del titolare)" : ""}`}
        azioni={<><SceltaTitolare soggetti={p.soggetti} attuale={titolare} /><Link className="btn" href="/contratti/nuovo" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Nuovo contratto</Link></>}
      />
      <Messaggio sp={sp} />
      <div className="filters">
        {[["attivi", "Attivi e futuri"], ["cessati", "Conclusi"], ["tutti", "Tutti"]].map(([v, l]) => <Link key={v} href={`?vista=${v}`} className={vista === v ? "on" : ""}>{l}</Link>)}
      </div>
      <Card>
        <Elenco
          imp={impostazioneOrdine(p, "contratti")}
          classe="stack"
          colonne={[{ titolo: "Immobile" }, { titolo: "Contratto" }, { titolo: "Conduttori" }, { titolo: "Scadenza" }, { titolo: "Regime" }, { titolo: "Canone", n: true }]}
          vuoto={<Vuoto>Nessun contratto.</Vuoto>}
          voci={lista.map((c) => {
            const fine = c.cessatoIl ?? c.dataFine;
            const nomeImm = immobileDiUnita(p, c.unitaId)?.nome ?? "";
            return {
              id: c.id, alfa: `${nomeImm} ${c.tipo}`, seq: c.seq,
              celle: [
                <Link key="i" href={`/contratti/${c.id}`}><b>{nomeImm}</b></Link>,
                <>{c.tipo}<div className="sub">{et(c.profilo)} · dal {data(c.dataInizio)}</div></>,
                inquiliniDiContratto(p, c.id, contrattoAttivoAl(c, oggi) ? oggi : undefined).filter((x) => x.ruolo !== "garante").map((x) => x.inquilino.nome).join(", ") || "–",
                <>{c.profilo === "breve" ? "–" : data(fine)} {c.cessatoIl ? <Tag>Cessato</Tag> : c.profilo !== "breve" && fine <= tra6 ? <Tag tono="w">Entro 6 mesi</Tag> : null}</>,
                `${et(c.regime)}${c.aliquotaCedolare && c.regime === "cedolare" ? ` ${c.aliquotaCedolare}%` : ""}`,
                c.profilo === "breve" ? "a prenotazione" : euro(canoneAl(p, c.id, contrattoAttivoAl(c, oggi) ? oggi : fine)),
              ],
              modulo: (
                <form action={modificaContratto} className="form">
                  <Ritorno a={ritorno} /><input type="hidden" name="id" value={c.id} />
                  <CampiContratto v={c} />
                  <p className="note full">Canone, persone e garanzie si modificano nella <Link href={`/contratti/${c.id}`}>scheda del contratto</Link>.</p>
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
