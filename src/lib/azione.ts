import "server-only";
import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { richiediEditor } from "./auth";
import { contesto, type Contesto } from "./contesto";

/**
 * Esegue un'azione di modifica: controlla i permessi, esegue, aggiorna le pagine e torna
 * alla pagina indicata nel campo nascosto "ritorno" con un messaggio di esito.
 * La funzione può restituire un messaggio o un percorso diverso ({ vai: "/..." }).
 */
export async function esegui(
  fd: FormData,
  fn: (c: Contesto) => Promise<string | { vai?: string; msg?: string; avviso?: boolean } | void>,
) {
  await richiediEditor();
  const c = await contesto();
  let dove = String(fd.get("ritorno") ?? "") || "/";
  let msg = "Salvato.";
  let ok = true;
  try {
    const r = await fn(c);
    if (typeof r === "string") msg = r;
    else if (r) {
      if (r.vai) dove = r.vai;
      if (r.msg) msg = r.msg;
      if (r.avviso) ok = false;
    }
  } catch (e) {
    unstable_rethrow(e);
    ok = false;
    msg = e instanceof Error ? e.message : String(e);
    console.error(e);
  }
  revalidatePath("/", "layout");
  const [base, hash] = dove.split("#");
  const url = new URL(base, "http://x");
  url.searchParams.delete("ok");
  url.searchParams.delete("errore");
  url.searchParams.set(ok ? "ok" : "errore", msg);
  redirect(url.pathname + url.search + (hash ? "#" + hash : ""));
}

export function richiesto<T>(v: T | null | undefined, nome: string): T {
  if (v === null || v === undefined || v === "") throw new Error(`Manca: ${nome}`);
  return v;
}
