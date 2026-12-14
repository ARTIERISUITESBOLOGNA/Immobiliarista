ALTER TABLE "immobili" ADD COLUMN "data_acquisto" date;--> statement-breakpoint
ALTER TABLE "immobili" ADD COLUMN "posizione_fonte" text;--> statement-breakpoint
UPDATE "immobili" SET "data_acquisto" = (
  SELECT MIN(q."dal") FROM "quote" q JOIN "unita" u ON u."id" = q."unita_id" WHERE u."immobile_id" = "immobili"."id"
) WHERE "data_acquisto" IS NULL;
