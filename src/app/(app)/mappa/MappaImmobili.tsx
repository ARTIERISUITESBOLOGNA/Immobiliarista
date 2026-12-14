"use client";
import "leaflet/dist/leaflet.css";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import { salvaPosizione } from "../azioni/immobili";

export type PuntoMappa = {
  id: string;
  nome: string;
  indirizzo: string;
  lat: number | null;
  lng: number | null;
  fonte: string | null;
  stato: string | null;
  statoLabel: string;
  categorie: string[];
  tipologia: string;
  titolari: string[];
  quotaTitolare: number | null;
};

const COLORI: Record<string, string> = {
  locato: "#1b9a5a",
  breve: "#2f6fdf",
  sfitto: "#e0115f",
  uso_proprio: "#6b7489",
  ristrutturazione: "#d98a00",
  "": "#9aa3b5",
};
const ETICHETTE: Record<string, string> = {
  locato: "Locato", breve: "Affitto breve", sfitto: "Sfitto", uso_proprio: "Uso proprio", ristrutturazione: "In ristrutturazione", "": "Senza stato",
};

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function MappaImmobili({ punti, puoModificare, conTitolare }: { punti: PuntoMappa[]; puoModificare: boolean; conTitolare: boolean }) {
  const [stati, setStati] = useState<Set<string>>(new Set(Object.keys(COLORI)));
  const [categoria, setCategoria] = useState("");
  const [tipologia, setTipologia] = useState("");
  const [daPosizionare, setDaPosizionare] = useState<string | null>(null);
  const [posizioni, setPosizioni] = useState<Record<string, [number, number]>>({});
  const [avviso, setAvviso] = useState<string | null>(null);

  const elemento = useRef<HTMLDivElement>(null);
  const mappa = useRef<Leaflet.Map | null>(null);
  const livello = useRef<Leaflet.LayerGroup | null>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const [pronta, setPronta] = useState(false);

  const categorie = useMemo(() => [...new Set(punti.flatMap((x) => x.categorie))].sort(), [punti]);
  const tipologie = useMemo(() => [...new Set(punti.map((x) => x.tipologia).filter(Boolean))].sort(), [punti]);

  const conPosizione = (x: PuntoMappa): [number, number] | null => posizioni[x.id] ?? (x.lat != null && x.lng != null ? [x.lat, x.lng] : null);

  const filtrati = punti.filter(
    (x) => stati.has(x.stato ?? "") && (!categoria || x.categorie.includes(categoria)) && (!tipologia || x.tipologia === tipologia),
  );
  const visibili = filtrati.filter((x) => conPosizione(x));
  const senzaPosizione = filtrati.filter((x) => !conPosizione(x));

  // Crea la mappa una volta (Leaflet funziona solo nel browser).
  useEffect(() => {
    let annullato = false;
    import("leaflet").then((mod) => {
      if (annullato || !elemento.current || mappa.current) return;
      L.current = mod;
      const m = mod.map(elemento.current, { zoomControl: true }).setView([42.5, 12.5], 6);
      mod.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      livello.current = mod.layerGroup().addTo(m);
      mappa.current = m;
      setPronta(true);
    });
    return () => {
      annullato = true;
      mappa.current?.remove();
      mappa.current = null;
    };
  }, []);

  async function salva(id: string, lat: number, lng: number) {
    setPosizioni((p) => ({ ...p, [id]: [lat, lng] }));
    const r = await salvaPosizione(id, lat, lng);
    setAvviso(r.ok ? "Posizione salvata." : `Posizione non salvata: ${r.errore}`);
  }

  // Segnaposto: ridisegnati a ogni cambio di filtro o posizione.
  const chiaveFiltri = visibili.map((x) => `${x.id}:${conPosizione(x)?.join(",")}`).join("|");
  const primoAdattamento = useRef(true);
  useEffect(() => {
    const mod = L.current;
    const m = mappa.current;
    const g = livello.current;
    if (!pronta || !mod || !m || !g) return;
    g.clearLayers();
    const confini: [number, number][] = [];
    for (const x of visibili) {
      const pos = conPosizione(x)!;
      confini.push(pos);
      const colore = COLORI[x.stato ?? ""] ?? COLORI[""];
      const icona = mod.divIcon({
        className: "",
        html: `<span style="display:block;width:18px;height:18px;border-radius:50%;background:${colore};border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45)"></span>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      const marker = mod.marker(pos, { icon: icona, draggable: puoModificare, title: x.nome, keyboard: true });
      marker.bindPopup(
        `<b>${esc(x.nome)}</b><br>${esc(x.indirizzo)}<br>` +
          `<span style="color:${colore};font-weight:600">${esc(x.statoLabel)}</span>` +
          `${x.categorie.length ? ` · ${esc(x.categorie.join(", "))}` : ""}${x.tipologia ? ` · ${esc(x.tipologia)}` : ""}<br>` +
          `${esc(x.titolari.join(" · ") || "Nessun titolare")}` +
          `${x.quotaTitolare != null ? `<br>Quota del titolare scelto: ${x.quotaTitolare.toLocaleString("it-IT")}%` : ""}` +
          `<br><a href="/immobili/${x.id}">Apri la scheda</a>` +
          `${puoModificare ? `<br><small>Trascina il punto per correggere la posizione.</small>` : ""}`,
      );
      marker.on("dragend", () => {
        const ll = marker.getLatLng();
        void salva(x.id, ll.lat, ll.lng);
      });
      marker.addTo(g);
    }
    if (primoAdattamento.current && confini.length) {
      primoAdattamento.current = false;
      m.fitBounds(confini, { padding: [40, 40], maxZoom: 15 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronta, chiaveFiltri, puoModificare]);

  // Modalità "posiziona a mano": il prossimo clic sulla mappa fissa la posizione.
  useEffect(() => {
    const m = mappa.current;
    if (!pronta || !m || !daPosizionare) return;
    const el = m.getContainer();
    el.style.cursor = "crosshair";
    const onClick = (e: Leaflet.LeafletMouseEvent) => {
      void salva(daPosizionare, e.latlng.lat, e.latlng.lng);
      setDaPosizionare(null);
    };
    m.on("click", onClick);
    return () => {
      m.off("click", onClick);
      el.style.cursor = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronta, daPosizionare]);

  const adatta = () => {
    const m = mappa.current;
    const c = visibili.map((x) => conPosizione(x)!);
    if (m && c.length) m.fitBounds(c, { padding: [40, 40], maxZoom: 15 });
  };

  const toggle = (k: string) =>
    setStati((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const daPos = punti.find((x) => x.id === daPosizionare);

  return (
    <div className="grid" style={{ gap: 12 }}>
      <div className="filters" role="group" aria-label="Filtri">
        {Object.keys(COLORI).map((k) => (
          <button key={k} type="button" className={stati.has(k) ? "on" : ""} aria-pressed={stati.has(k)} onClick={() => toggle(k)}>
            <span aria-hidden="true" style={{ display: "inline-block", width: 10, height: 10, borderRadius: 99, background: COLORI[k], marginInlineEnd: 6, border: "1px solid #fff" }} />
            {ETICHETTE[k]}
          </button>
        ))}
        <label className="sel">
          Categoria
          <select value={categoria} onChange={(e) => setCategoria(e.target.value)} style={{ width: "auto" }}>
            <option value="">Tutte</option>
            {categorie.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="sel">
          Tipologia
          <select value={tipologia} onChange={(e) => setTipologia(e.target.value)} style={{ width: "auto" }}>
            <option value="">Tutte</option>
            {tipologie.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <button type="button" onClick={adatta}>Centra sugli immobili</button>
      </div>

      {daPos && (
        <div className="avviso" role="status">
          Clicca sulla mappa nel punto di <b>{daPos.nome}</b>.{" "}
          <button type="button" className="link" onClick={() => setDaPosizionare(null)}>Annulla</button>
        </div>
      )}
      {avviso && !daPos && <div className="avviso ok" role="status">{avviso}</div>}

      <div ref={elemento} className="card" style={{ height: "min(70vh, 640px)", padding: 0, overflow: "hidden", isolation: "isolate" }} aria-label="Mappa degli immobili" />

      <div className="card">
        <h3 style={{ marginTop: 0 }}>
          {visibili.length} immobili visibili{conTitolare ? " per il titolare scelto" : ""}
        </h3>
        <ul style={{ margin: 0, paddingInlineStart: 18 }}>
          {visibili.map((x) => (
            <li key={x.id}>
              <span aria-hidden="true" style={{ display: "inline-block", width: 9, height: 9, borderRadius: 99, background: COLORI[x.stato ?? ""], marginInlineEnd: 6 }} />
              <Link href={`/immobili/${x.id}`}>{x.nome}</Link> — {x.statoLabel}
              {x.categorie.length ? ` · ${x.categorie.join(", ")}` : ""}
              {x.quotaTitolare != null ? ` · quota ${x.quotaTitolare.toLocaleString("it-IT")}%` : ""}
              {x.fonte === "manuale" && <span className="note" style={{ margin: 0 }}> · posizione manuale</span>}
            </li>
          ))}
        </ul>
        {senzaPosizione.length > 0 && (
          <>
            <h3>Senza posizione</h3>
            <ul style={{ margin: 0, paddingInlineStart: 18 }}>
              {senzaPosizione.map((x) => (
                <li key={x.id}>
                  <Link href={`/immobili/${x.id}`}>{x.nome}</Link> — {x.indirizzo}
                  {x.fonte === "non_trovata" ? " (indirizzo non trovato)" : ""}
                  {puoModificare && (
                    <>
                      {" "}
                      <button type="button" className="link" onClick={() => { setDaPosizionare(x.id); elemento.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }}>Posiziona a mano</button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
