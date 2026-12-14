CREATE TABLE "alias_soggetti" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"soggetto_id" text NOT NULL,
	"alias" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "amministratori" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"condominio_id" text NOT NULL,
	"studio" text NOT NULL,
	"email" text,
	"pec" text,
	"telefono" text,
	"iban" text,
	"dal" date NOT NULL,
	"al" date
);
--> statement-breakpoint
CREATE TABLE "caselle_posta" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"nome" text NOT NULL,
	"tipo" text NOT NULL,
	"host" text NOT NULL,
	"porta" integer DEFAULT 993 NOT NULL,
	"utente" text NOT NULL,
	"password_cifrata" text NOT NULL,
	"cartella" text DEFAULT 'INBOX' NOT NULL,
	"filtro_mittenti" boolean DEFAULT true NOT NULL,
	"ultimo_uid" integer,
	"ultima_sync" timestamp with time zone,
	"ultimo_errore" text
);
--> statement-breakpoint
CREATE TABLE "comunicazioni" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"casella_id" text,
	"canale" text NOT NULL,
	"message_id" text,
	"mittente" text NOT NULL,
	"oggetto" text NOT NULL,
	"testo" text,
	"ricevuta_il" timestamp with time zone NOT NULL,
	"condominio_id" text,
	"inquilino_id" text,
	"stato" text DEFAULT 'nuova' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "condomini" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"nome" text NOT NULL,
	"codice_fiscale" text,
	"indirizzo" text,
	"note" text,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contratti" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"unita_id" text NOT NULL,
	"profilo" text NOT NULL,
	"tipo" text NOT NULL,
	"data_inizio" date NOT NULL,
	"data_fine" date NOT NULL,
	"regime" text NOT NULL,
	"aliquota_cedolare" numeric(5, 2),
	"estremi_registrazione" text,
	"data_registrazione" date,
	"istat" boolean DEFAULT false NOT NULL,
	"istat_percentuale" numeric(5, 2),
	"giorno_pagamento" integer DEFAULT 5 NOT NULL,
	"cin" text,
	"stato" text DEFAULT 'attivo' NOT NULL,
	"cessato_il" date,
	"note" text,
	"documento_id" text,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contratti_inquilini" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"contratto_id" text NOT NULL,
	"inquilino_id" text NOT NULL,
	"ruolo" text DEFAULT 'conduttore' NOT NULL,
	"dal" date NOT NULL,
	"al" date
);
--> statement-breakpoint
CREATE TABLE "costi_acquisto" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"immobile_id" text NOT NULL,
	"soggetto_id" text,
	"voce" text NOT NULL,
	"descrizione" text,
	"importo" numeric(14, 2) NOT NULL,
	"data" date NOT NULL,
	"fornitore" text,
	"documento_id" text
);
--> statement-breakpoint
CREATE TABLE "documenti" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"nome_file" text NOT NULL,
	"mime" text NOT NULL,
	"percorso" text NOT NULL,
	"dimensione" integer NOT NULL,
	"tipo" text,
	"immobile_id" text,
	"contratto_id" text,
	"inquilino_id" text,
	"condominio_id" text,
	"comunicazione_id" text,
	"scadenza" date,
	"stato_estrazione" text DEFAULT 'nessuna' NOT NULL,
	"estrazione" jsonb,
	"errore_estrazione" text,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "esercizi" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"condominio_id" text NOT NULL,
	"anno" integer NOT NULL,
	"tipo" text NOT NULL,
	"approvato_il" date,
	"stato" text DEFAULT 'da_verificare' NOT NULL,
	"documento_id" text
);
--> statement-breakpoint
CREATE TABLE "garanzie" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"contratto_id" text,
	"inquilino_id" text,
	"tipo" text NOT NULL,
	"importo" numeric(14, 2),
	"descrizione" text,
	"versata_il" date,
	"scadenza" date,
	"restituita_il" date,
	"documento_id" text
);
--> statement-breakpoint
CREATE TABLE "immobili" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"nome" text NOT NULL,
	"indirizzo" text NOT NULL,
	"comune" text NOT NULL,
	"provincia" text,
	"cap" text,
	"tipologia" text,
	"superficie_mq" double precision,
	"zona_omi" text,
	"latitudine" double precision,
	"longitudine" double precision,
	"note" text,
	"archiviato_il" date,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inquilini" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"tipo" text DEFAULT 'persona' NOT NULL,
	"nome" text NOT NULL,
	"codice_fiscale" text,
	"partita_iva" text,
	"nascita" text,
	"residenza" text,
	"email" text,
	"telefono" text,
	"iban" text,
	"legale_rappresentante" text,
	"archiviato_il" date,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "manutenzioni" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"immobile_id" text NOT NULL,
	"data" date NOT NULL,
	"descrizione" text NOT NULL,
	"fornitore" text,
	"importo" numeric(14, 2) NOT NULL,
	"straordinaria" boolean DEFAULT false NOT NULL,
	"a_carico" text DEFAULT 'proprietario' NOT NULL,
	"capitalizzata" boolean DEFAULT false NOT NULL,
	"bonus" text,
	"prossima_scadenza" date,
	"documento_id" text
);
--> statement-breakpoint
CREATE TABLE "movimenti" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"data" date NOT NULL,
	"importo" numeric(14, 2) NOT NULL,
	"direzione" text NOT NULL,
	"categoria" text NOT NULL,
	"descrizione" text,
	"immobile_id" text,
	"soggetto_id" text,
	"origine_tipo" text,
	"origine_id" text,
	"competenza" text,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mutui" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"immobile_id" text NOT NULL,
	"soggetto_id" text,
	"banca" text NOT NULL,
	"importo_iniziale" numeric(14, 2),
	"rata_mensile" numeric(14, 2) NOT NULL,
	"giorno_rata" integer DEFAULT 1 NOT NULL,
	"data_inizio" date NOT NULL,
	"data_fine" date NOT NULL
);
--> statement-breakpoint
CREATE TABLE "note_inquilini" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"inquilino_id" text NOT NULL,
	"data" date NOT NULL,
	"canale" text NOT NULL,
	"testo" text NOT NULL,
	"autore" text,
	"richiesta_intervento" boolean DEFAULT false NOT NULL,
	"comunicazione_id" text,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "parametri_fiscali" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"anno" integer NOT NULL,
	"comune" text,
	"aliquota_imu_per_mille" numeric(6, 3) NOT NULL,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "prenotazioni" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"unita_id" text NOT NULL,
	"canale" text NOT NULL,
	"ospite" text,
	"arrivo" date NOT NULL,
	"partenza" date NOT NULL,
	"lordo" numeric(14, 2) NOT NULL,
	"commissione" numeric(14, 2),
	"tassa_soggiorno" numeric(14, 2)
);
--> statement-breakpoint
CREATE TABLE "quotazioni_omi" (
	"id" text PRIMARY KEY NOT NULL,
	"semestre" text NOT NULL,
	"comune" text NOT NULL,
	"zona" text NOT NULL,
	"tipologia" text NOT NULL,
	"stato_conservativo" text,
	"eur_mq_min" numeric(14, 2) NOT NULL,
	"eur_mq_max" numeric(14, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quote" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"unita_id" text NOT NULL,
	"soggetto_id" text NOT NULL,
	"diritto" text DEFAULT 'proprieta' NOT NULL,
	"percentuale" numeric(7, 4) NOT NULL,
	"abitazione_principale" boolean DEFAULT false NOT NULL,
	"causale" text,
	"dal" date NOT NULL,
	"al" date
);
--> statement-breakpoint
CREATE TABLE "rate_condominiali" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"condominio_id" text NOT NULL,
	"unita_id" text,
	"tipo" text NOT NULL,
	"descrizione" text NOT NULL,
	"importo" numeric(14, 2) NOT NULL,
	"scadenza" date NOT NULL,
	"pagata_il" date,
	"quota_inquilino" numeric(14, 2),
	"iban" text,
	"esercizio_id" text,
	"documento_id" text,
	"comunicazione_id" text
);
--> statement-breakpoint
CREATE TABLE "righe_riparto" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"esercizio_id" text NOT NULL,
	"nome" text NOT NULL,
	"scala" text,
	"interno" text,
	"millesimi" numeric(9, 3),
	"totale" numeric(14, 2),
	"unita_id" text,
	"abbinamento_confermato" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scadenze" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"data" date NOT NULL,
	"titolo" text NOT NULL,
	"categoria" text NOT NULL,
	"importo" numeric(14, 2),
	"immobile_id" text,
	"fatta_il" date,
	"note" text,
	"comunicazione_id" text
);
--> statement-breakpoint
CREATE TABLE "scadenze_chiuse" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"chiave" text NOT NULL,
	"chiusa_il" date NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessioni" (
	"id" text PRIMARY KEY NOT NULL,
	"utente_id" text NOT NULL,
	"scade_il" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "soggetti" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"tipo" text NOT NULL,
	"nome" text NOT NULL,
	"codice_fiscale" text,
	"partita_iva" text,
	"regime_fiscale" text,
	"note" text,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stati_immobile" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"immobile_id" text NOT NULL,
	"stato" text NOT NULL,
	"dal" date NOT NULL,
	"al" date
);
--> statement-breakpoint
CREATE TABLE "unita" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"immobile_id" text NOT NULL,
	"etichetta" text NOT NULL,
	"scala" text,
	"interno" text,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "unita_condominio" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"condominio_id" text NOT NULL,
	"unita_id" text NOT NULL,
	"millesimi" numeric(9, 3)
);
--> statement-breakpoint
CREATE TABLE "utenti" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"email" text NOT NULL,
	"nome" text NOT NULL,
	"password_hash" text NOT NULL,
	"ruolo" text DEFAULT 'admin' NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "valutazioni" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"immobile_id" text NOT NULL,
	"data" date NOT NULL,
	"fonte" text NOT NULL,
	"valore" numeric(14, 2) NOT NULL,
	"valore_min" numeric(14, 2),
	"valore_max" numeric(14, 2),
	"riferimento" boolean DEFAULT false NOT NULL,
	"note" text,
	"documento_id" text
);
--> statement-breakpoint
CREATE TABLE "versioni_canone" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"contratto_id" text NOT NULL,
	"importo_mensile" numeric(14, 2) NOT NULL,
	"causale" text NOT NULL,
	"dal" date NOT NULL,
	"al" date
);
--> statement-breakpoint
CREATE TABLE "versioni_catastali" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"unita_id" text NOT NULL,
	"comune_catastale" text,
	"sezione" text,
	"foglio" text,
	"particella" text,
	"subalterno" text,
	"categoria" text NOT NULL,
	"classe" text,
	"consistenza" text,
	"rendita" numeric(14, 2) NOT NULL,
	"superficie_catastale" double precision,
	"causale" text,
	"dal" date NOT NULL,
	"al" date
);
--> statement-breakpoint
CREATE TABLE "voci_riparto" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"riga_id" text NOT NULL,
	"voce" text NOT NULL,
	"tabella" text,
	"millesimi" numeric(9, 3),
	"importo" numeric(14, 2) NOT NULL,
	"pagina" integer
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" text PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "alias_soggetti" ADD CONSTRAINT "alias_soggetti_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alias_soggetti" ADD CONSTRAINT "alias_soggetti_soggetto_id_soggetti_id_fk" FOREIGN KEY ("soggetto_id") REFERENCES "public"."soggetti"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "amministratori" ADD CONSTRAINT "amministratori_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "amministratori" ADD CONSTRAINT "amministratori_condominio_id_condomini_id_fk" FOREIGN KEY ("condominio_id") REFERENCES "public"."condomini"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "caselle_posta" ADD CONSTRAINT "caselle_posta_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comunicazioni" ADD CONSTRAINT "comunicazioni_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comunicazioni" ADD CONSTRAINT "comunicazioni_casella_id_caselle_posta_id_fk" FOREIGN KEY ("casella_id") REFERENCES "public"."caselle_posta"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comunicazioni" ADD CONSTRAINT "comunicazioni_condominio_id_condomini_id_fk" FOREIGN KEY ("condominio_id") REFERENCES "public"."condomini"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comunicazioni" ADD CONSTRAINT "comunicazioni_inquilino_id_inquilini_id_fk" FOREIGN KEY ("inquilino_id") REFERENCES "public"."inquilini"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "condomini" ADD CONSTRAINT "condomini_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contratti" ADD CONSTRAINT "contratti_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contratti" ADD CONSTRAINT "contratti_unita_id_unita_id_fk" FOREIGN KEY ("unita_id") REFERENCES "public"."unita"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contratti_inquilini" ADD CONSTRAINT "contratti_inquilini_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contratti_inquilini" ADD CONSTRAINT "contratti_inquilini_contratto_id_contratti_id_fk" FOREIGN KEY ("contratto_id") REFERENCES "public"."contratti"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contratti_inquilini" ADD CONSTRAINT "contratti_inquilini_inquilino_id_inquilini_id_fk" FOREIGN KEY ("inquilino_id") REFERENCES "public"."inquilini"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "costi_acquisto" ADD CONSTRAINT "costi_acquisto_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "costi_acquisto" ADD CONSTRAINT "costi_acquisto_immobile_id_immobili_id_fk" FOREIGN KEY ("immobile_id") REFERENCES "public"."immobili"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "costi_acquisto" ADD CONSTRAINT "costi_acquisto_soggetto_id_soggetti_id_fk" FOREIGN KEY ("soggetto_id") REFERENCES "public"."soggetti"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documenti" ADD CONSTRAINT "documenti_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documenti" ADD CONSTRAINT "documenti_immobile_id_immobili_id_fk" FOREIGN KEY ("immobile_id") REFERENCES "public"."immobili"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documenti" ADD CONSTRAINT "documenti_contratto_id_contratti_id_fk" FOREIGN KEY ("contratto_id") REFERENCES "public"."contratti"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documenti" ADD CONSTRAINT "documenti_inquilino_id_inquilini_id_fk" FOREIGN KEY ("inquilino_id") REFERENCES "public"."inquilini"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documenti" ADD CONSTRAINT "documenti_condominio_id_condomini_id_fk" FOREIGN KEY ("condominio_id") REFERENCES "public"."condomini"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "esercizi" ADD CONSTRAINT "esercizi_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "esercizi" ADD CONSTRAINT "esercizi_condominio_id_condomini_id_fk" FOREIGN KEY ("condominio_id") REFERENCES "public"."condomini"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garanzie" ADD CONSTRAINT "garanzie_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garanzie" ADD CONSTRAINT "garanzie_contratto_id_contratti_id_fk" FOREIGN KEY ("contratto_id") REFERENCES "public"."contratti"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garanzie" ADD CONSTRAINT "garanzie_inquilino_id_inquilini_id_fk" FOREIGN KEY ("inquilino_id") REFERENCES "public"."inquilini"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "immobili" ADD CONSTRAINT "immobili_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inquilini" ADD CONSTRAINT "inquilini_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manutenzioni" ADD CONSTRAINT "manutenzioni_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manutenzioni" ADD CONSTRAINT "manutenzioni_immobile_id_immobili_id_fk" FOREIGN KEY ("immobile_id") REFERENCES "public"."immobili"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimenti" ADD CONSTRAINT "movimenti_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimenti" ADD CONSTRAINT "movimenti_immobile_id_immobili_id_fk" FOREIGN KEY ("immobile_id") REFERENCES "public"."immobili"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimenti" ADD CONSTRAINT "movimenti_soggetto_id_soggetti_id_fk" FOREIGN KEY ("soggetto_id") REFERENCES "public"."soggetti"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mutui" ADD CONSTRAINT "mutui_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mutui" ADD CONSTRAINT "mutui_immobile_id_immobili_id_fk" FOREIGN KEY ("immobile_id") REFERENCES "public"."immobili"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mutui" ADD CONSTRAINT "mutui_soggetto_id_soggetti_id_fk" FOREIGN KEY ("soggetto_id") REFERENCES "public"."soggetti"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_inquilini" ADD CONSTRAINT "note_inquilini_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_inquilini" ADD CONSTRAINT "note_inquilini_inquilino_id_inquilini_id_fk" FOREIGN KEY ("inquilino_id") REFERENCES "public"."inquilini"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parametri_fiscali" ADD CONSTRAINT "parametri_fiscali_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prenotazioni" ADD CONSTRAINT "prenotazioni_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prenotazioni" ADD CONSTRAINT "prenotazioni_unita_id_unita_id_fk" FOREIGN KEY ("unita_id") REFERENCES "public"."unita"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote" ADD CONSTRAINT "quote_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote" ADD CONSTRAINT "quote_unita_id_unita_id_fk" FOREIGN KEY ("unita_id") REFERENCES "public"."unita"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote" ADD CONSTRAINT "quote_soggetto_id_soggetti_id_fk" FOREIGN KEY ("soggetto_id") REFERENCES "public"."soggetti"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rate_condominiali" ADD CONSTRAINT "rate_condominiali_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rate_condominiali" ADD CONSTRAINT "rate_condominiali_condominio_id_condomini_id_fk" FOREIGN KEY ("condominio_id") REFERENCES "public"."condomini"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rate_condominiali" ADD CONSTRAINT "rate_condominiali_unita_id_unita_id_fk" FOREIGN KEY ("unita_id") REFERENCES "public"."unita"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "righe_riparto" ADD CONSTRAINT "righe_riparto_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "righe_riparto" ADD CONSTRAINT "righe_riparto_esercizio_id_esercizi_id_fk" FOREIGN KEY ("esercizio_id") REFERENCES "public"."esercizi"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "righe_riparto" ADD CONSTRAINT "righe_riparto_unita_id_unita_id_fk" FOREIGN KEY ("unita_id") REFERENCES "public"."unita"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scadenze" ADD CONSTRAINT "scadenze_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scadenze" ADD CONSTRAINT "scadenze_immobile_id_immobili_id_fk" FOREIGN KEY ("immobile_id") REFERENCES "public"."immobili"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scadenze_chiuse" ADD CONSTRAINT "scadenze_chiuse_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessioni" ADD CONSTRAINT "sessioni_utente_id_utenti_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utenti"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "soggetti" ADD CONSTRAINT "soggetti_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stati_immobile" ADD CONSTRAINT "stati_immobile_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stati_immobile" ADD CONSTRAINT "stati_immobile_immobile_id_immobili_id_fk" FOREIGN KEY ("immobile_id") REFERENCES "public"."immobili"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unita" ADD CONSTRAINT "unita_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unita" ADD CONSTRAINT "unita_immobile_id_immobili_id_fk" FOREIGN KEY ("immobile_id") REFERENCES "public"."immobili"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unita_condominio" ADD CONSTRAINT "unita_condominio_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unita_condominio" ADD CONSTRAINT "unita_condominio_condominio_id_condomini_id_fk" FOREIGN KEY ("condominio_id") REFERENCES "public"."condomini"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unita_condominio" ADD CONSTRAINT "unita_condominio_unita_id_unita_id_fk" FOREIGN KEY ("unita_id") REFERENCES "public"."unita"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "utenti" ADD CONSTRAINT "utenti_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "valutazioni" ADD CONSTRAINT "valutazioni_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "valutazioni" ADD CONSTRAINT "valutazioni_immobile_id_immobili_id_fk" FOREIGN KEY ("immobile_id") REFERENCES "public"."immobili"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "versioni_canone" ADD CONSTRAINT "versioni_canone_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "versioni_canone" ADD CONSTRAINT "versioni_canone_contratto_id_contratti_id_fk" FOREIGN KEY ("contratto_id") REFERENCES "public"."contratti"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "versioni_catastali" ADD CONSTRAINT "versioni_catastali_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "versioni_catastali" ADD CONSTRAINT "versioni_catastali_unita_id_unita_id_fk" FOREIGN KEY ("unita_id") REFERENCES "public"."unita"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voci_riparto" ADD CONSTRAINT "voci_riparto_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voci_riparto" ADD CONSTRAINT "voci_riparto_riga_id_righe_riparto_id_fk" FOREIGN KEY ("riga_id") REFERENCES "public"."righe_riparto"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "comunicazioni_msg_idx" ON "comunicazioni" USING btree ("workspace_id","message_id");--> statement-breakpoint
CREATE INDEX "movimenti_origine_idx" ON "movimenti" USING btree ("origine_tipo","origine_id","competenza");--> statement-breakpoint
CREATE UNIQUE INDEX "scadenze_chiuse_idx" ON "scadenze_chiuse" USING btree ("workspace_id","chiave");--> statement-breakpoint
CREATE UNIQUE INDEX "utenti_email_idx" ON "utenti" USING btree ("email");