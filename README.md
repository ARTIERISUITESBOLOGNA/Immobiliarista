# Immobiliarista

Gestione del patrimonio immobiliare in un unico posto. Comprende:

- **Immobili:** dati catastali, titolari e quote, costi, valore stimato e storico delle situazioni.
- **Condomini:** rate, riparti per voce con il riconoscimento della propria unità, amministratori.
- **Locazioni:** contratti, inquilini, canoni, incassi, garanzie e affitti brevi.
- **Scadenzario, cash flow e fisco:** IMU e cedolare secca.
- **Documenti e posta:** caricamento di documenti, lettura della posta da Email e PEC, lettura automatica dei dati con un modello open source locale (gratuito) e conferma manuale.

Fase 1: pensata per essere usata e collaudata sul proprio portafoglio, in locale.

---

## 1. Avvio rapido (sul tuo PC)

Requisiti: **Node.js 20 o superiore** (https://nodejs.org) e Git.

```bash
git clone https://github.com/ARTIERISUITESBOLOGNA/Immobiliarista.git
cd Immobiliarista
git checkout claude/fase-1
npm install
npm run dev
```

Apri **http://localhost:3000** e accedi con l'utente demo:

| Email | Password |
|---|---|
| `demo@immobiliarista.local` | `demo1234` |

Al primo avvio:

- il database viene creato da solo nella cartella `data/`, senza installare nulla (PGlite, cioè Postgres incorporato);
- vengono caricati i **dati dimostrativi**: 10 immobili, 3 titolari, condomini, contratti e documenti di esempio.

Per ripartire da zero, ferma l'app, cancella la cartella `data/` e riavvia.

Per **iniziare con i tuoi dati veri, senza dati demo**:

```bash
# ferma l'app, poi:
rm -rf data
SEED_DEMO=false npm run dev      # su Windows PowerShell: $env:SEED_DEMO="false"; npm run dev
```

Con `SEED_DEMO=false`, al primo accesso la pagina chiede di **creare il tuo account amministratore** (nome, email, password).

Puoi inserire immobili e contratti già in essere. Una casella, attiva di default, considera già gestite le scadenze passate (canoni incassati, IMU degli anni precedenti), così non compaiono "in ritardo". Se una di queste non lo era davvero, la riapri dallo **Scadenzario** (vista "Tutte, anche fatte").

### Versione ottimizzata (più veloce)

```bash
npm run build
COOKIE_INSECURE=true npm start   # COOKIE_INSECURE serve solo se apri l'app in http e non https
```

---

## 2. Lettura automatica dei documenti (facoltativa, gratuita)

Serve a leggere riparti, avvisi di rata, contratti e visure (PDF digitali, scansioni e foto) e a proporre i dati da confermare. Usa un **modello open source che gira sul tuo computer** tramite [Ollama](https://ollama.com): nessun costo, nessun account e i documenti non escono dal computer.

1. Installa Ollama da https://ollama.com/download e aprilo.
2. Nel Terminale scarica il modello (circa 6 GB, una volta sola):
   ```bash
   ollama pull qwen2.5vl:7b
   ```
3. In **Impostazioni** lo stato diventa "Attiva".

Requisiti consigliati: Mac con chip Apple (M1 o successivi) e 16 GB di memoria. Tieni Ollama aperto quando usi l'app.

Come funziona:

- **PDF digitali:** si legge il testo, da pochi secondi a un minuto.
- **Scansioni e foto:** le pagine vengono "guardate" dal modello come immagini. È più lento e legge le prime 6 pagine scansionate.
- **Lettura in sottofondo:** puoi continuare a lavorare, e la pagina si aggiorna da sola quando il risultato è in "Da confermare".
- **Controlla sempre:** la precisione è inferiore a un servizio a pagamento, quindi verifica i dati prima di confermare. Nulla viene registrato senza il tuo clic.

Senza Ollama l'app funziona lo stesso: i documenti si caricano e i dati si inseriscono a mano.

**In alternativa, a pagamento:** con `ESTRAZIONE=claude` nel file `.env.local` si usa Claude via API, con `ant auth login` o `ANTHROPIC_API_KEY`. È più preciso ma ha costi a consumo.

---

## 3. Collegare la posta (Email e PEC)

Vai su **Impostazioni → Caselle di posta → Aggiungi**:

| Casella | Server IMAP | Porta | Password |
|---|---|---|---|
| Gmail | `imap.gmail.com` | 993 | **password per app**: Account Google → Sicurezza → Verifica in 2 passaggi → Password per le app |
| PEC Aruba | `imaps.pec.aruba.it` | 993 | password della casella PEC |
| Altre PEC | quello indicato dal gestore | 993 | password della casella |

Come funziona:

- **Prova la connessione** verifica i dati prima di salvarli.
- La password viene salvata **cifrata** nel database.
- In **Comunicazioni → Controlla la posta** l'app scarica **solo** i messaggi degli amministratori e degli inquilini registrati, riconosciuti dall'indirizzo Email o PEC. Per questo conviene inserire prima gli indirizzi degli amministratori nella scheda condominio.
- Le PEC vengono aperte dalla busta `postacert.eml`.
- Gli allegati diventano documenti. Se l'estrazione automatica è attiva, li ritrovi in **Da confermare**.

---

## 4. Cosa provare (percorso consigliato)

1. **Dashboard.** Controlla i KPI e le scadenze in ritardo (nella demo c'è un canone di Studio Villa non incassato). Prova il filtro **Titolare** in alto.
2. **Immobili → Via Zamboni 40 → Catasto.** C'è la variazione da A/4 ad A/3. Dalla Panoramica scegli una data passata ("Situazione al") per vedere i dati di allora.
3. **Immobili → una scheda → Condominio.** Mostra le spese per voce (preventivo e consuntivo) estratte dal riparto per la tua unità.
4. **Condomini → Merulana.** Ha righe del riparto da abbinare ("Bianchi Laura e altri"). Conferma l'abbinamento con *ricorda*: dal riparto successivo il nome verrà riconosciuto da solo.
5. **Da confermare.** Contiene 2 comunicazioni demo già estratte. Aprile, correggi se serve e conferma: rate e scadenze entrano nello scadenzario.
6. **Contratti → Nuovo.** Crea un contratto con un nuovo inquilino e il deposito. Poi registra un incasso e un aggiornamento del canone.
7. **Scadenzario.** Segna una scadenza come fatta, oppure aggiungine una manuale.
8. **Cash flow e Fisco.** Mostrano i prossimi 12 mesi, l'IMU per quota e titolare, e la cedolare.
9. **Storico** di un immobile. È la cronologia di tutte le variazioni (catasto, quote, stati, contratti, amministratori).
10. **Periodi.** Nella Panoramica di un immobile, la card "Periodi" elenca i periodi locato, sfitto, uso proprio, ecc. Puoi aggiungerne uno con date dal/al (anche nel passato), modificarlo o eliminarlo: un periodo sovrapposto accorcia o divide quelli esistenti. I contratti **non** cambiano i periodi da soli; lo fanno solo se spunti la casella apposita.
11. **Mappa.** Mostra tutti gli immobili, con il colore del punto per stato e i filtri per stato, categoria catastale e tipologia; il titolare si sceglie in alto. Trascina un punto per correggerne la posizione, oppure usa "Posiziona a mano" per gli indirizzi non trovati.

### Conteggi dalla data di acquisto

Canoni attesi, scadenze legate all'immobile (contratti, rate condominiali, garanzie), cedolare, redditi, cash flow e rendimento partono dal **mese successivo a quello di acquisto**: quanto viene prima spetta al proprietario precedente, anche se il contratto è più vecchio. L'IMU dell'anno di acquisto (o di vendita/archiviazione) è calcolata sui soli mesi di possesso: conta il mese posseduto per più della metà dei giorni, e il giorno del rogito è dell'acquirente. Restano come sono i movimenti registrati a mano, le scadenze manuali e i documenti.

### Rinnovi taciti, termini di disdetta e lettera di disdetta

Per ogni contratto l'app stima la **prossima scadenza** tenendo conto del rinnovo tacito e il **termine entro cui dare disdetta** (la comunicazione deve arrivare all'altra parte entro quella data). Le regole si ricavano dal tipo: 4+4 e 3+2 (L. 431/1998), 6+6 e 9+9 (L. 392/1978), transitorio senza rinnovo, studenti con rinnovo per uguale periodo. Alla prima scadenza il locatore può solo negare il rinnovo per i motivi di legge, quindi vengono mostrati due termini: diniego motivato e disdetta libera alla scadenza successiva. Nel contratto puoi correggere la durata del rinnovo e i mesi di preavviso (vuoti = dal tipo; rinnovo 0 = non si rinnova). Un contratto che si rinnova tacitamente resta attivo oltre la data di fine scritta finché non lo cessi: i canoni attesi continuano nello scadenzario e nel cash flow.

Nella scheda del contratto, riquadro **Rinnovo e disdetta**, i pulsanti scaricano la lettera in Word (disdetta, oppure diniego di rinnovo con l'elenco dei motivi di legge) già compilata con locatori, conduttori, immobile, catasto e registrazione. I dati mancanti sono evidenziati in giallo: completa residenza/sede, PEC e legale rappresentante dei titolari in **Titolari**. Rivedi sempre la lettera prima di inviarla per PEC o raccomandata A/R.

### Importare molti dati da CSV (anche compilati da un LLM)

Menu **Archivio → Importa CSV**. Ci sono sei modelli: **Immobili e catasto**, **Condomini e amministratori**, **Rate condominiali**, **Riparti per voce**, **Inquilini** e **Contratti di locazione**.

1. **Copia istruzioni per LLM** e incollale nel tuo LLM insieme ai documenti (visure, atti, riparti), oppure scarica il **modello** e compilalo con Excel.
2. Carica il file oppure incolla la risposta dell'LLM: viene letto solo il blocco CSV. Poi premi **Anteprima**, che segnala gli errori riga per riga senza salvare nulla.
3. Per ciò che esiste già scegli **Salta**, **Aggiorna** o **Crea comunque**. Aggiorna corregge i dati attuali; con `catasto_dal`, `quote_dal` o `amministratore_dal` successivi crea invece una nuova situazione nello storico. Premi **Importa**: si salva tutto insieme o niente.

I titolari non vengono creati dal CSV: se un titolare non è nell'app, l'unità viene importata senza quote e la titolarità va inserita a mano. Ordine consigliato: titolari, immobili, condomini, rate, riparti.

**Inquilini e contratti.** Importa prima gli inquilini (anagrafica, uno per riga), poi i contratti: le colonne `conduttore_1`…`conduttore_3` e `garante` indicano gli inquilini per codice fiscale/partita IVA o per nome. Il contratto può includere canone attuale (con data e causale), deposito o garanzia, estremi di registrazione e CIN. La colonna `immobile` è facoltativa: se corrisponde a un immobile (per nome o indirizzo) l'anteprima lo propone, ma puoi cambiarlo dal menu a tendina o lasciare «da assegnare dopo». I contratti senza immobile compaiono in **Contratti → Da assegnare** e restano esclusi da scadenzario, flussi, fisco e periodi finché non li assegni.

### Modificare e ordinare gli elenchi

- **Modifica**: ogni riga degli elenchi (costi, manutenzioni, valutazioni, mutui, unità, titolari, nomi alternativi, condomini, rate, voci dei riparti, inquilini, contratti, persone, garanzie, prenotazioni, note, documenti, caselle di posta, aliquote, utenti, scadenze manuali) ha il pulsante **Modifica**: la riga diventa un modulo già compilato con **Salva** e **Annulla**. Se c'è un errore il modulo resta aperto.
- **Ordine**: sopra ogni elenco con più di una voce c'è **Ordina**: *Predefinito* (per data o come prima), *Alfabetico*, *Ordine di inserimento* o *Manuale*. Per l'ordine manuale trascina la riga con ⠿ oppure usa ▲▼. La scelta è salvata nel database per ogni elenco e vale per tutti gli utenti e i dispositivi. Gli elenchi cronologici (scadenzario, cash flow, storico, comunicazioni, periodi, versioni catastali) restano per data.
- **Numeri**: nelle caselle la virgola separa i decimali e il punto le migliaia, anche quando incolli: `1.234,56` = milleduecentotrentaquattro e 56; `45.123` = quarantacinquemila centoventitré. Si possono incollare anche `€` e `%`. Attenzione: `1234.56` scritto col punto diventa 123456.

### Mappa e privacy

La posizione degli immobili viene cercata su **OpenStreetMap** (Nominatim). Viene inviato solo l'indirizzo dell'immobile, mai nomi, quote o importi: alla creazione, quando cambi indirizzo e con il pulsante "Trova posizioni dagli indirizzi". Anche lo sfondo della mappa viene scaricato da OpenStreetMap. Una posizione spostata a mano non viene più ricalcolata.

---

## 5. Variabili di configurazione

Tutte facoltative. Vanno nel file `.env.local`.

| Variabile | A cosa serve | Predefinito |
|---|---|---|
| `DATABASE_URL` | Usa un Postgres esterno (es. `postgres://utente:pwd@host:5432/db`) al posto di quello incorporato | non impostata: PGlite in `data/db` |
| `PGLITE_DIR` | Cartella del database incorporato (`memory://` = solo in memoria) | `data/db` |
| `SEED_DEMO` | `false` = nessun dato dimostrativo al primo avvio | `true` |
| `APP_SECRET` | Chiave per cifrare le password IMAP. **In produzione impostala** e conservala: se la perdi, le password salvate vanno reinserite | generata in `data/secret.key` |
| `UPLOAD_DIR` | Dove salvare i documenti caricati | `data/uploads` |
| `LIMITE_CARICAMENTO` | Dimensione massima di un caricamento (tutti i file inviati insieme), es. `500mb` | `200mb` |
| `ESTRAZIONE` | Motore di lettura: `locale` (Ollama), `claude` (a pagamento) o `nessuna` | `locale` |
| `OLLAMA_MODEL` | Modello locale | `qwen2.5vl:7b` |
| `OLLAMA_URL` | Indirizzo di Ollama | `http://127.0.0.1:11434` |
| `OLLAMA_MAX_PAGINE` | Pagine scansionate lette per documento | `6` |
| `CLAUDE_MODEL` | Modello Claude, solo con `ESTRAZIONE=claude` | `claude-opus-5-5` |
| `NOMINATIM_URL` | Servizio per trovare le coordinate dagli indirizzi | OpenStreetMap pubblico |
| `ANTHROPIC_API_KEY` | Chiave API, in alternativa a `ant auth login` | non impostata |
| `OGGI` | Simula la data odierna (`AAAA-MM-GG`), utile per i test | data reale |
| `COOKIE_INSECURE` | `true` per usare `npm start` in http | non impostata |

**Backup:** copia la cartella `data/`, che contiene database, documenti e chiave, con l'app ferma.

---

## 6. Comandi per sviluppatori

```bash
npm test             # test automatici (calcoli IMU/cedolare, storico, scadenze, abbinamenti, sicurezza)
npm run typecheck    # controllo dei tipi
npm run db:generate  # genera una nuova migrazione dopo una modifica a src/db/schema.ts
npm run db:migrate   # applica le migrazioni (avviene anche in automatico all'avvio)
```

Le tecnologie usate sono Next.js 16 (App Router e server actions), React 19, Drizzle ORM, PGlite/Postgres, imapflow + mailparser e Anthropic SDK.

Struttura:

```
src/db/            schema, connessione, dati demo
src/lib/           logica di dominio (calcoli.ts, storico.ts, portafoglio.ts, posta.ts, estrazione.ts, ...)
src/app/(app)/     pagine e azioni (cartella azioni/)
src/components/    componenti dell'interfaccia
drizzle/           migrazioni SQL
```

---

## 7. Limiti noti (Fase 1)

- **Calcoli fiscali indicativi.** IMU: rendita × 1,05 × moltiplicatore × aliquota, con aliquota per immobile e abitazione principale esente (escluse A/1, A/8, A/9). Cedolare: 21% o 10% sul canone da contratto. Non sostituiscono il commercialista: niente detrazioni, IRPEF ordinaria o IRES per le società.
- **Cash flow** basato sui canoni da contratto e sugli incassi registrati: non c'è collegamento con la banca. Il rendimento non ipotizza rinnovi, quindi un contratto in scadenza nei prossimi 12 mesi lo abbassa.
- **Valore OMI automatico** non ancora disponibile: per ora il valore si inserisce a mano.
- **Non ancora collaudati dal vivo:**
  - la lettura con il modello locale reale (provata con un servizio simulato: PDF digitali, scansioni e foto arrivano correttamente al modello, ma la qualità della lettura va verificata sui tuoi documenti);
  - la lettura IMAP su caselle reali.

  Sono stati provati con dati simulati e controlli di errore. Segnala qualsiasi anomalia.
- Un utente amministratore per installazione. I ruoli (editor, lettura, commercialista) esistono, ma la gestione multi-utente e multi-cliente è prevista per la versione SaaS.
