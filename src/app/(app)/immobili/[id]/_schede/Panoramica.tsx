import Link from "next/link";
import {
  canoneAl, catastoAl, contrattiDiImmobile, contrattoAttivoAl, costoInvestito, imuAnno, inquiliniDiContratto, quoteAl,
  rendimento, statoAl, unitaDi, valoreRiferimento,
} from "@/lib/calcoli";
import { euro, data, et } from "@/lib/formato";
import { Aggiungi, Card, KV } from "@/components/ui";
import { Ritorno } from "@/components/campi";
import { Invia } from "@/components/Invia";
import { archiviaImmobile, modificaImmobile } from "../../../azioni/immobili";
import { Periodi } from "./Periodi";
import type { PropsScheda } from "./tipi";

export function Panoramica(props: PropsScheda) {
  const { ctx: { p, oggi, titolare }, imm, al, ritorno } = props;
  const unita = unitaDi(p, imm.id);
  const stato = statoAl(p, imm.id, al);
  const contratti = contrattiDiImmobile(p, imm.id).filter((c) => contrattoAttivoAl(c, al));
  const valore = valoreRiferimento(p, imm.id);
  const inv = costoInvestito(p, imm.id);
  const rend = rendimento(p, imm.id, al, titolare);
  const imu = imuAnno(p, Number(al.slice(0, 4))).filter((r) => r.immobileId === imm.id).reduce((s, r) => s + r.importo, 0);
  const pct = (n: number | null) => (n == null ? "–" : `${n.toFixed(1).replace(".", ",")}%`);

  return (
    <div className="grid two" style={{ marginTop: 0 }}>
      <div className="grid" style={{ alignContent: "start" }}>
        <Card titolo="In sintesi">
          <KV
            voci={[
              ["Stato", `${et(stato?.stato)}${stato ? ` dal ${data(stato.dal)}` : ""}`],
              ["Data di acquisto", imm.dataAcquisto ? data(imm.dataAcquisto) : "–"],
              ["Tipologia", imm.tipologia],
              ["Superficie", imm.superficieMq ? `${imm.superficieMq} m²` : "–"],
              ["Valore di riferimento", valore ? `${euro(valore.valore)} (${et(valore.fonte).toLowerCase()}, ${data(valore.data)})` : "–"],
              ["Costo investito", euro(inv.totale)],
              ["IMU stimata anno", euro(imu)],
              ["Netto stimato 12 mesi", euro(rend.netto)],
              ["Rendimento su valore", pct(rend.suValore)],
              ["Rendimento su costo", pct(rend.suCosto)],
            ]}
          />
        </Card>
        <Card titolo="Unità e titolari" azioni={<Link className="link" href={`/immobili/${imm.id}?tab=catasto`}>Dettaglio</Link>}>
          {unita.map((u) => {
            const c = catastoAl(p, u.id, al);
            return (
              <div key={u.id} className="ev">
                <b>{u.etichetta}</b>{u.scala ? ` · scala ${u.scala}` : ""}{u.interno ? ` · int. ${u.interno}` : ""}
                <div className="sub">
                  {c ? `Fg. ${c.foglio ?? "–"} part. ${c.particella ?? "–"} sub. ${c.subalterno ?? "–"} · ${c.categoria} cl. ${c.classe ?? "–"} · ${c.consistenza ?? ""} · rendita ${euro(c.rendita)}` : "Nessun dato catastale a questa data"}
                </div>
                <div className="sub">
                  {quoteAl(p, u.id, al).map((q) => `${p.soggetti.find((s) => s.id === q.soggettoId)?.nome} ${q.percentuale}% ${et(q.diritto).toLowerCase()}${q.abitazionePrincipale ? " (abitazione principale)" : ""}`).join(" · ") || "Nessun titolare a questa data"}
                </div>
              </div>
            );
          })}
        </Card>
        <Periodi {...props} />
      </div>
      <div className="grid" style={{ alignContent: "start" }}>
        <Card titolo="Locazione in corso" azioni={<Link className="link" href={`/immobili/${imm.id}?tab=locazioni`}>Tutte</Link>}>
          {contratti.length === 0 && <p className="empty">Nessun contratto attivo al {data(al)}.</p>}
          {contratti.map((c) => (
            <div key={c.id} className="ev">
              <Link href={`/contratti/${c.id}`}><b>{c.tipo}</b></Link> · {et(c.profilo)}
              <div className="sub">
                {inquiliniDiContratto(p, c.id, al).filter((x) => x.ruolo !== "garante").map((x) => x.inquilino.nome).join(", ") || (c.profilo === "breve" ? "Ospiti a prenotazione" : "–")}
              </div>
              <div className="sub">
                {c.profilo !== "breve" && <>Canone {euro(canoneAl(p, c.id, al))}/mese · </>}dal {data(c.dataInizio)}{c.profilo !== "breve" && <> al {data(c.dataFine)}</>} · {et(c.regime)}{c.aliquotaCedolare ? ` ${c.aliquotaCedolare}%` : ""}
              </div>
            </div>
          ))}
        </Card>
        {imm.note && <Card titolo="Note"><p style={{ whiteSpace: "pre-line", margin: 0 }}>{imm.note}</p></Card>}
        <Card titolo="Modifiche">
          <Aggiungi label="Modifica anagrafica">
            <form action={modificaImmobile} className="form">
              <Ritorno a={ritorno} />
              <input type="hidden" name="id" value={imm.id} />
              <label className="full">Nome<input name="nome" required defaultValue={imm.nome} /></label>
              <label>Indirizzo<input name="indirizzo" required defaultValue={imm.indirizzo} /></label>
              <label>Comune<input name="comune" required defaultValue={imm.comune} /></label>
              <label>Data di acquisto<input name="dataAcquisto" type="date" defaultValue={imm.dataAcquisto ?? ""} /></label>
              <label>Provincia<input name="provincia" defaultValue={imm.provincia ?? ""} /></label>
              <label>CAP<input name="cap" defaultValue={imm.cap ?? ""} /></label>
              <label>Tipologia<input name="tipologia" defaultValue={imm.tipologia ?? ""} /></label>
              <label>Superficie (m²)<input name="superficieMq" type="number" step="0.1" defaultValue={imm.superficieMq ?? ""} /></label>
              <label>Zona OMI<input name="zonaOmi" defaultValue={imm.zonaOmi ?? ""} placeholder="es. C12" /></label>
              <label className="full">Note<textarea name="note" defaultValue={imm.note ?? ""} /></label>
              <p className="note full">Cambiando la data di acquisto si spostano anche le situazioni iniziali (catasto, titolari, stato, prezzo). Cambiando l&apos;indirizzo la posizione sulla mappa viene ricalcolata.</p>
              <div className="act"><Invia>Salva</Invia></div>
            </form>
          </Aggiungi>
          <Aggiungi label={imm.archiviatoIl ? "Riattiva immobile" : "Archivia (venduto o non più in portafoglio)"}>
            <form action={archiviaImmobile} className="form">
              <Ritorno a={ritorno} />
              <input type="hidden" name="id" value={imm.id} />
              {imm.archiviatoIl ? <input type="hidden" name="riattiva" value="true" /> : <label>Data<input type="date" name="data" defaultValue={oggi} /></label>}
              <div className="act"><Invia className="btn ghost">{imm.archiviatoIl ? "Riattiva" : "Archivia"}</Invia></div>
            </form>
          </Aggiungi>
        </Card>
      </div>
    </div>
  );
}
