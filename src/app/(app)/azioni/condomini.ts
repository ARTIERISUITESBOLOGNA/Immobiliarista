"use server";
import { and, eq, inArray } from "drizzle-orm";
import * as s from "@/db/schema";
import { f, type Contesto } from "@/lib/contesto";
import { esegui, richiesto } from "@/lib/azione";
import { nuovaVersione } from "@/lib/storico";
import { aggiungiMesi } from "@/lib/date";
import { quoteAl } from "@/lib/calcoli";
import { creaOAggiorna, esitoSalva } from "@/lib/salva";

export async function salvaCondominio(fd: FormData) {
  return esegui(fd, async ({ db, ws, oggi }) => {
    const v = { nome: richiesto(f.o(fd, "nome"), "nome"), codiceFiscale: f.o(fd, "codiceFiscale"), indirizzo: f.o(fd, "indirizzo"), note: f.o(fd, "note") };
    const id = f.o(fd, "id");
    if (id) {
      await db.update(s.condomini).set(v).where(and(eq(s.condomini.id, id), eq(s.condomini.workspaceId, ws)));
      return "Salvato.";
    }
    const [c] = await db.insert(s.condomini).values({ workspaceId: ws, ...v }).returning();
    const studio = f.o(fd, "studio");
    if (studio) await db.insert(s.amministratori).values({ workspaceId: ws, condominioId: c.id, studio, email: f.o(fd, "email"), pec: f.o(fd, "pec"), telefono: f.o(fd, "telefono"), iban: f.o(fd, "iban"), dal: f.o(fd, "dal") ?? oggi });
    const unitaId = f.o(fd, "unitaId");
    if (unitaId) await db.insert(s.unitaCondominio).values({ workspaceId: ws, condominioId: c.id, unitaId, millesimi: f.d(fd, "millesimi") });
    return { vai: `/condomini/${c.id}`, msg: "Condominio creato." };
  });
}

export async function collegaUnita(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.insert(s.unitaCondominio).values({ workspaceId: ws, condominioId: f.s(fd, "condominioId"), unitaId: richiesto(f.o(fd, "unitaId"), "unità"), millesimi: f.d(fd, "millesimi") });
    return "Unità collegata.";
  });
}

export async function modificaMillesimi(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.update(s.unitaCondominio).set({ millesimi: f.d(fd, "millesimi") }).where(and(eq(s.unitaCondominio.id, f.s(fd, "id")), eq(s.unitaCondominio.workspaceId, ws)));
  });
}

export async function scollegaUnita(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.delete(s.unitaCondominio).where(and(eq(s.unitaCondominio.id, f.s(fd, "id")), eq(s.unitaCondominio.workspaceId, ws)));
    return "Unità scollegata.";
  });
}

export async function cambiaAmministratore(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const condominioId = f.s(fd, "condominioId");
    const r = await nuovaVersione(db, s.amministratori, eq(s.amministratori.condominioId, condominioId), ws, {
      condominioId, studio: richiesto(f.o(fd, "studio"), "studio"), email: f.o(fd, "email"), pec: f.o(fd, "pec"), telefono: f.o(fd, "telefono"),
      iban: f.o(fd, "iban")?.replace(/\s/g, "").toUpperCase() ?? null,
    }, richiesto(f.o(fd, "dal"), "data"));
    return r === "corretta" ? "Dati dell'amministratore corretti." : "Nuovo amministratore registrato; il precedente resta nello storico.";
  });
}

/** Una rata oppure una serie (es. 4 rate trimestrali dello stesso importo). */
export async function aggiungiRate(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const n = Math.max(1, Math.min(12, f.n(fd, "numero") ?? 1));
    const ogni = f.n(fd, "ogniMesi") ?? 3;
    const prima = richiesto(f.o(fd, "scadenza"), "scadenza");
    const descr = richiesto(f.o(fd, "descrizione"), "descrizione");
    const valori = Array.from({ length: n }, (_, i) => ({
      workspaceId: ws, condominioId: f.s(fd, "condominioId"), unitaId: f.o(fd, "unitaId"),
      tipo: (f.o(fd, "tipo") ?? "ordinaria") as "ordinaria", descrizione: n > 1 ? `${descr} ${i + 1}/${n}` : descr,
      importo: richiesto(f.d(fd, "importo"), "importo"), scadenza: aggiungiMesi(prima, i * ogni), iban: f.o(fd, "iban"),
      quotaInquilino: f.d(fd, "quotaInquilino"),
    }));
    await db.insert(s.rateCondominiali).values(valori);
    return n > 1 ? `${n} rate aggiunte.` : "Rata aggiunta.";
  });
}

export async function eliminaRata(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.delete(s.rateCondominiali).where(and(eq(s.rateCondominiali.id, f.s(fd, "id")), eq(s.rateCondominiali.workspaceId, ws)));
    return "Rata eliminata.";
  });
}

/** Conferma (o corregge) a quale unità corrisponde una riga del riparto. "nessuna" = riga di un altro condòmino. */
export async function confermaAbbinamento(fd: FormData) {
  return esegui(fd, async ({ db, ws, p }) => {
    const rigaId = f.s(fd, "rigaId");
    const scelta = f.s(fd, "unitaId");
    const riga = p.righe.find((r) => r.id === rigaId);
    if (!riga) throw new Error("Riga non trovata");
    const unitaId = scelta === "nessuna" ? null : richiesto(scelta || null, "unità");
    await db.update(s.righeRiparto).set({ unitaId, abbinamentoConfermato: true }).where(and(eq(s.righeRiparto.id, rigaId), eq(s.righeRiparto.workspaceId, ws)));
    if (unitaId && f.b(fd, "ricorda")) {
      // Ricorda il nome come alias del titolare principale dell'unità, così sarà riconosciuto nei prossimi riparti.
      const es = p.esercizi.find((e) => e.id === riga.esercizioId);
      const q = quoteAl(p, unitaId, `${es?.anno ?? 2000}-12-31`).sort((a, b) => b.percentuale - a.percentuale)[0];
      if (q && !p.alias.some((a) => a.alias.toLowerCase() === riga.nome.toLowerCase()) && !p.soggetti.some((x) => x.nome.toLowerCase() === riga.nome.toLowerCase())) {
        await db.insert(s.aliasSoggetti).values({ workspaceId: ws, soggettoId: q.soggettoId, alias: riga.nome });
      }
    }
    const altre = p.righe.filter((r) => r.esercizioId === riga.esercizioId && r.id !== rigaId && !r.abbinamentoConfermato);
    if (!altre.length) await db.update(s.esercizi).set({ stato: "confermato" }).where(eq(s.esercizi.id, riga.esercizioId));
    return unitaId ? "Abbinamento confermato: le spese compaiono nella scheda dell'immobile." : "Segnata come riga di un altro condòmino.";
  });
}

/** Segna come "non mie" tutte le righe senza proposta ancora da verificare di un esercizio. */
export async function confermaTutteNonMie(fd: FormData) {
  return esegui(fd, async ({ db, ws, p }) => {
    const esercizioId = f.s(fd, "esercizioId");
    const ids = p.righe.filter((r) => r.esercizioId === esercizioId && !r.abbinamentoConfermato && !r.unitaId).map((r) => r.id);
    if (ids.length) await db.update(s.righeRiparto).set({ abbinamentoConfermato: true }).where(and(eq(s.righeRiparto.workspaceId, ws), inArray(s.righeRiparto.id, ids)));
    const restanti = p.righe.filter((r) => r.esercizioId === esercizioId && !r.abbinamentoConfermato && r.unitaId);
    if (!restanti.length) await db.update(s.esercizi).set({ stato: "confermato" }).where(eq(s.esercizi.id, esercizioId));
    return `${ids.length} righe segnate come di altri condòmini.`;
  });
}

export async function eliminaEsercizio(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    await db.delete(s.esercizi).where(and(eq(s.esercizi.id, f.s(fd, "id")), eq(s.esercizi.workspaceId, ws)));
    return "Riparto eliminato.";
  });
}

/** Inserimento manuale delle spese per voce di una tua unità (una riga "voce; importo" per voce). */
export async function ripartoManuale(fd: FormData) {
  return esegui(fd, async ({ db, ws, p }) => {
    const condominioId = f.s(fd, "condominioId");
    const unitaId = richiesto(f.o(fd, "unitaId"), "unità");
    const anno = richiesto(f.n(fd, "anno"), "anno");
    const tipo = (f.o(fd, "tipo") ?? "consuntivo") as "preventivo" | "consuntivo";
    const voci = f.s(fd, "voci").split("\n").map((r) => r.trim()).filter(Boolean).map((r, i) => {
      const [voce, imp, tabella] = r.split(/[;\t]/).map((x) => x.trim());
      const importo = Number((imp ?? "").replace(/\./g, "").replace(",", "."));
      if (!voce || !Number.isFinite(importo)) throw new Error(`Riga ${i + 1} non valida: usa "voce; importo"`);
      return { voce, importo, tabella: tabella || null };
    });
    if (!voci.length) throw new Error("Inserisci almeno una voce.");
    const u = p.unita.find((x) => x.id === unitaId);
    const nome = quoteAl(p, unitaId, `${anno}-12-31`).map((q) => p.soggetti.find((x) => x.id === q.soggettoId)?.nome).join(" - ") || "Proprietario";
    await db.transaction(async (tx) => {
      const [es] = await tx.insert(s.esercizi).values({ workspaceId: ws, condominioId, anno, tipo, stato: "confermato" }).returning();
      const [riga] = await tx.insert(s.righeRiparto).values({
        workspaceId: ws, esercizioId: es.id, nome, scala: u?.scala, interno: u?.interno, totale: voci.reduce((a, v) => a + v.importo, 0), unitaId, abbinamentoConfermato: true,
        millesimi: p.unitaCondominio.find((x) => x.condominioId === condominioId && x.unitaId === unitaId)?.millesimi ?? null,
      }).returning();
      await tx.insert(s.vociRiparto).values(voci.map((v) => ({ workspaceId: ws, rigaId: riga.id, ...v })));
    });
    return `Riparto ${tipo} ${anno} inserito.`;
  });
}

export async function modificaRata(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const id = f.s(fd, "id");
    const v = {
      unitaId: f.o(fd, "unitaId"),
      tipo: (f.o(fd, "tipo") ?? "ordinaria") as "ordinaria",
      descrizione: richiesto(f.o(fd, "descrizione"), "descrizione"),
      importo: richiesto(f.d(fd, "importo"), "importo"),
      scadenza: richiesto(f.o(fd, "scadenza"), "scadenza"),
      quotaInquilino: f.d(fd, "quotaInquilino"),
      iban: f.o(fd, "iban")?.replace(/\s/g, "").toUpperCase() ?? null,
    };
    await creaOAggiorna(db, s.rateCondominiali, ws, id, v);
    // Se la rata è già pagata, il movimento di cassa segue importo e descrizione.
    await db.update(s.movimenti).set({ importo: v.importo, descrizione: v.descrizione })
      .where(and(eq(s.movimenti.workspaceId, ws), eq(s.movimenti.origineTipo, "rata"), eq(s.movimenti.origineId, id)));
    return "Rata modificata.";
  });
}

/** Nei riparti inseriti a mano il totale della riga segue la somma delle voci. */
async function ricalcolaTotaleManuale(db: Contesto["db"], p: Contesto["p"], ws: string, rigaId: string) {
  const riga = p.righe.find((r) => r.id === rigaId);
  const es = p.esercizi.find((e) => e.id === riga?.esercizioId);
  if (!riga || !es || es.documentoId) return;
  const voci = await db.select({ importo: s.vociRiparto.importo }).from(s.vociRiparto).where(and(eq(s.vociRiparto.rigaId, rigaId), eq(s.vociRiparto.workspaceId, ws)));
  await db.update(s.righeRiparto).set({ totale: voci.reduce((a, v) => a + v.importo, 0) }).where(and(eq(s.righeRiparto.id, rigaId), eq(s.righeRiparto.workspaceId, ws)));
}

/** Aggiunge o corregge una voce di spesa di una riga del riparto. */
export async function salvaVoce(fd: FormData) {
  return esegui(fd, async ({ db, ws, p }) => {
    const id = f.o(fd, "id");
    const valori = { voce: richiesto(f.o(fd, "voce"), "voce"), tabella: f.o(fd, "tabella"), importo: richiesto(f.d(fd, "importo"), "importo") };
    const rigaId = id ? p.voci.find((v) => v.id === id)?.rigaId : f.s(fd, "rigaId");
    if (!rigaId) throw new Error("Voce non trovata: ricarica la pagina.");
    const r = await creaOAggiorna(db, s.vociRiparto, ws, id, id ? valori : { ...valori, rigaId });
    await ricalcolaTotaleManuale(db, p, ws, rigaId);
    return esitoSalva(r, "Voce aggiunta.");
  });
}

export async function eliminaVoce(fd: FormData) {
  return esegui(fd, async ({ db, ws, p }) => {
    const id = f.s(fd, "id");
    const rigaId = p.voci.find((v) => v.id === id)?.rigaId;
    await db.delete(s.vociRiparto).where(and(eq(s.vociRiparto.id, id), eq(s.vociRiparto.workspaceId, ws)));
    if (rigaId) await ricalcolaTotaleManuale(db, p, ws, rigaId);
    return "Voce eliminata.";
  });
}
