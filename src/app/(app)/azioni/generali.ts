"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { esci, richiediEditor } from "@/lib/auth";
import { getDb } from "@/db";
import * as s from "@/db/schema";
import { MODI, type Modo } from "@/lib/ordinamento";
import { COOKIE_TITOLARE } from "@/lib/contesto";

export async function impostaTitolare(id: string) {
  const jar = await cookies();
  if (id) jar.set(COOKIE_TITOLARE, id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  else jar.delete(COOKIE_TITOLARE);
  revalidatePath("/", "layout");
}

export async function logout() {
  await esci();
  redirect("/login");
}

/** Salva come è ordinato un elenco (e, in modo manuale, l'ordine trascinato). Non ricarica la pagina. */
export async function salvaOrdinamento(lista: string, modo: string, ordine: string[]): Promise<{ ok: boolean; errore?: string }> {
  try {
    const u = await richiediEditor();
    if (typeof lista !== "string" || !lista || lista.length > 200) throw new Error("Elenco non valido.");
    if (!(MODI as readonly string[]).includes(modo)) throw new Error("Ordinamento non valido.");
    const ids = Array.isArray(ordine) ? ordine.filter((x) => typeof x === "string" && x.length <= 64).slice(0, 5000) : [];
    const db = await getDb();
    const valori = { modo: modo as Modo, ordine: modo === "manuale" ? ids : [] };
    await db.insert(s.ordinamenti).values({ workspaceId: u.workspaceId, lista, ...valori })
      .onConflictDoUpdate({ target: [s.ordinamenti.workspaceId, s.ordinamenti.lista], set: valori });
    return { ok: true };
  } catch (e) {
    return { ok: false, errore: e instanceof Error ? e.message : String(e) };
  }
}
