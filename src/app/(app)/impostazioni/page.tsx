import { eq } from "drizzle-orm";
import { contesto } from "@/lib/contesto";
import { schema } from "@/db";
import { statoLettura } from "@/lib/estrazione";
import { MODELLO_LOCALE } from "@/lib/estrazione-locale";
import { PRESET } from "@/lib/posta";
import { Aggiungi, Card, Messaggio, Opzioni, Tag, Testata, Vuoto } from "@/components/ui";
import { Ritorno } from "@/components/campi";
import { Invia } from "@/components/Invia";
import {
  aggiungiCasella, aggiungiParametro, aggiungiUtente, cambiaPassword, eliminaCasella, eliminaParametro, eliminaUtente,
  modificaCasella, provaCasellaAzione, sincronizzaCasella,
} from "../azioni/impostazioni";

export const metadata = { title: "Impostazioni" };
const R = "/impostazioni";

export default async function Impostazioni({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { p, db, ws, utente, oggi } = await contesto();
  const caselle = await db.select().from(schema.casellePosta).where(eq(schema.casellePosta.workspaceId, ws));
  const utenti = await db.select().from(schema.utenti).where(eq(schema.utenti.workspaceId, ws));
  const lettura = await statoLettura();
  const admin = utente.ruolo === "admin";

  return (
    <>
      <Testata titolo="Impostazioni" />
      <Messaggio sp={sp} />
      <div className="grid">
        <Card titolo="Lettura automatica dei documenti">
          {lettura.ok ? (
            <p><Tag tono="o">Attiva</Tag> Lettura con {lettura.descrizione}.</p>
          ) : (
            <p><Tag tono="m">Non attiva</Tag> {lettura.problema?.replace(" (vedi Impostazioni)", "")} Senza lettura automatica i documenti si caricano comunque, ma i dati vanno inseriti a mano.</p>
          )}
          {lettura.motore === "locale" && (
            <>
              <h3>Come attivarla (una volta sola, gratis)</h3>
              <ol className="sub">
                <li>Scarica e installa <b>Ollama</b> da <a href="https://ollama.com/download" target="_blank" rel="noreferrer">ollama.com/download</a> (versione per Mac), poi aprilo: compare un&apos;icona nella barra in alto.</li>
                <li>Nel Terminale scarica il modello (circa 6 GB, una volta sola): <code>ollama pull {MODELLO_LOCALE}</code></li>
                <li>Ricarica questa pagina: lo stato diventa &quot;Attiva&quot;.</li>
              </ol>
              <p className="note">Il modello gira sul tuo computer: i documenti non vengono inviati a nessuno. Un PDF digitale si legge in pochi secondi o un minuto; una scansione richiede di più (vengono lette le prime {process.env.OLLAMA_MAX_PAGINE ?? 6} pagine). La precisione è inferiore a un servizio a pagamento: controlla sempre i dati prima di confermare. Tieni Ollama aperto quando usi l&apos;app.</p>
            </>
          )}
        </Card>

        <Card titolo="Caselle di posta (Gmail, PEC)">
          {caselle.length ? caselle.map((c) => (
            <div key={c.id} className="ev" style={{ paddingTop: 12 }}>
              <div className="head" style={{ marginBottom: 4 }}>
                <div><b>{c.nome}</b> <Tag>{c.tipo.toUpperCase()}</Tag><div className="sub">{c.utente} · {c.host}:{c.porta} · cartella {c.cartella} · {c.filtroMittenti ? "solo mittenti conosciuti" : "tutti i messaggi"}</div>
                  <div className="sub">Ultimo controllo: {c.ultimaSync ? c.ultimaSync.toLocaleString("it-IT") : "mai"}{c.ultimoErrore && <span className="pill-m"> · {c.ultimoErrore}</span>}</div>
                </div>
                <div className="actions">
                  <form action={provaCasellaAzione}><Ritorno a={R} /><input type="hidden" name="id" value={c.id} /><Invia className="btn ghost sm">Prova</Invia></form>
                  <form action={sincronizzaCasella}><Ritorno a={R} /><input type="hidden" name="id" value={c.id} /><Invia className="btn sm">Controlla ora</Invia></form>
                </div>
              </div>
              <Aggiungi label="Modifica">
                <form action={modificaCasella} className="form">
                  <Ritorno a={R} /><input type="hidden" name="id" value={c.id} />
                  <label>Nome<input name="nome" required defaultValue={c.nome} /></label>
                  <label>Server IMAP<input name="host" required defaultValue={c.host} /></label>
                  <label>Porta<input type="number" name="porta" defaultValue={c.porta} /></label>
                  <label>Utente<input name="utente" required defaultValue={c.utente} /></label>
                  <label>Nuova password (vuota = invariata)<input type="password" name="password" autoComplete="new-password" /></label>
                  <label>Cartella<input name="cartella" defaultValue={c.cartella} /></label>
                  <label className="chk"><input type="checkbox" name="filtroMittenti" defaultChecked={c.filtroMittenti} />Solo amministratori e inquilini conosciuti</label>
                  <label className="chk"><input type="checkbox" name="ricomincia" />Rileggi gli ultimi 60 giorni</label>
                  <div className="act"><Invia>Salva</Invia></div>
                </form>
                <form action={eliminaCasella} className="mt"><Ritorno a={R} /><input type="hidden" name="id" value={c.id} /><Invia className="btn ghost sm" conferma="Rimuovere la casella?">Rimuovi casella</Invia></form>
              </Aggiungi>
            </div>
          )) : <Vuoto>Nessuna casella collegata.</Vuoto>}
          <Aggiungi label="Collega una casella" aperto={!caselle.length}>
            <form action={aggiungiCasella} className="form">
              <Ritorno a={R} />
              <label>Tipo<select name="tipo"><Opzioni voci={[["gmail", "Gmail"], ["pec", "PEC (Aruba o altro gestore)"], ["imap", "Altra casella IMAP"]]} /></select></label>
              <label>Nome<input name="nome" required placeholder="PEC personale" /></label>
              <label>Server IMAP (vuoto = predefinito)<input name="host" placeholder="imap.gmail.com / imaps.pec.aruba.it" /></label>
              <label>Porta<input type="number" name="porta" defaultValue={993} /></label>
              <label>Indirizzo / utente<input name="utente" required autoComplete="off" /></label>
              <label>Password (per Gmail: password per app)<input type="password" name="password" required autoComplete="new-password" /></label>
              <label>Cartella<input name="cartella" defaultValue="INBOX" /></label>
              <label className="chk"><input type="checkbox" name="filtroMittenti" defaultChecked />Importa solo da amministratori e inquilini conosciuti</label>
              <div className="act"><Invia>Collega e prova</Invia></div>
              <ul className="note full">
                {Object.entries(PRESET).map(([k, v]) => <li key={k}><b>{k === "pec" ? "PEC" : k === "gmail" ? "Gmail" : "IMAP"}</b>{v.host ? ` (${v.host})` : ""}: {v.nota}</li>)}
                <li>La password è salvata cifrata. L&apos;app legge soltanto: non cancella, non sposta e non invia messaggi.</li>
                <li>Il primo controllo legge gli ultimi 60 giorni; poi solo i messaggi nuovi.</li>
              </ul>
            </form>
          </Aggiungi>
        </Card>

        <Card titolo="Aliquote IMU">
          <p className="note" style={{ marginTop: 0 }}>Senza aliquota specifica si usa quella generale dell&apos;anno; senza nessuna, il 10,6‰. Inserisci le aliquote deliberate dai Comuni.</p>
          {p.parametri.length ? (
            <table>
              <thead><tr><th>Anno</th><th>Comune</th><th className="n">Aliquota</th><th>Note</th><th></th></tr></thead>
              <tbody>
                {[...p.parametri].sort((a, b) => b.anno - a.anno || (a.comune ?? "").localeCompare(b.comune ?? "")).map((x) => (
                  <tr key={x.id}><td>{x.anno}</td><td>{x.comune ?? "Tutti"}</td><td className="n">{String(x.aliquotaImuPerMille).replace(".", ",")}‰</td><td>{x.note ?? ""}</td>
                    <td className="right"><form action={eliminaParametro} className="inline"><Ritorno a={R} /><input type="hidden" name="id" value={x.id} /><Invia className="link">Elimina</Invia></form></td></tr>
                ))}
              </tbody>
            </table>
          ) : <Vuoto>Nessuna aliquota.</Vuoto>}
          <Aggiungi label="Aggiungi aliquota">
            <form action={aggiungiParametro} className="form">
              <Ritorno a={R} />
              <label>Anno<input type="number" name="anno" required defaultValue={Number(oggi.slice(0, 4))} /></label>
              <label>Comune (vuoto = tutti)<input name="comune" list="comuni" /></label>
              <datalist id="comuni">{[...new Set(p.immobili.map((i) => i.comune))].map((c) => <option key={c} value={c} />)}</datalist>
              <label>Aliquota (per mille)<input type="number" step="0.01" name="aliquota" required /></label>
              <label className="full">Note<input name="note" /></label>
              <div className="act"><Invia>Aggiungi</Invia></div>
            </form>
          </Aggiungi>
        </Card>

        <Card titolo="Utenti">
          <table>
            <tbody>
              {utenti.map((u) => (
                <tr key={u.id}><td>{u.nome}</td><td>{u.email}</td><td><Tag>{u.ruolo}</Tag></td>
                  <td className="right">{admin && u.id !== utente.id && <form action={eliminaUtente} className="inline"><Ritorno a={R} /><input type="hidden" name="id" value={u.id} /><Invia className="link" conferma="Rimuovere l'utente?">Rimuovi</Invia></form>}</td></tr>
              ))}
            </tbody>
          </table>
          {admin && (
            <Aggiungi label="Aggiungi utente (es. commercialista in sola lettura)">
              <form action={aggiungiUtente} className="form">
                <Ritorno a={R} />
                <label>Nome<input name="nome" required /></label>
                <label>Email<input type="email" name="email" required autoComplete="off" /></label>
                <label>Password iniziale<input type="password" name="password" required minLength={8} autoComplete="new-password" /></label>
                <label>Ruolo<select name="ruolo"><Opzioni voci={[["lettura", "Sola lettura"], ["commercialista", "Commercialista (sola lettura)"], ["editor", "Può modificare"], ["admin", "Amministratore"]]} /></select></label>
                <div className="act"><Invia>Aggiungi</Invia></div>
              </form>
            </Aggiungi>
          )}
          <Aggiungi label="Cambia la tua password">
            <form action={cambiaPassword} className="form">
              <Ritorno a={R} />
              <label>Nuova password<input type="password" name="password" required minLength={8} autoComplete="new-password" /></label>
              <label>Ripeti<input type="password" name="conferma" required minLength={8} autoComplete="new-password" /></label>
              <div className="act"><Invia>Cambia</Invia></div>
            </form>
          </Aggiungi>
        </Card>
      </div>
    </>
  );
}
