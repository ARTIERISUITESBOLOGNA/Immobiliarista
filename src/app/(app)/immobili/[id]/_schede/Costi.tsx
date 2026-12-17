import { costoInvestito, valoreRiferimento } from "@/lib/calcoli";
import { VOCI_ACQUISTO } from "@/db/schema";
import { euro, euroC, data, et, numIt } from "@/lib/formato";
import { impostazioneOrdine } from "@/lib/ordinamento";
import { Aggiungi, Card, KV, Opzioni, Tag, Vuoto } from "@/components/ui";
import { Ritorno } from "@/components/campi";
import { Invia } from "@/components/Invia";
import { Elenco } from "@/components/Elenco";
import { aggiungiCosto, aggiungiManutenzione, aggiungiMutuo, aggiungiValutazione, elimina, impostaRiferimento } from "../../../azioni/immobili";
import type { PropsScheda } from "./tipi";

function Elimina({ tipo, id, ritorno }: { tipo: string; id: string; ritorno: string }) {
  return (
    <form action={elimina} className="inline">
      <Ritorno a={ritorno} />
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="id" value={id} />
      <Invia className="link" conferma="Eliminare questa registrazione?">Elimina</Invia>
    </form>
  );
}

type Costo = PropsScheda["ctx"]["p"]["costi"][number];
type Man = PropsScheda["ctx"]["p"]["manutenzioni"][number];
type Val = PropsScheda["ctx"]["p"]["valutazioni"][number];
type Mutuo = PropsScheda["ctx"]["p"]["mutui"][number];

/** Un modulo usato sia per aggiungere sia per modificare: con `v` diventa la modifica di quella voce. */
function Modulo({ action, ritorno, immobileId, v, children, etichetta }: { action: (fd: FormData) => Promise<void>; ritorno: string; immobileId: string; v?: { id: string }; children: React.ReactNode; etichetta: string }) {
  return (
    <form action={action} className="form">
      <Ritorno a={ritorno} />
      <input type="hidden" name="immobileId" value={immobileId} />
      {v && <input type="hidden" name="id" value={v.id} />}
      {children}
      <div className="act"><Invia>{v ? "Salva" : etichetta}</Invia></div>
    </form>
  );
}

function CampiCosto({ v, oggi }: { v?: Costo; oggi: string }) {
  return (
    <>
      <label>Voce<select name="voce" defaultValue={v?.voce}><Opzioni voci={VOCI_ACQUISTO.map((x) => [x, et(x)])} /></select></label>
      <label>Data<input type="date" name="data" required defaultValue={v?.data ?? oggi} /></label>
      <label>Importo (€)<input inputMode="decimal" autoComplete="off" name="importo" required defaultValue={numIt(v?.importo)} placeholder="1.234,56" /></label>
      <label>Fornitore<input name="fornitore" defaultValue={v?.fornitore ?? ""} /></label>
      <label className="full">Descrizione<input name="descrizione" defaultValue={v?.descrizione ?? ""} /></label>
    </>
  );
}

function CampiManutenzione({ v, oggi }: { v?: Man; oggi: string }) {
  return (
    <>
      <label>Data<input type="date" name="data" required defaultValue={v?.data ?? oggi} /></label>
      <label className="full">Descrizione<input name="descrizione" required defaultValue={v?.descrizione ?? ""} /></label>
      <label>Fornitore<input name="fornitore" defaultValue={v?.fornitore ?? ""} /></label>
      <label>Importo (€)<input inputMode="decimal" autoComplete="off" name="importo" required defaultValue={numIt(v?.importo)} placeholder="1.234,56" /></label>
      <label>A carico di<select name="aCarico" defaultValue={v?.aCarico ?? "proprietario"}><Opzioni voci={[["proprietario", "Proprietario"], ["inquilino", "Inquilino"], ["condominio", "Condominio"]]} /></select></label>
      <label>Bonus fiscale<input name="bonus" placeholder="es. Bonus ristrutturazione, 10 rate" defaultValue={v?.bonus ?? ""} /></label>
      <label>Prossima scadenza<input type="date" name="prossimaScadenza" defaultValue={v?.prossimaScadenza ?? ""} /></label>
      <label className="chk"><input type="checkbox" name="straordinaria" defaultChecked={v?.straordinaria} />Straordinaria</label>
      <label className="chk"><input type="checkbox" name="capitalizzata" defaultChecked={v?.capitalizzata} />Aumenta il costo investito</label>
    </>
  );
}

function CampiValutazione({ v, oggi }: { v?: Val; oggi: string }) {
  const fonti: [string, string][] = [["manuale", "Stima manuale"], ["perizia", "Perizia"], ["omi", "Stima OMI"], ...(v?.fonte === "acquisto" ? [["acquisto", "Prezzo di acquisto"] as [string, string]] : [])];
  return (
    <>
      <label>Data<input type="date" name="data" required defaultValue={v?.data ?? oggi} /></label>
      <label>Fonte<select name="fonte" defaultValue={v?.fonte ?? "manuale"}><Opzioni voci={fonti} /></select></label>
      <label>Valore (€)<input inputMode="decimal" autoComplete="off" name="valore" required defaultValue={numIt(v?.valore)} placeholder="250.000" /></label>
      <label>Minimo (€)<input inputMode="decimal" autoComplete="off" name="valoreMin" defaultValue={numIt(v?.valoreMin)} /></label>
      <label>Massimo (€)<input inputMode="decimal" autoComplete="off" name="valoreMax" defaultValue={numIt(v?.valoreMax)} /></label>
      <label className="full">Note<input name="note" defaultValue={v?.note ?? ""} /></label>
    </>
  );
}

function CampiMutuo({ v, soggetti }: { v?: Mutuo; soggetti: { id: string; nome: string }[] }) {
  return (
    <>
      <label>Banca<input name="banca" required defaultValue={v?.banca ?? ""} /></label>
      <label>Intestatario<select name="soggettoId" defaultValue={v?.soggettoId ?? ""}><Opzioni vuota="—" voci={soggetti.map((s) => [s.id, s.nome])} /></select></label>
      <label>Importo iniziale (€)<input inputMode="decimal" autoComplete="off" name="importoIniziale" defaultValue={numIt(v?.importoIniziale)} /></label>
      <label>Rata mensile (€)<input inputMode="decimal" autoComplete="off" name="rataMensile" required defaultValue={numIt(v?.rataMensile)} /></label>
      <label>Giorno della rata<input inputMode="numeric" autoComplete="off" name="giornoRata" defaultValue={numIt(v?.giornoRata ?? 1)} /></label>
      <label>Prima rata<input type="date" name="dataInizio" required defaultValue={v?.dataInizio ?? ""} /></label>
      <label>Ultima rata<input type="date" name="dataFine" required defaultValue={v?.dataFine ?? ""} /></label>
    </>
  );
}

export function Costi({ ctx: { p, oggi }, imm, ritorno }: PropsScheda) {
  const costi = p.costi.filter((c) => c.immobileId === imm.id).sort((a, b) => a.data.localeCompare(b.data));
  const man = p.manutenzioni.filter((m) => m.immobileId === imm.id).sort((a, b) => b.data.localeCompare(a.data));
  const val = p.valutazioni.filter((v) => v.immobileId === imm.id).sort((a, b) => b.data.localeCompare(a.data));
  const mutui = p.mutui.filter((m) => m.immobileId === imm.id);
  const inv = costoInvestito(p, imm.id);
  const rif = valoreRiferimento(p, imm.id);
  const plus = rif ? rif.valore - inv.totale : null;
  const mod = { ritorno, immobileId: imm.id };
  return (
    <div className="grid">
      <Card titolo="Riepilogo">
        <KV voci={[
          ["Costi di acquisto", euro(inv.acquisto)],
          ["Lavori capitalizzati", euro(inv.capitalizzate)],
          ["Costo investito", euro(inv.totale)],
          ["Valore di riferimento", euro(rif?.valore)],
          ["Plusvalenza latente", plus == null ? "–" : <span className={plus >= 0 ? "pill-ok" : "pill-m"}>{euro(plus)}</span>],
        ]} />
      </Card>

      <Card titolo="Costi di acquisto">
        <Elenco
          imp={impostazioneOrdine(p, `costi:${imm.id}`)}
          colonne={[{ titolo: "Data" }, { titolo: "Voce" }, { titolo: "Dettaglio" }, { titolo: "Importo", n: true }]}
          voci={costi.map((c) => ({
            id: c.id, alfa: et(c.voce), seq: c.seq,
            celle: [data(c.data), et(c.voce), [c.descrizione, c.fornitore].filter(Boolean).join(" · "), euroC(c.importo)],
            modulo: <Modulo action={aggiungiCosto} {...mod} v={c} etichetta="Salva"><CampiCosto v={c} oggi={oggi} /></Modulo>,
            azioni: <Elimina tipo="costo" id={c.id} ritorno={ritorno} />,
          }))}
          piede={["Totale", "", "", euroC(inv.acquisto)]}
          vuoto={<Vuoto>Nessun costo registrato.</Vuoto>}
        />
        <Aggiungi label="Aggiungi costo di acquisto">
          <Modulo action={aggiungiCosto} {...mod} etichetta="Aggiungi"><CampiCosto oggi={costi[0]?.data ?? oggi} /></Modulo>
        </Aggiungi>
      </Card>

      <Card titolo="Manutenzioni e lavori">
        <Elenco
          imp={impostazioneOrdine(p, `manutenzioni:${imm.id}`)}
          classe="stack"
          colonne={[{ titolo: "Data" }, { titolo: "Intervento" }, { titolo: "A carico" }, { titolo: "Importo", n: true }, { titolo: "Prossima" }]}
          voci={man.map((m) => ({
            id: m.id, alfa: m.descrizione, seq: m.seq,
            celle: [
              data(m.data),
              <>{m.descrizione}<div className="sub">{[m.fornitore, m.bonus].filter(Boolean).join(" · ")}</div>{m.straordinaria && <Tag tono="w">Straordinaria</Tag>} {m.capitalizzata && <Tag tono="o">Capitalizzata</Tag>}</>,
              et(m.aCarico), euroC(m.importo), m.prossimaScadenza ? data(m.prossimaScadenza) : "",
            ],
            modulo: <Modulo action={aggiungiManutenzione} {...mod} v={m} etichetta="Salva"><CampiManutenzione v={m} oggi={oggi} /></Modulo>,
            azioni: <Elimina tipo="manutenzione" id={m.id} ritorno={ritorno} />,
          }))}
          vuoto={<Vuoto>Nessun intervento.</Vuoto>}
        />
        <Aggiungi label="Aggiungi intervento">
          <Modulo action={aggiungiManutenzione} {...mod} etichetta="Aggiungi"><CampiManutenzione oggi={oggi} /></Modulo>
        </Aggiungi>
      </Card>

      <Card titolo="Valore di mercato">
        <Elenco
          imp={impostazioneOrdine(p, `valutazioni:${imm.id}`)}
          colonne={[{ titolo: "Data" }, { titolo: "Fonte" }, { titolo: "Valore", n: true }, { titolo: "Note" }]}
          voci={val.map((v) => ({
            id: v.id, alfa: et(v.fonte), seq: v.seq,
            celle: [
              data(v.data),
              <>{et(v.fonte)} {v.id === rif?.id && <Tag tono="o">Riferimento</Tag>}</>,
              <>{euro(v.valore)}{v.valoreMin && v.valoreMax ? <div className="sub">{euro(v.valoreMin)} – {euro(v.valoreMax)}</div> : null}</>,
              v.note ?? "",
            ],
            modulo: <Modulo action={aggiungiValutazione} {...mod} v={v} etichetta="Salva"><CampiValutazione v={v} oggi={oggi} /></Modulo>,
            azioni: (
              <>
                {v.id !== rif?.id && (
                  <form action={impostaRiferimento} className="inline">
                    <Ritorno a={ritorno} /><input type="hidden" name="immobileId" value={imm.id} /><input type="hidden" name="id" value={v.id} />
                    <Invia className="link">Usa come riferimento</Invia>
                  </form>
                )}
                <Elimina tipo="valutazione" id={v.id} ritorno={ritorno} />
              </>
            ),
          }))}
          vuoto={<Vuoto>Nessuna valutazione.</Vuoto>}
        />
        <p className="note">La stima automatica da quotazioni OMI arriverà nella fase 2; per ora puoi inserirla come fonte &quot;Stima OMI&quot; con minimo e massimo.</p>
        <Aggiungi label="Aggiungi valutazione">
          <Modulo action={aggiungiValutazione} {...mod} etichetta="Aggiungi">
            <CampiValutazione oggi={oggi} />
            <label className="chk"><input type="checkbox" name="riferimento" defaultChecked />Usa come valore di riferimento</label>
          </Modulo>
        </Aggiungi>
      </Card>

      <Card titolo="Mutui">
        <Elenco
          imp={impostazioneOrdine(p, `mutui:${imm.id}`)}
          colonne={[{ titolo: "Banca" }, { titolo: "Periodo" }, { titolo: "Importo iniziale", n: true }, { titolo: "Rata", n: true }]}
          voci={mutui.map((m) => ({
            id: m.id, alfa: m.banca, seq: m.seq,
            celle: [m.banca, `${data(m.dataInizio)} – ${data(m.dataFine)}`, euro(m.importoIniziale), `${euro(m.rataMensile)} il giorno ${m.giornoRata}`],
            modulo: <Modulo action={aggiungiMutuo} {...mod} v={m} etichetta="Salva"><CampiMutuo v={m} soggetti={p.soggetti} /></Modulo>,
            azioni: <Elimina tipo="mutuo" id={m.id} ritorno={ritorno} />,
          }))}
          vuoto={<Vuoto>Nessun mutuo.</Vuoto>}
        />
        <Aggiungi label="Aggiungi mutuo">
          <Modulo action={aggiungiMutuo} {...mod} etichetta="Aggiungi"><CampiMutuo soggetti={p.soggetti} /></Modulo>
        </Aggiungi>
      </Card>
    </div>
  );
}
