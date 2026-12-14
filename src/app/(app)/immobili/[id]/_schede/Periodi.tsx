import { data } from "@/lib/formato";
import { aggiungiGiorni, giorniTra } from "@/lib/date";
import { Aggiungi, Card, Tag, TagStato } from "@/components/ui";
import { Ritorno, SelectStato } from "@/components/campi";
import { Invia } from "@/components/Invia";
import { aggiungiPeriodo, cambiaPeriodo, togliPeriodo } from "../../../azioni/immobili";
import type { PropsScheda } from "./tipi";

function durata(dal: string, al: string): string {
  const g = giorniTra(dal, aggiungiGiorni(al, 1));
  if (g < 60) return `${g} giorni`;
  const mesi = Math.round(g / 30.44);
  if (mesi < 24) return `${mesi} mesi`;
  const anni = Math.floor(mesi / 12);
  const resto = mesi % 12;
  return `${anni} anni${resto ? ` e ${resto} mesi` : ""}`;
}

/** Periodi di stato dell'immobile, inseriti a mano: tabella modificabile e riepilogo per stato. */
export function Periodi({ ctx: { p, oggi }, imm, al, ritorno }: PropsScheda) {
  const periodi = p.stati.filter((v) => v.immobileId === imm.id).sort((a, b) => b.dal.localeCompare(a.dal));
  const inizio = imm.dataAcquisto ?? periodi.at(-1)?.dal;
  // Buchi: intervalli senza stato tra acquisto e oggi.
  const ordinati = [...periodi].reverse();
  const buchi: { dal: string; al: string }[] = [];
  let cursore: string | null = inizio ?? null;
  for (const v of ordinati) {
    if (cursore && v.dal > cursore) buchi.push({ dal: cursore, al: aggiungiGiorni(v.dal, -1) });
    if (!v.al) { cursore = null; break; }
    const dopo = aggiungiGiorni(v.al, 1);
    if (!cursore || dopo > cursore) cursore = dopo;
  }
  if (cursore && cursore <= oggi) buchi.push({ dal: cursore, al: oggi });

  return (
    <Card titolo="Periodi (locato, sfitto, …)">
      {periodi.length === 0 ? (
        <p className="empty">Nessun periodo inserito.</p>
      ) : (
        <div className="scroll">
          <table className="stack">
            <thead><tr><th>Stato</th><th>Dal</th><th>Al</th><th>Durata</th><th /></tr></thead>
            <tbody>
              {periodi.map((v) => {
                const inCorso = v.dal <= al && (!v.al || v.al >= al);
                return (
                  <tr key={v.id}>
                    <td data-l="Stato"><TagStato stato={v.stato} /> {inCorso && <Tag tono="o">{al === oggi ? "attuale" : "alla data"}</Tag>}</td>
                    <td data-l="Dal">{data(v.dal)}</td>
                    <td data-l="Al">{v.al ? data(v.al) : "in corso"}</td>
                    <td data-l="Durata">{durata(v.dal, v.al ?? oggi)}</td>
                    <td data-l="">
                      <details className="add inline">
                        <summary>Modifica</summary>
                        <form action={cambiaPeriodo} className="form">
                          <Ritorno a={ritorno} />
                          <input type="hidden" name="id" value={v.id} />
                          <label>Stato<SelectStato valore={v.stato} /></label>
                          <label>Dal<input type="date" name="dal" required defaultValue={v.dal} /></label>
                          <label>Al (vuoto = in corso)<input type="date" name="al" defaultValue={v.al ?? ""} /></label>
                          <div className="act"><Invia>Salva</Invia></div>
                        </form>
                        <form action={togliPeriodo}>
                          <Ritorno a={ritorno} />
                          <input type="hidden" name="id" value={v.id} />
                          <Invia className="btn ghost">Elimina periodo</Invia>
                        </form>
                      </details>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {buchi.length > 0 && (
        <p className="note">
          Periodi senza stato: {buchi.map((b) => `${data(b.dal)} – ${data(b.al)}`).join("; ")}.
        </p>
      )}
      <Aggiungi label="Aggiungi periodo" aperto={periodi.length === 0}>
        <form action={aggiungiPeriodo} className="form">
          <Ritorno a={ritorno} />
          <input type="hidden" name="immobileId" value={imm.id} />
          <label>Stato<SelectStato /></label>
          <label>Dal<input type="date" name="dal" required /></label>
          <label>Al (vuoto = fino al periodo successivo o in corso)<input type="date" name="al" /></label>
          <div className="act"><Invia>Aggiungi</Invia></div>
          <p className="note full">Un periodo che si sovrappone ad altri li sostituisce per le date indicate: quelli esistenti vengono accorciati o divisi.</p>
        </form>
      </Aggiungi>
    </Card>
  );
}
