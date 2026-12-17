import "server-only";
import { cookies } from "next/headers";
import { getDb } from "@/db";
import { richiediUtente } from "./auth";
import { caricaPortafoglio } from "./portafoglio";
import { oggi } from "./date";
import { leggiNumeroIt } from "./numeri";

export const COOKIE_TITOLARE = "titolare";

/** Tutto ciò che serve a una pagina: utente, database, portafoglio caricato, data di oggi, titolare filtrato. */
export async function contesto() {
  const utente = await richiediUtente();
  const db = await getDb();
  const p = await caricaPortafoglio(db, utente.workspaceId);
  const t = (await cookies()).get(COOKIE_TITOLARE)?.value ?? "";
  const titolare = p.soggetti.some((s) => s.id === t) ? t : null;
  return { utente, db, p, oggi: oggi(), titolare, ws: utente.workspaceId };
}

export type Contesto = Awaited<ReturnType<typeof contesto>>;

/** Lettura di campi da FormData. */
export const f = {
  s(fd: FormData, k: string): string {
    return String(fd.get(k) ?? "").trim();
  },
  o(fd: FormData, k: string): string | null {
    const v = String(fd.get(k) ?? "").trim();
    return v === "" ? null : v;
  },
  n(fd: FormData, k: string): number | null {
    return f.d(fd, k);
  },
  /** Numero scritto all'italiana: virgola per i decimali, punto per le migliaia ("1.234,56"). */
  d(fd: FormData, k: string): number | null {
    return leggiNumeroIt(String(fd.get(k) ?? ""), k);
  },
  b(fd: FormData, k: string): boolean {
    return fd.get(k) === "on" || fd.get(k) === "true";
  },
};
