"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { richiediEditor } from "@/lib/auth";
import { contesto } from "@/lib/contesto";
import { analizza, applica, type Analisi, type Scelta, type SceltaUnita } from "@/lib/importazione/analisi";
import { MODELLI, type IdModello } from "@/lib/importazione/modelli";
import { chiudiScadenzePassate, messaggioPassate } from "@/lib/scadenze-passate";
import { posizionaImmobile } from "@/lib/geocodifica";
import { getDb } from "@/db";

const MAX_TESTO = 5_000_000;

function controlla(modello: string, testo: string): IdModello {
  if (!(modello in MODELLI)) throw new Error("Tipo di importazione sconosciuto.");
  if (typeof testo !== "string" || !testo.trim()) throw new Error("Il file è vuoto.");
  if (testo.length > MAX_TESTO) throw new Error("File troppo grande: dividilo in più parti.");
  return modello as IdModello;
}

/** Legge il CSV e restituisce l'anteprima, senza salvare nulla. */
export async function anteprimaCsv(modello: string, testo: string): Promise<{ analisi?: Analisi; errore?: string }> {
  try {
    await richiediEditor();
    const m = controlla(modello, testo);
    const { p, ws, oggi } = await contesto();
    return { analisi: analizza(m, testo, { p, ws, oggi }).analisi };
  } catch (e) {
    return { errore: e instanceof Error ? e.message : String(e) };
  }
}

/** Rilegge il CSV sui dati attuali e lo importa tutto insieme (tutto o niente). */
export async function importaCsv(
  modello: string,
  testo: string,
  scelte: Record<string, Scelta>,
  opzioni: { scadenzePassate?: boolean; unita?: SceltaUnita } = {},
): Promise<{ ok?: string; errore?: string }> {
  try {
    await richiediEditor();
    const m = controlla(modello, testo);
    const { db, p, ws, oggi } = await contesto();
    const { analisi, piani } = analizza(m, testo, { p, ws, oggi });
    if (analisi.errori.length || analisi.elementi.some((e) => e.errori.length)) throw new Error("Il file contiene errori: correggili e rifai l'anteprima.");
    for (const { el, aggiorna } of piani) {
      if (!el.conflitto) continue;
      const sc = scelte?.[el.chiave];
      if (sc !== "salta" && sc !== "aggiorna" && sc !== "crea") throw new Error(`Scegli cosa fare per «${el.titolo}» (i dati potrebbero essere cambiati: rifai l'anteprima).`);
      if (sc === "aggiorna" && !aggiorna) throw new Error(`«${el.titolo}» non si può aggiornare: ${el.aggiornaNo ?? "rifai l'anteprima"}`);
    }
    const unita: SceltaUnita = {};
    for (const [k, v] of Object.entries(opzioni.unita ?? {})) if (typeof k === "string" && typeof v === "string") unita[k] = v;
    const r = await applica(db, piani, scelte ?? {}, unita);
    let msg = `Importazione completata: ${r.creati} creati, ${r.aggiornati} aggiornati, ${r.saltati} saltati.`;
    if (m === "immobili" && opzioni.scadenzePassate && r.esito.nuoviImmobili) {
      msg += messaggioPassate(await chiudiScadenzePassate(db, ws, oggi, (x) => x.chiave.startsWith("imu:")));
    }
    if (m === "contratti") {
      const sospesi = piani.filter((x) => x.el.unita && !unita[x.el.chiave] && (!x.el.conflitto || scelte[x.el.chiave] === "crea")).length;
      if (opzioni.scadenzePassate && r.esito.nuoviContratti.length) {
        const ids = new Set(r.esito.nuoviContratti.map((id) => `/contratti/${id}`));
        msg += messaggioPassate(await chiudiScadenzePassate(db, ws, oggi, (x) => !!x.link && ids.has(x.link)));
      }
      if (sospesi) msg += ` ${sospesi} ${sospesi === 1 ? "contratto è" : "contratti sono"} senza immobile: ${sospesi === 1 ? "lo" : "li"} trovi in Contratti, «Da assegnare».`;
    }
    if (r.esito.geocodifica.length) {
      msg += " Le posizioni sulla mappa vengono cercate in sottofondo.";
      const ids = r.esito.geocodifica;
      after(async () => {
        const d = await getDb();
        for (const [n, id] of ids.entries()) {
          // OpenStreetMap: al massimo una richiesta al secondo (ogni ricerca può farne due).
          if (n) await new Promise((r) => setTimeout(r, 2200));
          await posizionaImmobile(d, ws, id).catch(() => undefined);
        }
      });
    }
    revalidatePath("/", "layout");
    return { ok: msg };
  } catch (e) {
    console.error(e);
    return { errore: e instanceof Error ? e.message : String(e) };
  }
}
