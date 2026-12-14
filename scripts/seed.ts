/** Carica i dati di esempio se il database è vuoto. */
process.env.SEED_DEMO = "true";
import("../src/db")
  .then(({ getDb }) => getDb())
  .then(() => {
    console.log("Dati di esempio pronti. Accesso: demo@immobiliarista.local / demo1234");
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
