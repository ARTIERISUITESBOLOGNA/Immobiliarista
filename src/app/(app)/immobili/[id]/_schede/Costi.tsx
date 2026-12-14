import { costoInvestito, valoreRiferimento } from "@/lib/calcoli";
import { VOCI_ACQUISTO } from "@/db/schema";
import { euro, data, et } from "@/lib/formato";
import { Aggiungi, Card, KV, Opzioni, Tag, Vuoto } from "@/components/ui";
import { Ritorno } from "@/components/campi";
import { Invia } from "@/components/Invia";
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

export function Costi({ ctx: { p, oggi }, imm, ritorno }: PropsScheda) {
  const costi = p.costi.filter((c) => c.immobileId === imm.id).sort((a, b) => a.data.localeCompare(b.data));
  const man = p.manutenzioni.filter((m) => m.immobileId === imm.id).sort((a, b) => b.data.localeCompare(a.data));
  const val = p.valutazioni.filter((v) => v.immobileId === imm.id).sort((a, b) => b.data.localeCompare(a.data));
  const mutui = p.mutui.filter((m) => m.immobileId === imm.id);
  const inv = costoInvestito(p, imm.id);
  const rif = valoreRiferimento(p, imm.id);
  const plus = rif ? rif.valore - inv.totale : null;
  const hid = <input type="hidden" name="immobileId" value={imm.id} />;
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
        {costi.length ? (
          <table>
            <thead><tr><th>Data</th><th>Voce</th><th>Dettaglio</th><th className="n">Importo</th><th></th></tr></thead>
            <tbody>
              {costi.map((c) => (
                <tr key={c.id}><td>{data(c.data)}</td><td>{et(c.voce)}</td><td>{[c.descrizione, c.fornitore].filter(Boolean).join(" · ")}</td><td className="n">{euro(c.importo)}</td><td className="right"><Elimina tipo="costo" id={c.id} ritorno={ritorno} /></td></tr>
              ))}
              <tr style={{ fontWeight: 700 }}><td colSpan={3}>Totale</td><td className="n">{euro(inv.acquisto)}</td><td /></tr>
            </tbody>
          </table>
        ) : <Vuoto>Nessun costo registrato.</Vuoto>}
        <Aggiungi label="Aggiungi costo di acquisto">
          <form action={aggiungiCosto} className="form">
            <Ritorno a={ritorno} />{hid}
            <label>Voce<select name="voce"><Opzioni voci={VOCI_ACQUISTO.map((v) => [v, et(v)])} /></select></label>
            <label>Data<input type="date" name="data" required defaultValue={costi[0]?.data ?? oggi} /></label>
            <label>Importo (€)<input type="number" step="0.01" name="importo" required /></label>
            <label>Fornitore<input name="fornitore" /></label>
            <label className="full">Descrizione<input name="descrizione" /></label>
            <div className="act"><Invia>Aggiungi</Invia></div>
          </form>
        </Aggiungi>
      </Card>

      <Card titolo="Manutenzioni e lavori">
        {man.length ? (
          <div className="scroll">
            <table className="stack">
              <thead><tr><th>Data</th><th>Intervento</th><th>A carico</th><th className="n">Importo</th><th>Prossima</th><th></th></tr></thead>
              <tbody>
                {man.map((m) => (
                  <tr key={m.id}>
                    <td>{data(m.data)}</td>
                    <td>{m.descrizione}<div className="sub">{[m.fornitore, m.bonus].filter(Boolean).join(" · ")}</div>{m.straordinaria && <Tag tono="w">Straordinaria</Tag>} {m.capitalizzata && <Tag tono="o">Capitalizzata</Tag>}</td>
                    <td>{et(m.aCarico)}</td>
                    <td className="n">{euro(m.importo)}</td>
                    <td>{m.prossimaScadenza ? data(m.prossimaScadenza) : ""}</td>
                    <td className="right"><Elimina tipo="manutenzione" id={m.id} ritorno={ritorno} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Vuoto>Nessun intervento.</Vuoto>}
        <Aggiungi label="Aggiungi intervento">
          <form action={aggiungiManutenzione} className="form">
            <Ritorno a={ritorno} />{hid}
            <label>Data<input type="date" name="data" required defaultValue={oggi} /></label>
            <label className="full">Descrizione<input name="descrizione" required /></label>
            <label>Fornitore<input name="fornitore" /></label>
            <label>Importo (€)<input type="number" step="0.01" name="importo" required /></label>
            <label>A carico di<select name="aCarico"><Opzioni voci={[["proprietario", "Proprietario"], ["inquilino", "Inquilino"], ["condominio", "Condominio"]]} /></select></label>
            <label>Bonus fiscale<input name="bonus" placeholder="es. Bonus ristrutturazione, 10 rate" /></label>
            <label>Prossima scadenza<input type="date" name="prossimaScadenza" /></label>
            <label className="chk"><input type="checkbox" name="straordinaria" />Straordinaria</label>
            <label className="chk"><input type="checkbox" name="capitalizzata" />Aumenta il costo investito</label>
            <div className="act"><Invia>Aggiungi</Invia></div>
          </form>
        </Aggiungi>
      </Card>

      <Card titolo="Valore di mercato">
        {val.length ? (
          <table>
            <thead><tr><th>Data</th><th>Fonte</th><th className="n">Valore</th><th>Note</th><th></th></tr></thead>
            <tbody>
              {val.map((v) => (
                <tr key={v.id}>
                  <td>{data(v.data)}</td>
                  <td>{et(v.fonte)} {v.id === rif?.id && <Tag tono="o">Riferimento</Tag>}</td>
                  <td className="n">{euro(v.valore)}{v.valoreMin && v.valoreMax ? <div className="sub">{euro(v.valoreMin)} – {euro(v.valoreMax)}</div> : null}</td>
                  <td>{v.note ?? ""}</td>
                  <td className="right">
                    {v.id !== rif?.id && (
                      <form action={impostaRiferimento} className="inline">
                        <Ritorno a={ritorno} />{hid}<input type="hidden" name="id" value={v.id} />
                        <Invia className="link">Usa come riferimento</Invia>
                      </form>
                    )}{" "}
                    <Elimina tipo="valutazione" id={v.id} ritorno={ritorno} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Vuoto>Nessuna valutazione.</Vuoto>}
        <p className="note">La stima automatica da quotazioni OMI arriverà nella fase 2; per ora puoi inserirla come fonte &quot;Stima OMI&quot; con minimo e massimo.</p>
        <Aggiungi label="Aggiungi valutazione">
          <form action={aggiungiValutazione} className="form">
            <Ritorno a={ritorno} />{hid}
            <label>Data<input type="date" name="data" required defaultValue={oggi} /></label>
            <label>Fonte<select name="fonte"><Opzioni voci={[["manuale", "Stima manuale"], ["perizia", "Perizia"], ["omi", "Stima OMI"]]} /></select></label>
            <label>Valore (€)<input type="number" step="1" name="valore" required /></label>
            <label>Minimo (€)<input type="number" step="1" name="valoreMin" /></label>
            <label>Massimo (€)<input type="number" step="1" name="valoreMax" /></label>
            <label className="full">Note<input name="note" /></label>
            <label className="chk"><input type="checkbox" name="riferimento" defaultChecked />Usa come valore di riferimento</label>
            <div className="act"><Invia>Aggiungi</Invia></div>
          </form>
        </Aggiungi>
      </Card>

      <Card titolo="Mutui">
        {mutui.length ? (
          <table>
            <thead><tr><th>Banca</th><th>Periodo</th><th className="n">Importo iniziale</th><th className="n">Rata</th><th></th></tr></thead>
            <tbody>
              {mutui.map((m) => (
                <tr key={m.id}><td>{m.banca}</td><td>{data(m.dataInizio)} – {data(m.dataFine)}</td><td className="n">{euro(m.importoIniziale)}</td><td className="n">{euro(m.rataMensile)} il giorno {m.giornoRata}</td><td className="right"><Elimina tipo="mutuo" id={m.id} ritorno={ritorno} /></td></tr>
              ))}
            </tbody>
          </table>
        ) : <Vuoto>Nessun mutuo.</Vuoto>}
        <Aggiungi label="Aggiungi mutuo">
          <form action={aggiungiMutuo} className="form">
            <Ritorno a={ritorno} />{hid}
            <label>Banca<input name="banca" required /></label>
            <label>Intestatario<select name="soggettoId"><Opzioni vuota="—" voci={p.soggetti.map((s) => [s.id, s.nome])} /></select></label>
            <label>Importo iniziale (€)<input type="number" step="0.01" name="importoIniziale" /></label>
            <label>Rata mensile (€)<input type="number" step="0.01" name="rataMensile" required /></label>
            <label>Giorno della rata<input type="number" min="1" max="31" name="giornoRata" defaultValue={1} /></label>
            <label>Prima rata<input type="date" name="dataInizio" required /></label>
            <label>Ultima rata<input type="date" name="dataFine" required /></label>
            <div className="act"><Invia>Aggiungi</Invia></div>
          </form>
        </Aggiungi>
      </Card>
    </div>
  );
}
