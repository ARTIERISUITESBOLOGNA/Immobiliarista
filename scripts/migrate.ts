/** Applica le migrazioni (e carica i dati di esempio se il database è vuoto e SEED_DEMO != "false"). */
import { getDb } from "../src/db";

getDb()
  .then(() => {
    console.log("Database pronto.");
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
