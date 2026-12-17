CREATE TABLE "ordinamenti" (
	"workspace_id" text NOT NULL,
	"lista" text NOT NULL,
	"modo" text DEFAULT 'predefinito' NOT NULL,
	"ordine" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "ordinamenti_workspace_id_lista_pk" PRIMARY KEY("workspace_id","lista")
);
--> statement-breakpoint
ALTER TABLE "alias_soggetti" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "caselle_posta" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "condomini" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "contratti" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "contratti_inquilini" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "costi_acquisto" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "documenti" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "garanzie" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "immobili" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "inquilini" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "manutenzioni" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "mutui" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "note_inquilini" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "parametri_fiscali" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "rate_condominiali" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "soggetti" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "unita" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "unita_condominio" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "valutazioni" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "voci_riparto" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
ALTER TABLE "ordinamenti" ADD CONSTRAINT "ordinamenti_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;