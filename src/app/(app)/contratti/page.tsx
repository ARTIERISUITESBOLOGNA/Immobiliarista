import { CellaDisdetta, CellaScadenza } from "@/components/rinnovo";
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
import { assegnaContratto, eliminaContrattoDaAssegnare, modificaContratto } from "../azioni/locazioni";
import type { Portafoglio } from "@/lib/portafoglio";
import { Opzioni } from "@/components/ui";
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
  return (
    <>
      <Testata
        titolo="Contratti di locazione"
        sotto={`Canoni attivi: ${euro(totale)} al mese${titolare ? " (quota del titolare)" : ""}`}
        azioni={<><SceltaTitolare soggetti={p.soggetti} attuale={titolare} /><Link className="btn" href="/contratti/nuovo" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Nuovo contratto</Link></>}
      />
      <Messaggio sp={sp} />
      {p.daAssegnare.contratti.length > 0 && <DaAssegnare p={p} ritorno={ritorno} />}
      <div className="filters">
        {[["attivi", "Attivi e futuri"], ["cessati", "Conclusi"], ["tutti", "Tutti"]].map(([v, l]) => <Link key={v} href={`?vista=${v}`} className={vista === v ? "on" : ""}>{l}</Link>)}
      </div>
      <Card>
        <Elenco
          imp={impostazioneOrdine(p, "contratti")}
          classe="stack"
          colonne={[{ titolo: "Immobile" }, { titolo: "Contratto" }, { titolo: "Conduttori" }, { titolo: "Prossima scadenza" }, { titolo: "Disdetta entro" }, { titolo: "Regime" }, { titolo: "Canone", n: true }]}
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
                <CellaScadenza key="s" c={c} oggi={oggi} />,
                <CellaDisdetta key="d" c={c} oggi={oggi} />,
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

/** Contratti importati senza immobile: si sceglie l'unità dal menu e si assegna. */
function DaAssegnare({ p, ritorno }: { p: Portafoglio; ritorno: string }) {
  const unita: [string, string][] = p.unita
    .map((u) => ({ u, i: p.immobili.find((x) => x.id === u.immobileId) }))
    .filter((x) => x.i && !x.i.archiviatoIl)
    .sort((a, b) => a.i!.nome.localeCompare(b.i!.nome) || a.u.etichetta.localeCompare(b.u.etichetta))
    .map(({ u, i }) => [u.id, p.unita.filter((x) => x.immobileId === i!.id).length > 1 ? `${i!.nome} · ${u.etichetta}` : i!.nome]);
  const nome = (id: string) => p.inquilini.find((i) => i.id === id)?.nome ?? "?";
  return (
    <Card titolo={`Contratti da assegnare a un immobile (${p.daAssegnare.contratti.length})`} className="mt">
      <p className="note" style={{ marginTop: 0 }}>Importati senza immobile: finché non li assegni non compaiono in scadenzario, cash flow e fisco.</p>
      {p.daAssegnare.contratti.map((c) => {
        const persone = p.daAssegnare.persone.filter((x) => x.contrattoId === c.id);
        const canoni = p.daAssegnare.canoni.filter((x) => x.contrattoId === c.id).sort((a, b) => b.dal.localeCompare(a.dal));
        const garanzie = p.daAssegnare.garanzie.filter((x) => x.contrattoId === c.id);
        return (
          <div key={c.id} className="ev" style={{ paddingTop: 12 }}>
            <b>{c.tipo}</b> · {et(c.profilo)} · dal {data(c.dataInizio)}{c.profilo === "breve" ? "" : ` al ${data(c.dataFine)}`}
            <div className="sub">
              {[
                persone.map((x) => `${nome(x.inquilinoId)} (${et(x.ruolo).toLowerCase()})`).join(", ") || "Nessuna persona",
                canoni[0] && `canone ${euro(canoni[0].importoMensile)}`,
                `${et(c.regime)}${c.aliquotaCedolare ? ` ${c.aliquotaCedolare}%` : ""}`,
                garanzie.length ? garanzie.map((g) => `${et(g.tipo).toLowerCase()} ${euro(g.importo)}`).join(", ") : null,
                c.note,
              ].filter(Boolean).join(" · ")}
            </div>
            <form action={assegnaContratto} className="form mt">
              <Ritorno a={ritorno} /><input type="hidden" name="id" value={c.id} />
              <label>Immobile<select name="unitaId" required><Opzioni vuota="Scegli l'immobile" voci={unita} /></select></label>
              <label className="chk full"><input type="checkbox" name="aggiornaStato" />Aggiungi il periodo &quot;locato&quot; (o affitto breve) nei periodi dell&apos;immobile</label>
              <label className="chk full"><input type="checkbox" name="passateGestite" defaultChecked />Considera già incassati i canoni passati (resta in sospeso solo da oggi in poi)</label>
              <div className="act"><Invia>Assegna</Invia></div>
            </form>
            <form action={eliminaContrattoDaAssegnare} className="mt"><Ritorno a={ritorno} /><input type="hidden" name="id" value={c.id} /><Invia className="link" conferma="Eliminare questo contratto importato?">Elimina contratto</Invia></form>
          </div>
        );
      })}
    </Card>
  );
}
