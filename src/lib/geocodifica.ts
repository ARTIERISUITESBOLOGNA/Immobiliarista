import "server-only";
import { and, eq, isNull, or } from "drizzle-orm";
import { schema as s, type Db } from "@/db";

/**
 * Coordinate da indirizzo con OpenStreetMap (Nominatim). Viene inviato solo l'indirizzo
 * dell'immobile, mai nomi di persone. Regole d'uso di Nominatim: al massimo 1 richiesta al secondo
 * e un User-Agent che identifichi l'applicazione.
 */
const URL_NOMINATIM = process.env.NOMINATIM_URL ?? "https://nominatim.openstreetmap.org/search";
const USER_AGENT = "Immobiliarista/0.1 (gestionale immobili self-hosted)";

export type Punto = { lat: number; lng: number };

export async function cercaIndirizzo(i: { indirizzo: string; comune: string; provincia?: string | null; cap?: string | null }): Promise<Punto | null> {
  const q = new URLSearchParams({ format: "jsonv2", limit: "1", countrycodes: "it", street: i.indirizzo, city: i.comune });
  if (i.cap) q.set("postalcode", i.cap);
  const r = await fetch(`${URL_NOMINATIM}?${q}`, {
    headers: { "User-Agent": USER_AGENT, "Accept-Language": "it" },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`OpenStreetMap ha risposto ${r.status}`);
  const j = (await r.json()) as { lat: string; lon: string }[];
  if (j[0]) return { lat: Number(j[0].lat), lng: Number(j[0].lon) };
  // Secondo tentativo con ricerca libera (es. "Corso Lodi 45 int. 3" o indirizzi poco standard).
  const q2 = new URLSearchParams({ format: "jsonv2", limit: "1", countrycodes: "it", q: `${i.indirizzo}, ${i.cap ?? ""} ${i.comune}` });
  await pausa(1100);
  const r2 = await fetch(`${URL_NOMINATIM}?${q2}`, { headers: { "User-Agent": USER_AGENT, "Accept-Language": "it" }, signal: AbortSignal.timeout(8000), cache: "no-store" });
  if (!r2.ok) throw new Error(`OpenStreetMap ha risposto ${r2.status}`);
  const j2 = (await r2.json()) as { lat: string; lon: string }[];
  return j2[0] ? { lat: Number(j2[0].lat), lng: Number(j2[0].lon) } : null;
}

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Posiziona un immobile dall'indirizzo, se non è già stato posizionato a mano. Non solleva errori. */
export async function posizionaImmobile(db: Db, ws: string, id: string): Promise<"trovata" | "non_trovata" | "errore" | "saltata"> {
  const [imm] = await db.select().from(s.immobili).where(and(eq(s.immobili.id, id), eq(s.immobili.workspaceId, ws)));
  if (!imm || imm.posizioneFonte === "manuale") return "saltata";
  try {
    const p = await cercaIndirizzo(imm);
    await db
      .update(s.immobili)
      .set(p ? { latitudine: p.lat, longitudine: p.lng, posizioneFonte: "osm" } : { latitudine: null, longitudine: null, posizioneFonte: "non_trovata" })
      .where(eq(s.immobili.id, id));
    return p ? "trovata" : "non_trovata";
  } catch {
    return "errore";
  }
}

/** Posiziona gli immobili senza coordinate (al massimo `max` per volta, 1 richiesta al secondo). */
export async function posizionaMancanti(db: Db, ws: string, max = 30, ancheNonTrovati = false) {
  const daFare = await db
    .select({ id: s.immobili.id })
    .from(s.immobili)
    .where(and(eq(s.immobili.workspaceId, ws), isNull(s.immobili.archiviatoIl), isNull(s.immobili.latitudine),
      ancheNonTrovati ? undefined : or(isNull(s.immobili.posizioneFonte), eq(s.immobili.posizioneFonte, "osm"))));
  const esito = { trovate: 0, nonTrovate: 0, errori: 0, restanti: Math.max(0, daFare.length - max) };
  for (const [n, { id }] of daFare.slice(0, max).entries()) {
    if (n) await pausa(1100);
    const r = await posizionaImmobile(db, ws, id);
    if (r === "trovata") esito.trovate++;
    else if (r === "non_trovata") esito.nonTrovate++;
    else if (r === "errore") esito.errori++;
  }
  return esito;
}
