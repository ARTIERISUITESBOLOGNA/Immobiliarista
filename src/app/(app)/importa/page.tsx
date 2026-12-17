import { Card, Testata } from "@/components/ui";
import { richiediEditor } from "@/lib/auth";
import { ELENCO_MODELLI } from "@/lib/importazione/modelli";
import { ImportaCsv } from "./ImportaCsv";

export const metadata = { title: "Importa da CSV" };

export default async function Importa() {
  await richiediEditor();
  return (
    <>
      <Testata titolo="Importa da CSV" sotto="Carica molti dati insieme, anche compilati da un LLM a partire dai tuoi documenti" />
      <Card>
        <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}>
          <li>Scegli la categoria e premi <b>Copia istruzioni per LLM</b>. Incollale nel tuo LLM insieme ai documenti (visure, atti, riparti…), oppure compila il <b>modello</b> con Excel.</li>
          <li>Carica il file CSV o incolla la risposta dell&apos;LLM e premi <b>Anteprima</b>: vedi cosa verrà creato e gli errori riga per riga.</li>
          <li>Per ciò che esiste già scegli <b>Salta</b>, <b>Aggiorna</b> o <b>Crea comunque</b>, poi <b>Importa</b>. Si salva tutto insieme o niente.</li>
        </ol>
        <p className="note">Ordine consigliato: prima i titolari (a mano, in Titolari), poi immobili, condomini, rate e riparti; per le locazioni prima gli inquilini, poi i contratti. Un contratto senza immobile finisce in Contratti, «Da assegnare»: l&apos;immobile lo scegli lì quando vuoi. Un LLM può sbagliare: controlla l&apos;anteprima prima di importare.</p>
      </Card>
      {ELENCO_MODELLI.map((m) => (
        <Card key={m.id} titolo={m.titolo} className="mt">
          <p className="sub" style={{ marginTop: 0 }}>{m.descrizione} {m.riga}</p>
          {m.note.map((n) => <p key={n} className="note" style={{ marginTop: 4 }}>{n}</p>)}
          <details className="mt">
            <summary>Colonne ({m.colonne.length})</summary>
            <div className="scroll">
              <table>
                <tbody>
                  {m.colonne.map((c) => (
                    <tr key={c.nome}>
                      <td className="mono">{c.nome}{c.obbligatoria ? " *" : ""}</td>
                      <td className="sub">{c.descrizione}{c.valori ? ` — ${c.valori.join(", ")}` : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <div className="mt"><ImportaCsv m={m} /></div>
        </Card>
      ))}
    </>
  );
}
