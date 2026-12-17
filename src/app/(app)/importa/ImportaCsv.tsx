"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Analisi, Elemento, Scelta } from "@/lib/importazione/analisi";
import { istruzioniLlm, type Modello } from "@/lib/importazione/modelli";
import { anteprimaCsv, importaCsv } from "../azioni/importazione";

/** Legge il file come UTF-8; se non lo è (CSV salvato da Excel), come Windows-1252. */
async function leggiFile(f: File): Promise<string> {
  const buf = await f.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("windows-1252").decode(buf);
  }
}

const ETICHETTE_SCELTA: Record<Scelta, string> = { salta: "Salta", aggiorna: "Aggiorna", crea: "Crea comunque" };

export function ImportaCsv({ m }: { m: Modello }) {
  const router = useRouter();
  const [testo, setTesto] = useState("");
  const [nomeFile, setNomeFile] = useState("");
  const [analisi, setAnalisi] = useState<Analisi | null>(null);
  const [scelte, setScelte] = useState<Record<string, Scelta>>({});
  const [unita, setUnita] = useState<Record<string, string>>({});
  const [scadenze, setScadenze] = useState(false);
  const [errore, setErrore] = useState("");
  const [ok, setOk] = useState("");
  const [istruzioni, setIstruzioni] = useState<"" | "copiate" | "mostra">("");
  const [pending, start] = useTransition();

  const cambiaTesto = (t: string, nome = "") => {
    setTesto(t);
    setNomeFile(nome);
    setAnalisi(null);
    setScelte({});
    setErrore("");
    setOk("");
  };

  const anteprima = () =>
    start(async () => {
      setErrore("");
      setOk("");
      const r = await anteprimaCsv(m.id, testo);
      if (r.errore) setErrore(r.errore);
      setAnalisi(r.analisi ?? null);
      setScelte({});
      setUnita(Object.fromEntries((r.analisi?.elementi ?? []).filter((e) => e.unita).map((e) => [e.chiave, e.unita!.proposta ?? ""])));
    });

  const importa = () =>
    start(async () => {
      const r = await importaCsv(m.id, testo, scelte, { scadenzePassate: scadenze, unita });
      if (r.errore) setErrore(r.errore);
      else {
        setOk(r.ok ?? "Fatto.");
        setAnalisi(null);
        setTesto("");
        setNomeFile("");
        router.refresh();
      }
    });

  const copia = async () => {
    try {
      await navigator.clipboard.writeText(istruzioniLlm(m));
      setIstruzioni("copiate");
    } catch {
      setIstruzioni("mostra");
    }
  };

  const el = analisi?.elementi ?? [];
  const conErrori = el.filter((e) => e.errori.length);
  const conflitti = el.filter((e) => e.conflitto && !e.errori.length);
  const nuovi = el.filter((e) => !e.conflitto && !e.errori.length);
  const daScegliere = conflitti.filter((e) => !scelte[e.chiave]);
  const bloccato = !analisi || !el.length || !!analisi.errori.length || conErrori.length > 0 || daScegliere.length > 0;
  const conta = (s: Scelta) => conflitti.filter((e) => scelte[e.chiave] === s).length;
  const senzaImmobile = el.filter((e) => e.unita && !e.errori.length && !unita[e.chiave] && (!e.conflitto || scelte[e.chiave] === "crea")).length;
  const tutti = (s: Scelta) =>
    setScelte(Object.fromEntries(conflitti.map((e) => [e.chiave, s === "aggiorna" && e.aggiornaNo ? (scelte[e.chiave] ?? "salta") : s])));

  return (
    <div>
      <div className="actions">
        <a className="btn sm ghost" style={{ textDecoration: "none" }} href={`/importa/modello/${m.id}`} download>Scarica modello vuoto</a>
        <a className="btn sm ghost" style={{ textDecoration: "none" }} href={`/importa/modello/${m.id}?esempio=1`} download>Scarica esempio</a>
        <button type="button" className="btn sm ghost" onClick={copia}>Copia istruzioni per LLM</button>
      </div>
      {istruzioni === "copiate" && <p className="note pill-ok">Istruzioni copiate: incollale nel tuo LLM insieme ai documenti (visure, atti, riparti…).</p>}
      {istruzioni === "mostra" && (
        <label className="mt" style={{ display: "block" }}>
          Copia questo testo e incollalo nel tuo LLM insieme ai documenti:
          <textarea readOnly rows={10} value={istruzioniLlm(m)} onFocus={(e) => e.currentTarget.select()} style={{ width: "100%" }} />
        </label>
      )}

      <div className="form mt">
        <label>
          File CSV
          <input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={async (e) => { const f = e.target.files?.[0]; if (f) cambiaTesto(await leggiFile(f), f.name); }} />
        </label>
        <label className="full">
          oppure incolla qui il CSV (anche la risposta intera dell&apos;LLM)
          <textarea rows={4} value={nomeFile ? "" : testo} placeholder={nomeFile ? `File: ${nomeFile}` : m.colonne.slice(0, 4).map((c) => c.nome).join(";") + ";…"} onChange={(e) => cambiaTesto(e.target.value)} />
        </label>
        <div>
          <button type="button" className="btn" disabled={!testo.trim() || pending} onClick={anteprima}>{pending && !analisi ? "Attendi…" : "Anteprima"}</button>
        </div>
      </div>

      {errore && <div className="avviso err mt">{errore}</div>}
      {ok && <div className="avviso ok mt">{ok}</div>}

      {analisi && (
        <div className="mt">
          {analisi.errori.map((x) => <div key={x} className="avviso err">{x}</div>)}
          {analisi.avvisi.map((x) => <div key={x} className="avviso">{x}</div>)}
          {!!el.length && (
            <p>
              Righe lette: <b>{el.length}</b> {m.id === "rate" ? (el.length === 1 ? "rata" : "rate") : el.length === 1 ? "elemento" : "elementi"} — {nuovi.length} da creare, {conflitti.length} già presenti
              {conErrori.length > 0 && <span className="pill-m">, {conErrori.length} con errori da correggere nel file</span>}.
            </p>
          )}
          {conflitti.length > 1 && (
            <div className="actions" style={{ alignItems: "center" }}>
              <span className="sub">Per tutti i già presenti:</span>
              {(["salta", "aggiorna", "crea"] as Scelta[]).map((s) => (
                <button key={s} type="button" className="btn sm ghost" onClick={() => tutti(s)}>{ETICHETTE_SCELTA[s]}</button>
              ))}
            </div>
          )}
          <div className="grid mt">
            {el.map((e) => (
              <Voce
                key={e.chiave}
                e={e}
                scelta={scelte[e.chiave]}
                onScelta={(s) => setScelte({ ...scelte, [e.chiave]: s })}
                opzioniUnita={analisi.opzioniUnita}
                unita={unita[e.chiave] ?? ""}
                onUnita={(u) => setUnita({ ...unita, [e.chiave]: u })}
              />
            ))}
          </div>
          {m.id === "contratti" && nuovi.length + conta("crea") > 0 && (
            <>
              {senzaImmobile > 0 && <p className="note">{senzaImmobile === 1 ? "1 contratto resterà" : `${senzaImmobile} contratti resteranno`} senza immobile: {senzaImmobile === 1 ? "lo" : "li"} troverai in Contratti, «Da assegnare».</p>}
              <label className="mt" style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input type="checkbox" checked={scadenze} onChange={(e) => setScadenze(e.target.checked)} />
                Contratti già in essere: considera incassati i canoni passati e fatti gli adempimenti passati (resta in sospeso solo da oggi in poi)
              </label>
            </>
          )}
          {m.id === "immobili" && nuovi.length + conta("crea") > 0 && (
            <label className="mt" style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="checkbox" checked={scadenze} onChange={(e) => setScadenze(e.target.checked)} />
              IMU degli anni passati già pagata: non mostrare come arretrate le scadenze passate dei nuovi immobili
            </label>
          )}
          <div className="actions mt" style={{ alignItems: "center" }}>
            <button type="button" className="btn" disabled={bloccato || pending} onClick={importa}>
              {pending ? "Importazione…" : `Importa (${nuovi.length + conta("crea")} da creare, ${conta("aggiorna")} da aggiornare, ${conta("salta")} da saltare)`}
            </button>
            {bloccato && el.length > 0 && (
              <span className="sub">
                {conErrori.length || analisi.errori.length ? "Correggi gli errori nel file e rifai l'anteprima." : daScegliere.length ? `Scegli cosa fare per ${daScegliere.length === 1 ? "l'elemento già presente" : `i ${daScegliere.length} elementi già presenti`}.` : ""}
              </span>
            )}
          </div>
          <p className="note">Si salva tutto insieme o niente. Fino a quando non premi Importa non viene modificato nulla.</p>
        </div>
      )}
    </div>
  );
}

function Voce({ e, scelta, onScelta, opzioniUnita, unita, onUnita }: {
  e: Elemento; scelta?: Scelta; onScelta: (s: Scelta) => void;
  opzioniUnita?: [string, string][]; unita: string; onUnita: (u: string) => void;
}) {
  const tono = e.errori.length ? "m" : e.conflitto ? "w" : "o";
  return (
    <div className="card" style={{ padding: 14 }}>
      <div className="head" style={{ marginBottom: 6 }}>
        <b>{e.titolo}</b>
        <span>
          <span className={`tag ${tono}`}>{e.errori.length ? "Errori" : e.conflitto ? "Già presente" : "Nuovo"}</span>{" "}
          <span className="sub">riga {e.righe.length > 1 ? `${e.righe[0]}–${e.righe.at(-1)}` : e.righe[0]}</span>
        </span>
      </div>
      {e.dettagli.map((d, i) => <div key={i} className="sub">{d}</div>)}
      {e.unita && !e.errori.length && (
        <label className="mt" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          Immobile
          <select value={unita} onChange={(x) => onUnita(x.target.value)} style={{ width: "auto", maxWidth: "100%" }}>
            <option value="">— da assegnare dopo —</option>
            {(opzioniUnita ?? []).map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
          </select>
          {e.unita.proposta && unita === e.unita.proposta && <span className="sub">proposto dal file</span>}
        </label>
      )}
      {e.errori.length > 0 && <ul className="pill-m" style={{ margin: "8px 0 0" }}>{e.errori.map((x) => <li key={x}>{x}</li>)}</ul>}
      {e.avvisi.length > 0 && <ul style={{ margin: "8px 0 0", color: "var(--warn)" }}>{e.avvisi.map((x) => <li key={x}>{x}</li>)}</ul>}
      {e.conflitto && !e.errori.length && (
        <div className="extract" style={{ margin: "10px 0 0" }}>
          <div>{e.conflitto}</div>
          <div className="actions mt" role="radiogroup">
            {(["salta", "aggiorna", "crea"] as Scelta[]).map((s) => (
              <label key={s} style={{ display: "flex", gap: 6, alignItems: "center", opacity: s === "aggiorna" && e.aggiornaNo ? 0.5 : 1 }}>
                <input type="radio" name={`scelta-${e.chiave}`} checked={scelta === s} disabled={s === "aggiorna" && !!e.aggiornaNo} onChange={() => onScelta(s)} />
                {ETICHETTE_SCELTA[s]}
              </label>
            ))}
          </div>
          {e.aggiornaNo ? (
            <div className="sub mt">Aggiorna non disponibile: {e.aggiornaNo}</div>
          ) : (
            <div className="mt">
              <div className="sub"><b>Se aggiorni:</b></div>
              <ul className="sub" style={{ margin: "4px 0 0" }}>{e.seAggiorna.map((x, i) => <li key={i}>{x}</li>)}</ul>
            </div>
          )}
          {scelta === "crea" && <div className="sub mt">Verrà creato un doppione: usalo solo se è davvero un elemento diverso.</div>}
        </div>
      )}
    </div>
  );
}
