import { redirect } from "next/navigation";
import { accedi, creaPrimoAccount, nessunUtente, utenteCorrente } from "@/lib/auth";
import { getDb } from "@/db";
import { Invia } from "@/components/Invia";

export const metadata = { title: "Accesso" };

async function entra(fd: FormData) {
  "use server";
  const ok = await accedi(String(fd.get("email") ?? ""), String(fd.get("password") ?? ""));
  redirect(ok ? "/" : "/login?errore=1");
}

async function primoAccount(fd: FormData) {
  "use server";
  const errore = await creaPrimoAccount(String(fd.get("nome") ?? ""), String(fd.get("email") ?? ""), String(fd.get("password") ?? ""), String(fd.get("portafoglio") ?? ""));
  redirect(errore ? `/login?msg=${encodeURIComponent(errore)}` : "/");
}

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await getDb();
  if (await utenteCorrente()) redirect("/");
  const sp = await searchParams;
  const demo = process.env.SEED_DEMO !== "false";

  if (await nessunUtente()) {
    return (
      <div className="login">
        <div className="card">
          <h1>Immobiliarista</h1>
          <p className="muted">Primo avvio: crea il tuo account amministratore.</p>
          {sp.msg && <div className="avviso err">{sp.msg}</div>}
          <form action={primoAccount} className="form" style={{ gridTemplateColumns: "1fr" }}>
            <label>Nome<input name="nome" required autoComplete="name" /></label>
            <label>Email<input name="email" type="email" required autoComplete="username" /></label>
            <label>Password (almeno 8 caratteri)<input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
            <label>Nome del portafoglio<input name="portafoglio" placeholder="Il mio portafoglio" /></label>
            <Invia>Crea account</Invia>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="login">
      <div className="card">
        <h1>Immobiliarista</h1>
        <p className="muted">Accedi per gestire il tuo patrimonio.</p>
        {sp.errore && <div className="avviso err">Email o password non corretti.</div>}
        {sp.msg && <div className="avviso err">{sp.msg}</div>}
        <form action={entra} className="form" style={{ gridTemplateColumns: "1fr" }}>
          <label>
            Email
            <input name="email" type="email" autoComplete="username" required defaultValue={demo ? "demo@immobiliarista.local" : ""} />
          </label>
          <label>
            Password
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          <Invia>Accedi</Invia>
        </form>
        {demo && <p className="note">Prova: demo@immobiliarista.local, password demo1234.</p>}
      </div>
    </div>
  );
}
