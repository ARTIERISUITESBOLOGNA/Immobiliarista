"use server";
import { inserisciPeriodo } from "@/lib/periodi";
import { chiudiScadenzePassate, messaggioPassate } from "@/lib/scadenze-passate";
import { and, eq, isNull } from "drizzle-orm";
import * as s from "@/db/schema";
import { f } from "@/lib/contesto";
import { esegui, richiesto } from "@/lib/azione";
import { nuovaVersione } from "@/lib/storico";
import { immobileDiUnita } from "@/lib/calcoli";
import { aggiungiGiorni } from "@/lib/date";
import { creaOAggiorna, esitoSalva } from "@/lib/salva";
import { fineContratto } from "@/lib/rinnovi";

type Ruolo = "conduttore" | "co_conduttore" | "garante" | "occupante";

function interoOVuoto(v: number | null, nome: string): number | null {
  if (v == null) return null;
  if (!Number.isInteger(v) || v < 0 || v > 240) throw new Error(`Indica ${nome} in mesi interi (da 0 a 240) o lascia vuoto.`);
  return v;
}

function campiContratto(fd: FormData) {
  const profilo = (f.o(fd, "profilo") ?? "lungo") as (typeof s.PROFILI_CONTRATTO)[number];
  return {
    profilo,
    tipo: richiesto(f.o(fd, "tipo"), "tipo di contratto"),
    dataInizio: richiesto(f.o(fd, "dataInizio"), "data di inizio"),
    dataFine: f.o(fd, "dataFine") ?? (profilo === "breve" ? "2099-12-31" : richiesto<string>(null, "data di fine")),
    regime: (f.o(fd, "regime") ?? "cedolare") as "cedolare" | "ordinario" | "iva",
    aliquotaCedolare: f.d(fd, "aliquotaCedolare"),
    estremiRegistrazione: f.o(fd, "estremiRegistrazione"),
    dataRegistrazione: f.o(fd, "dataRegistrazione"),
    istat: f.b(fd, "istat"),
    istatPercentuale: f.d(fd, "istatPercentuale"),
    giornoPagamento: f.n(fd, "giornoPagamento") ?? 5,
    cin: f.o(fd, "cin"),
    rinnovoMesi: interoOVuoto(f.n(fd, "rinnovoMesi"), "durata del rinnovo"),
    preavvisoMesi: interoOVuoto(f.n(fd, "preavvisoMesi"), "mesi di preavviso"),
    note: f.o(fd, "note"),
  };
}

export async function creaContratto(fd: FormData) {
  return esegui(fd, async ({ db, ws, p, oggi }) => {
    const unitaId = richiesto(f.o(fd, "unitaId"), "immobile");
    const c = campiContratto(fd);
    const canone = f.d(fd, "canone");
    if (c.profilo !== "breve" && !canone) throw new Error("Indica il canone mensile.");
    const esistenti = fd.getAll("inquilini").map(String).filter(Boolean);
    const nuovi = f.s(fd, "nuoviConduttori").split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
    const id = await db.transaction(async (tx) => {
      const [k] = await tx.insert(s.contratti).values({ workspaceId: ws, unitaId, ...c, documentoId: f.o(fd, "documentoId") }).returning();
      if (canone) await tx.insert(s.versioniCanone).values({ workspaceId: ws, contrattoId: k.id, importoMensile: canone, causale: "iniziale", dal: c.dataInizio });
      const ids = [...esistenti];
      for (const nome of nuovi) {
        const [i] = await tx.insert(s.inquilini).values({ workspaceId: ws, nome }).returning();
        ids.push(i.id);
      }
      for (const [n, inquilinoId] of ids.entries()) {
        await tx.insert(s.contrattiInquilini).values({ workspaceId: ws, contrattoId: k.id, inquilinoId, ruolo: n === 0 ? "conduttore" : "co_conduttore", dal: c.dataInizio });
      }
      const deposito = f.d(fd, "deposito");
      if (deposito && ids[0]) await tx.insert(s.garanzie).values({ workspaceId: ws, contrattoId: k.id, inquilinoId: ids[0], tipo: "deposito", importo: deposito, versataIl: c.dataInizio });
      const docId = f.o(fd, "documentoId");
      if (docId) await tx.update(s.documenti).set({ contrattoId: k.id }).where(and(eq(s.documenti.id, docId), eq(s.documenti.workspaceId, ws)));
      return k.id;
    });
    if (f.b(fd, "aggiornaStato")) {
      const imm = immobileDiUnita(p, unitaId);
      if (imm) await inserisciPeriodo(db, ws, imm.id, c.profilo === "breve" ? "breve" : "locato", c.dataInizio, fineContratto({ ...c, stato: "attivo", cessatoIl: null }) < oggi ? c.dataFine : null);
    }
    const chiuse = f.b(fd, "passateGestite") ? await chiudiScadenzePassate(db, ws, oggi, (x) => x.link === `/contratti/${id}`) : 0;
    return { vai: `/contratti/${id}`, msg: "Contratto creato." + messaggioPassate(chiuse) };
  });
}

export async function modificaContratto(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.update(s.contratti).set(campiContratto(fd)).where(and(eq(s.contratti.id, f.s(fd, "id")), eq(s.contratti.workspaceId, ws)));
  });
}

export async function nuovoCanone(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const contrattoId = f.s(fd, "contrattoId");
    const r = await nuovaVersione(db, s.versioniCanone, eq(s.versioniCanone.contrattoId, contrattoId), ws, {
      contrattoId, importoMensile: richiesto(f.d(fd, "importo"), "importo"), causale: (f.o(fd, "causale") ?? "altro") as "altro",
    }, richiesto(f.o(fd, "dal"), "data"));
    return r === "corretta" ? "Canone corretto." : "Nuovo canone registrato; il precedente resta nello storico.";
  });
}

export async function cessaContratto(fd: FormData) {
  return esegui(fd, async ({ db, ws, p }) => {
    const id = f.s(fd, "id");
    const data = richiesto(f.o(fd, "data"), "data");
    const c = p.contratti.find((x) => x.id === id);
    if (!c) throw new Error("Contratto non trovato");
    await db.update(s.contratti).set({ stato: "cessato", cessatoIl: data }).where(and(eq(s.contratti.id, id), eq(s.contratti.workspaceId, ws)));
    await db.update(s.contrattiInquilini).set({ al: data }).where(and(eq(s.contrattiInquilini.contrattoId, id), isNull(s.contrattiInquilini.al)));
    await db.update(s.versioniCanone).set({ al: data }).where(and(eq(s.versioniCanone.contrattoId, id), isNull(s.versioniCanone.al)));
    if (f.b(fd, "sfitto")) {
      const imm = immobileDiUnita(p, c.unitaId);
      if (imm) await inserisciPeriodo(db, ws, imm.id, "sfitto", aggiungiGiorni(data, 1), null);
    }
    return "Contratto cessato. Ricorda la restituzione del deposito e la comunicazione all'Agenzia delle Entrate.";
  });
}

export async function riattivaContratto(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const id = f.s(fd, "id");
    const [c] = await db.update(s.contratti).set({ stato: "attivo", cessatoIl: null }).where(and(eq(s.contratti.id, id), eq(s.contratti.workspaceId, ws))).returning();
    if (c) {
      await db.update(s.contrattiInquilini).set({ al: null }).where(and(eq(s.contrattiInquilini.contrattoId, id), eq(s.contrattiInquilini.al, c.cessatoIl ?? "")));
    }
    return "Contratto riattivato. Controlla canone e inquilini.";
  });
}

export async function aggiungiPersonaContratto(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const id = f.o(fd, "id");
    if (id) {
      await creaOAggiorna(db, s.contrattiInquilini, ws, id, {
        ruolo: (f.o(fd, "ruolo") ?? "co_conduttore") as Ruolo, dal: richiesto(f.o(fd, "dal"), "data"), al: f.o(fd, "al"),
      });
      return "Modifiche salvate.";
    }
    let inquilinoId = f.o(fd, "inquilinoId");
    const nome = f.o(fd, "nuovoNome");
    if (!inquilinoId && nome) inquilinoId = (await db.insert(s.inquilini).values({ workspaceId: ws, nome }).returning())[0].id;
    await db.insert(s.contrattiInquilini).values({
      workspaceId: ws, contrattoId: f.s(fd, "contrattoId"), inquilinoId: richiesto(inquilinoId, "persona"),
      ruolo: (f.o(fd, "ruolo") ?? "co_conduttore") as Ruolo, dal: richiesto(f.o(fd, "dal"), "data"),
    });
  });
}

export async function chiudiPersonaContratto(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.update(s.contrattiInquilini).set({ al: richiesto(f.o(fd, "al"), "data") }).where(and(eq(s.contrattiInquilini.id, f.s(fd, "id")), eq(s.contrattiInquilini.workspaceId, ws)));
    return "Uscita registrata; la persona resta nello storico del contratto.";
  });
}

export async function aggiungiGaranzia(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const id = f.o(fd, "id");
    const v = {
      inquilinoId: f.o(fd, "inquilinoId"),
      tipo: f.s(fd, "tipo") as "deposito", importo: f.d(fd, "importo"), descrizione: f.o(fd, "descrizione"),
      versataIl: f.o(fd, "versataIl"), scadenza: f.o(fd, "scadenza"),
    };
    const r = await creaOAggiorna(db, s.garanzie, ws, id, id ? { ...v, restituitaIl: f.o(fd, "restituitaIl") } : { ...v, contrattoId: f.o(fd, "contrattoId") });
    return esitoSalva(r, "Garanzia aggiunta.");
  });
}

export async function restituisciGaranzia(fd: FormData) {
  return esegui(fd, async ({ db, ws, oggi }) => {
    await db.update(s.garanzie).set({ restituitaIl: f.o(fd, "data") ?? oggi }).where(and(eq(s.garanzie.id, f.s(fd, "id")), eq(s.garanzie.workspaceId, ws)));
    return "Garanzia segnata come restituita o chiusa.";
  });
}

export async function aggiungiPrenotazione(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const id = f.o(fd, "id");
    const v = {
      canale: richiesto(f.o(fd, "canale"), "canale"), ospite: f.o(fd, "ospite"),
      arrivo: richiesto(f.o(fd, "arrivo"), "arrivo"), partenza: richiesto(f.o(fd, "partenza"), "partenza"),
      lordo: richiesto(f.d(fd, "lordo"), "importo lordo"), commissione: f.d(fd, "commissione"), tassaSoggiorno: f.d(fd, "tassaSoggiorno"),
    };
    const r = await creaOAggiorna(db, s.prenotazioni, ws, id, id ? v : { ...v, unitaId: f.s(fd, "unitaId") });
    return esitoSalva(r, "Prenotazione aggiunta.");
  });
}

export async function eliminaPrenotazione(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.delete(s.prenotazioni).where(and(eq(s.prenotazioni.id, f.s(fd, "id")), eq(s.prenotazioni.workspaceId, ws)));
    return "Prenotazione eliminata.";
  });
}

// ---------------------------------------------------------------- Inquilini

export async function salvaInquilino(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const v = {
      tipo: (f.o(fd, "tipo") ?? "persona") as "persona" | "societa",
      nome: richiesto(f.o(fd, "nome"), "nome"),
      codiceFiscale: f.o(fd, "codiceFiscale")?.toUpperCase() ?? null,
      partitaIva: f.o(fd, "partitaIva"),
      nascita: f.o(fd, "nascita"),
      residenza: f.o(fd, "residenza"),
      email: f.o(fd, "email"),
      telefono: f.o(fd, "telefono"),
      iban: f.o(fd, "iban")?.replace(/\s/g, "").toUpperCase() ?? null,
      legaleRappresentante: f.o(fd, "legaleRappresentante"),
      pec: f.o(fd, "pec"),
    };
    const id = f.o(fd, "id");
    if (id) {
      await db.update(s.inquilini).set(v).where(and(eq(s.inquilini.id, id), eq(s.inquilini.workspaceId, ws)));
      return "Salvato.";
    }
    const [i] = await db.insert(s.inquilini).values({ workspaceId: ws, ...v }).returning();
    return { vai: `/inquilini/${i.id}`, msg: "Inquilino creato." };
  });
}

export async function archiviaInquilino(fd: FormData) {
  return esegui(fd, async ({ db, ws, oggi }) => {
    const riattiva = f.b(fd, "riattiva");
    await db.update(s.inquilini).set({ archiviatoIl: riattiva ? null : oggi }).where(and(eq(s.inquilini.id, f.s(fd, "id")), eq(s.inquilini.workspaceId, ws)));
    return riattiva ? "Riattivato." : "Archiviato: resta nello storico dei contratti.";
  });
}

export async function aggiungiNota(fd: FormData) {
  return esegui(fd, async ({ db, ws, utente }) => {
    const id = f.o(fd, "id");
    const v = { data: richiesto(f.o(fd, "data"), "data"), canale: f.o(fd, "canale") ?? "Nota", testo: richiesto(f.o(fd, "testo"), "testo"), richiestaIntervento: f.b(fd, "richiestaIntervento") };
    const r = await creaOAggiorna(db, s.noteInquilini, ws, id, id ? v : { ...v, inquilinoId: f.s(fd, "inquilinoId"), autore: utente.nome });
    return esitoSalva(r, "Nota aggiunta.");
  });
}

export async function eliminaNota(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.delete(s.noteInquilini).where(and(eq(s.noteInquilini.id, f.s(fd, "id")), eq(s.noteInquilini.workspaceId, ws)));
    return "Nota eliminata.";
  });
}

// ---------------------------------------------------------------- Contratti importati da assegnare

/** Assegna a un'unità un contratto importato senza immobile: da quel momento entra in calcoli e scadenze. */
export async function assegnaContratto(fd: FormData) {
  return esegui(fd, async ({ db, ws, p, oggi }) => {
    const id = f.s(fd, "id");
    const unitaId = richiesto(f.o(fd, "unitaId"), "immobile");
    const c = p.daAssegnare.contratti.find((x) => x.id === id);
    if (!c) throw new Error("Contratto non trovato o già assegnato: ricarica la pagina.");
    if (!p.unita.some((u) => u.id === unitaId)) throw new Error("Unità non trovata.");
    await db.update(s.contratti).set({ unitaId }).where(and(eq(s.contratti.id, id), eq(s.contratti.workspaceId, ws)));
    if (f.b(fd, "aggiornaStato")) {
      const imm = immobileDiUnita(p, unitaId);
      const fine = fineContratto(c);
      if (imm) await inserisciPeriodo(db, ws, imm.id, c.profilo === "breve" ? "breve" : "locato", c.dataInizio, fine !== "2099-12-31" && fine < oggi ? fine : null);
    }
    const chiuse = f.b(fd, "passateGestite") ? await chiudiScadenzePassate(db, ws, oggi, (x) => x.link === `/contratti/${id}`) : 0;
    return `Contratto assegnato a ${immobileDiUnita(p, unitaId)?.nome ?? "l'immobile"}.` + messaggioPassate(chiuse);
  });
}

/** Elimina un contratto ancora da assegnare (es. importato per errore). */
export async function eliminaContrattoDaAssegnare(fd: FormData) {
  return esegui(fd, async ({ db, ws, p }) => {
    const id = f.s(fd, "id");
    if (!p.daAssegnare.contratti.some((x) => x.id === id)) throw new Error("Si possono eliminare qui solo i contratti da assegnare.");
    await db.delete(s.garanzie).where(and(eq(s.garanzie.contrattoId, id), eq(s.garanzie.workspaceId, ws)));
    await db.delete(s.contratti).where(and(eq(s.contratti.id, id), eq(s.contratti.workspaceId, ws)));
    return "Contratto eliminato.";
  });
}
