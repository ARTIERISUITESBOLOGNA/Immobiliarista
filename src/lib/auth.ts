import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { hashPassword, verificaPassword } from "./sicurezza";

const COOKIE = "sessione";
const DURATA_GIORNI = 30;

export type Utente = typeof schema.utenti.$inferSelect;

export async function accedi(email: string, password: string): Promise<boolean> {
  const db = await getDb();
  const [u] = await db.select().from(schema.utenti).where(eq(schema.utenti.email, email.trim().toLowerCase()));
  if (!u || !verificaPassword(password, u.passwordHash)) return false;
  const id = crypto.randomBytes(32).toString("hex");
  const scadeIl = new Date(Date.now() + DURATA_GIORNI * 864e5);
  await db.insert(schema.sessioni).values({ id, utenteId: u.id, scadeIl });
  (await cookies()).set(COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.COOKIE_INSECURE !== "true",
    path: "/",
    expires: scadeIl,
  });
  return true;
}

/** True se l'installazione non ha ancora utenti (avvio senza dati demo). */
export async function nessunUtente(): Promise<boolean> {
  const db = await getDb();
  return (await db.select({ id: schema.utenti.id }).from(schema.utenti).limit(1)).length === 0;
}

/** Crea portafoglio e primo amministratore, solo se non esiste ancora nessun utente. */
export async function creaPrimoAccount(nome: string, email: string, password: string, portafoglio: string): Promise<string | null> {
  if (password.length < 8) return "La password deve avere almeno 8 caratteri.";
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) return "Email non valida.";
  const db = await getDb();
  const creato = await db.transaction(async (tx) => {
    if ((await tx.select({ id: schema.utenti.id }).from(schema.utenti).limit(1)).length) return false;
    const [w] = await tx.insert(schema.workspaces).values({ nome: portafoglio.trim() || "Il mio portafoglio" }).returning();
    await tx.insert(schema.utenti).values({
      workspaceId: w.id, email: email.trim().toLowerCase(), nome: nome.trim() || email.trim(), passwordHash: hashPassword(password), ruolo: "admin",
    });
    return true;
  });
  if (!creato) return "Esiste già un account: accedi.";
  await accedi(email, password);
  return null;
}

export async function esci() {
  const jar = await cookies();
  const id = jar.get(COOKIE)?.value;
  if (id) {
    const db = await getDb();
    await db.delete(schema.sessioni).where(eq(schema.sessioni.id, id));
  }
  jar.delete(COOKIE);
}

export async function utenteCorrente(): Promise<Utente | null> {
  const id = (await cookies()).get(COOKIE)?.value;
  if (!id) return null;
  const db = await getDb();
  const [r] = await db
    .select({ u: schema.utenti, scade: schema.sessioni.scadeIl })
    .from(schema.sessioni)
    .innerJoin(schema.utenti, eq(schema.utenti.id, schema.sessioni.utenteId))
    .where(eq(schema.sessioni.id, id));
  if (!r || r.scade < new Date()) return null;
  return r.u;
}

/** Per pagine e azioni: utente obbligatorio, altrimenti al login. */
export async function richiediUtente(): Promise<Utente> {
  const u = await utenteCorrente();
  if (!u) redirect("/login");
  return u;
}

/** Per azioni che modificano dati: blocca chi ha accesso in sola lettura. */
export async function richiediEditor(): Promise<Utente> {
  const u = await richiediUtente();
  if (u.ruolo === "lettura" || u.ruolo === "commercialista") throw new Error("Accesso in sola lettura");
  return u;
}
