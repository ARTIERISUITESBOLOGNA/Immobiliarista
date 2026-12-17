import "server-only";
import { and, eq } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Db } from "@/db";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Tabella = PgTable & { id: any; workspaceId: any };

/** Con un id aggiorna la riga (solo nello spazio di lavoro dell'utente), altrimenti la crea. */
export async function creaOAggiorna(db: Db, tabella: Tabella, ws: string, id: string | null, valori: Record<string, unknown>): Promise<"creato" | "aggiornato"> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const t = tabella as any;
  if (id) {
    const r = await db.update(t).set(valori).where(and(eq(t.id, id), eq(t.workspaceId, ws))).returning({ id: t.id });
    if (!r.length) throw new Error("Voce non trovata: forse è stata eliminata. Ricarica la pagina.");
    return "aggiornato";
  }
  await db.insert(t).values({ ...valori, workspaceId: ws });
  return "creato";
}

export const esitoSalva = (r: "creato" | "aggiornato", seCreato = "Aggiunto.") => (r === "creato" ? seCreato : "Modifiche salvate.");
