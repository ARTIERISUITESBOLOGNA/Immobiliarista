import "server-only";
import { schema as s, type Db } from "@/db";
import { caricaPortafoglio } from "./portafoglio";
import { scadenzeTra, type Scadenza } from "./calcoli";
import { aggiungiGiorni } from "./date";

/**
 * Quando si inserisce un immobile o un contratto già in essere, le scadenze calcolate
 * anteriori a oggi (canoni passati, IMU degli anni scorsi…) si presumono già gestite:
 * vengono chiuse, così non compaiono "in ritardo". Si possono riaprire dallo scadenzario.
 */
export async function chiudiScadenzePassate(db: Db, ws: string, oggi: string, filtro: (x: Scadenza) => boolean): Promise<number> {
  const p = await caricaPortafoglio(db, ws);
  const passate = scadenzeTra(p, "2000-01-01", aggiungiGiorni(oggi, -1)).filter((x) => !x.fatta && !x.manuale && filtro(x));
  if (passate.length) {
    await db.insert(s.scadenzeChiuse).values(passate.map((x) => ({ workspaceId: ws, chiave: x.chiave, chiusaIl: oggi }))).onConflictDoNothing();
  }
  return passate.length;
}

export const messaggioPassate = (n: number) =>
  n ? ` ${n} scadenze passate considerate già gestite (puoi riaprirle dallo Scadenzario).` : "";
