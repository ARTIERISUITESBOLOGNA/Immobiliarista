/**
 * Connessione al database.
 *
 * - Con DATABASE_URL (produzione, es. Supabase): PostgreSQL via node-postgres.
 * - Senza DATABASE_URL (prova sul PC): PostgreSQL integrato (PGlite) salvato in ./data/db.
 *
 * Alla prima connessione applica le migrazioni e, se il database è vuoto e
 * SEED_DEMO non è "false", carica i dati di esempio.
 */
import path from "node:path";
import fs from "node:fs";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const MIGRAZIONI = path.join(process.cwd(), "drizzle");

async function connetti(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    const pool = new Pool({ connectionString: url, max: 5 });
    const db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: MIGRAZIONI });
    return db as unknown as Db;
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), "data", "db");
  if (dir !== "memory://") fs.mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRAZIONI });
  return db as unknown as Db;
}

const g = globalThis as unknown as { __dbPromise?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (!g.__dbPromise) {
    g.__dbPromise = (async () => {
      const db = await connetti();
      if (process.env.SEED_DEMO !== "false") {
        const { seedSeVuoto } = await import("./seed");
        await seedSeVuoto(db);
      }
      return db;
    })().catch((e) => {
      g.__dbPromise = undefined;
      throw e;
    });
  }
  return g.__dbPromise;
}

export { schema };
