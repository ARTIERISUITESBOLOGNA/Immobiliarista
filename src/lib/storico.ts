/**
 * Versionamento "dal / al": un cambiamento chiude la versione aperta e ne crea una nuova.
 * Una correzione (stessa data di inizio della versione aperta) modifica invece la versione esistente.
 */
import { and, eq, isNull, type SQL } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Db } from "@/db";
import { aggiungiGiorni } from "./date";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TabellaVersionata = PgTable & { id: any; dal: any; al: any; workspaceId: any };

export async function nuovaVersione<T extends TabellaVersionata>(
  db: Db,
  tabella: T,
  serie: SQL,
  workspaceId: string,
  valori: Record<string, unknown>,
  dal: string,
): Promise<"creata" | "corretta"> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const t = tabella as any;
  return db.transaction(async (tx) => {
    const aperte: { id: string; dal: string }[] = await tx
      .select({ id: t.id, dal: t.dal })
      .from(t)
      .where(and(eq(t.workspaceId, workspaceId), serie, isNull(t.al)));
    const stessaData = aperte.find((v) => v.dal === dal);
    if (stessaData) {
      await tx.update(t).set(valori).where(eq(t.id, stessaData.id));
      return "corretta";
    }
    for (const v of aperte) {
      if (v.dal < dal) await tx.update(t).set({ al: aggiungiGiorni(dal, -1) }).where(eq(t.id, v.id));
    }
    // Se esiste una versione successiva (inserimento nel passato), la nuova termina il giorno prima.
    const successive: { dal: string }[] = await tx
      .select({ dal: t.dal })
      .from(t)
      .where(and(eq(t.workspaceId, workspaceId), serie));
    const prossima = successive.map((x) => x.dal).filter((d) => d > dal).sort()[0];
    await tx.insert(t).values({ ...valori, workspaceId, dal, al: prossima ? aggiungiGiorni(prossima, -1) : null });
    return "creata";
  });
}
