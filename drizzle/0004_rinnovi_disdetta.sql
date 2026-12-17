ALTER TABLE "contratti" ADD COLUMN "rinnovo_mesi" integer;--> statement-breakpoint
ALTER TABLE "contratti" ADD COLUMN "preavviso_mesi" integer;--> statement-breakpoint
ALTER TABLE "inquilini" ADD COLUMN "pec" text;--> statement-breakpoint
ALTER TABLE "soggetti" ADD COLUMN "indirizzo" text;--> statement-breakpoint
ALTER TABLE "soggetti" ADD COLUMN "pec" text;--> statement-breakpoint
ALTER TABLE "soggetti" ADD COLUMN "legale_rappresentante" text;