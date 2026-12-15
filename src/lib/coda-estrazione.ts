import "server-only";
import { after } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import * as s from "@/db/schema";
import type { Db } from "@/db";
import { estraiDocumento } from "./servizi-documenti";

/**
 * Lettura dei documenti in sottofondo, uno alla volta (un modello locale lavora meglio
 * senza richieste in parallelo). La pagina risponde subito; i documenti restano "In lettura"
 * finché il risultato non è pronto in "Da confermare".
 */
const g = globalThis as unknown as { __codaEstrazione?: Promise<unknown> };

export async function accodaEstrazione(db: Db, ws: string, ids: string[]): Promise<void> {
  if (!ids.length) return;
  await db.update(s.documenti).set({ statoEstrazione: "in_corso", erroreEstrazione: null }).where(and(eq(s.documenti.workspaceId, ws), inArray(s.documenti.id, ids)));
  after(async () => {
    for (const id of ids) {
      g.__codaEstrazione = (g.__codaEstrazione ?? Promise.resolve()).then(() => estraiDocumento(db, ws, id)).catch((e) => console.error("Lettura documento", id, e));
    }
    await g.__codaEstrazione;
  });
}
