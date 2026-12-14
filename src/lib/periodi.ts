/**
 * Periodi di stato di un immobile (locato, affitto breve, sfitto, uso proprio, ristrutturazione).
 * Inseriti a mano: un nuovo periodo prevale su quelli che si sovrappongono, che vengono
 * accorciati, spezzati o eliminati. Periodi adiacenti con lo stesso stato vengono uniti.
 */
import { and, eq } from "drizzle-orm";
import { schema as s, type Db } from "@/db";
import { aggiungiGiorni } from "./date";

type Stato = (typeof s.STATI_IMMOBILE)[number];
type Riga = { id: string; stato: Stato; dal: string; al: string | null };

const MAX = "9999-12-31";
const fine = (r: { al: string | null }) => r.al ?? MAX;

async function righe(tx: Db, ws: string, immobileId: string): Promise<Riga[]> {
  const r = await tx
    .select({ id: s.statiImmobile.id, stato: s.statiImmobile.stato, dal: s.statiImmobile.dal, al: s.statiImmobile.al })
    .from(s.statiImmobile)
    .where(and(eq(s.statiImmobile.workspaceId, ws), eq(s.statiImmobile.immobileId, immobileId)));
  return r.sort((a, b) => a.dal.localeCompare(b.dal));
}

/** Inserisce il periodo [dal, al]. Con `al` vuoto il periodo dura fino all'inizio del periodo successivo (o è ancora in corso). */
export async function inserisciPeriodo(db: Db, ws: string, immobileId: string, stato: Stato, dal: string, al: string | null): Promise<void> {
  if (al && al < dal) throw new Error("La data di fine è precedente a quella di inizio.");
  await db.transaction(async (t) => {
    const tx = t as unknown as Db;
    const esistenti = await righe(tx, ws, immobileId);
    if (!al) {
      const prossimo = esistenti.find((r) => r.dal > dal);
      al = prossimo ? aggiungiGiorni(prossimo.dal, -1) : null;
    }
    const a = al ?? MAX;
    for (const r of esistenti) {
      if (fine(r) < dal || r.dal > a) continue; // nessuna sovrapposizione
      const primaResta = r.dal < dal;
      const dopoResta = fine(r) > a;
      if (primaResta && dopoResta) {
        await tx.update(s.statiImmobile).set({ al: aggiungiGiorni(dal, -1) }).where(eq(s.statiImmobile.id, r.id));
        await tx.insert(s.statiImmobile).values({ workspaceId: ws, immobileId, stato: r.stato, dal: aggiungiGiorni(a, 1), al: r.al });
      } else if (primaResta) {
        await tx.update(s.statiImmobile).set({ al: aggiungiGiorni(dal, -1) }).where(eq(s.statiImmobile.id, r.id));
      } else if (dopoResta) {
        await tx.update(s.statiImmobile).set({ dal: aggiungiGiorni(a, 1) }).where(eq(s.statiImmobile.id, r.id));
      } else {
        await tx.delete(s.statiImmobile).where(eq(s.statiImmobile.id, r.id));
      }
    }
    await tx.insert(s.statiImmobile).values({ workspaceId: ws, immobileId, stato, dal, al });
    await unisci(tx, ws, immobileId);
  });
}

/** Unisce periodi consecutivi (senza giorni di distacco) con lo stesso stato. */
async function unisci(tx: Db, ws: string, immobileId: string) {
  const r = await righe(tx, ws, immobileId);
  for (let i = 1; i < r.length; i++) {
    const prec = r[i - 1];
    const cur = r[i];
    if (prec.stato === cur.stato && prec.al && aggiungiGiorni(prec.al, 1) === cur.dal) {
      await tx.update(s.statiImmobile).set({ al: cur.al }).where(eq(s.statiImmobile.id, prec.id));
      await tx.delete(s.statiImmobile).where(eq(s.statiImmobile.id, cur.id));
      prec.al = cur.al;
      r.splice(i, 1);
      i--;
    }
  }
}

/** Modifica un periodo: lo rimuove e reinserisce i nuovi valori con le stesse regole. */
export async function modificaPeriodo(db: Db, ws: string, id: string, stato: Stato, dal: string, al: string | null): Promise<void> {
  const [r] = await db.select().from(s.statiImmobile).where(and(eq(s.statiImmobile.id, id), eq(s.statiImmobile.workspaceId, ws)));
  if (!r) throw new Error("Periodo non trovato.");
  if (al && al < dal) throw new Error("La data di fine è precedente a quella di inizio.");
  await db.delete(s.statiImmobile).where(eq(s.statiImmobile.id, id));
  await inserisciPeriodo(db, ws, r.immobileId, stato, dal, al);
}

export async function eliminaPeriodo(db: Db, ws: string, id: string): Promise<void> {
  await db.delete(s.statiImmobile).where(and(eq(s.statiImmobile.id, id), eq(s.statiImmobile.workspaceId, ws)));
}
