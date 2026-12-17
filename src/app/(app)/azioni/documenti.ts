"use server";
import { and, eq, inArray } from "drizzle-orm";
import * as s from "@/db/schema";
import { f } from "@/lib/contesto";
import { esegui, richiesto } from "@/lib/azione";
import { salvaFile, eliminaFile, mimeDa } from "@/lib/archivio";
import { SchemaEstrazione } from "@/lib/estrazione";
import { applicaRiparto } from "@/lib/servizi-documenti";
import { accodaEstrazione } from "@/lib/coda-estrazione";
import { verificaEstrazione } from "@/lib/estrazione";
import { nuovaVersione } from "@/lib/storico";

export async function caricaDocumento(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const files = fd.getAll("file").filter((x): x is File => x instanceof File && x.size > 0);
    if (!files.length) throw new Error("Scegli almeno un file.");
    const leggi = f.b(fd, "estrai");
    const ids: string[] = [];
    for (const file of files) {
      const dati = Buffer.from(await file.arrayBuffer());
      const percorso = await salvaFile(ws, file.name, dati);
      const [d] = await db.insert(s.documenti).values({
        workspaceId: ws, nomeFile: file.name, mime: mimeDa(file.name, file.type), percorso, dimensione: dati.length,
        tipo: f.o(fd, "tipo"), immobileId: f.o(fd, "immobileId"), contrattoId: f.o(fd, "contrattoId"), inquilinoId: f.o(fd, "inquilinoId"),
        condominioId: f.o(fd, "condominioId"), scadenza: f.o(fd, "scadenza"),
      }).returning();
      ids.push(d.id);
    }
    if (!leggi) return `${files.length === 1 ? "Documento caricato" : `${files.length} documenti caricati`}.`;
    const problema = await verificaEstrazione();
    if (problema) {
      await db.update(s.documenti).set({ statoEstrazione: "nessuna", erroreEstrazione: problema }).where(and(eq(s.documenti.workspaceId, ws), inArray(s.documenti.id, ids)));
      return { vai: ids.length === 1 ? `/documenti/${ids[0]}` : undefined, msg: `${ids.length === 1 ? "Documento caricato, ma non letto" : `${ids.length} documenti caricati, ma non letti`}: ${problema}`, avviso: true };
    }
    await accodaEstrazione(db, ws, ids);
    const msg = `${ids.length === 1 ? "Documento caricato" : `${ids.length} documenti caricati`}: lettura automatica in corso (da pochi secondi a qualche minuto). Il risultato arriva in "Da confermare".`;
    return ids.length === 1 ? { vai: `/documenti/${ids[0]}`, msg } : msg;
  });
}

export async function rileggiDocumento(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const problema = await verificaEstrazione();
    if (problema) throw new Error(problema);
    await accodaEstrazione(db, ws, [f.s(fd, "id")]);
    return "Lettura avviata: la pagina si aggiorna da sola quando è pronta.";
  });
}

export async function modificaDocumento(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const nomeFile = f.o(fd, "nomeFile");
    await db.update(s.documenti).set({
      ...(nomeFile ? { nomeFile } : {}),
      tipo: f.o(fd, "tipo"), immobileId: f.o(fd, "immobileId"), contrattoId: f.o(fd, "contrattoId"), inquilinoId: f.o(fd, "inquilinoId"),
      condominioId: f.o(fd, "condominioId"), scadenza: f.o(fd, "scadenza"),
    }).where(and(eq(s.documenti.id, f.s(fd, "id")), eq(s.documenti.workspaceId, ws)));
  });
}

export async function eliminaDocumento(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const [d] = await db.delete(s.documenti).where(and(eq(s.documenti.id, f.s(fd, "id")), eq(s.documenti.workspaceId, ws))).returning();
    if (d) await eliminaFile(d.percorso);
    return "Documento eliminato.";
  });
}

export async function scartaEstrazione(fd: FormData) {
  return esegui(fd, async ({ db, ws }) => {
    const [d] = await db.update(s.documenti).set({ statoEstrazione: "scartata" }).where(and(eq(s.documenti.id, f.s(fd, "id")), eq(s.documenti.workspaceId, ws))).returning();
    if (d?.comunicazioneId) await db.update(s.comunicazioni).set({ stato: "scartata" }).where(eq(s.comunicazioni.id, d.comunicazioneId));
    return { vai: "/comunicazioni", msg: "Scartato: nessun dato è stato modificato." };
  });
}

/** Applica i dati estratti, dopo la revisione dell'utente. */
export async function confermaEstrazione(fd: FormData) {
  return esegui(fd, async ({ db, ws, p }) => {
    const id = f.s(fd, "id");
    const d = p.documenti.find((x) => x.id === id);
    if (!d?.estrazione) throw new Error("Nessun dato da confermare.");
    const est = SchemaEstrazione.parse(d.estrazione);
    const tipo = f.s(fd, "tipoDocumento") || est.tipoDocumento;
    let msg = "Confermato.";
    let vai: string | undefined;

    if (tipo === "comunicazione_condominio") {
      const condominioId = richiesto(f.o(fd, "condominioId"), "condominio");
      const unitaId = f.o(fd, "unitaId");
      let rate = 0, altre = 0;
      for (let i = 0; i < est.scadenze.length; i++) {
        if (!f.b(fd, `usa_${i}`)) continue;
        const descrizione = f.s(fd, `descrizione_${i}`) || est.scadenze[i].descrizione;
        const data = richiesto(f.o(fd, `data_${i}`), `data riga ${i + 1}`);
        const importo = f.d(fd, `importo_${i}`);
        const tipoRata = f.o(fd, `tipoRata_${i}`) as "ordinaria" | "straordinaria" | "conguaglio" | null;
        if (tipoRata && importo != null) {
          await db.insert(s.rateCondominiali).values({ workspaceId: ws, condominioId, unitaId, tipo: tipoRata, descrizione, importo, scadenza: data, iban: est.iban, documentoId: d.id, comunicazioneId: d.comunicazioneId });
          rate++;
        } else {
          await db.insert(s.scadenze).values({ workspaceId: ws, data, titolo: descrizione, categoria: "Condominio", importo, immobileId: d.immobileId, comunicazioneId: d.comunicazioneId });
          altre++;
        }
      }
      await db.update(s.documenti).set({ condominioId }).where(eq(s.documenti.id, id));
      if (d.comunicazioneId) await db.update(s.comunicazioni).set({ stato: "confermata", condominioId }).where(eq(s.comunicazioni.id, d.comunicazioneId));
      msg = `Registrate ${rate} rate e ${altre} scadenze.`;
    } else if (tipo === "riparto_condominiale") {
      const condominioId = richiesto(f.o(fd, "condominioId"), "condominio");
      const anno = richiesto(f.n(fd, "anno"), "anno");
      const tipoEs = (f.o(fd, "tipoEsercizio") ?? "consuntivo") as "preventivo" | "consuntivo";
      const righe = est.riparto?.righe ?? [];
      if (!righe.length) throw new Error("Il riparto non contiene righe.");
      const proposte = await applicaRiparto(db, ws, p, condominioId, anno, tipoEs, righe, d.id);
      await db.update(s.documenti).set({ condominioId }).where(eq(s.documenti.id, id));
      msg = `Riparto ${tipoEs} ${anno} importato: ${righe.length} righe, ${proposte.confermate} abbinate automaticamente a nomi già confermati, ${proposte.proposte} da confermare.`;
      vai = `/condomini/${condominioId}?ok=${encodeURIComponent(msg)}#riparti`;
    } else if (tipo === "visura_catastale") {
      const unitaId = richiesto(f.o(fd, "unitaId"), "unità");
      const c = est.catasto;
      if (!c?.categoria || c.rendita == null) throw new Error("La visura non riporta categoria e rendita.");
      await nuovaVersione(db, s.versioniCatastali, eq(s.versioniCatastali.unitaId, unitaId), ws, {
        unitaId, comuneCatastale: c.comune, sezione: c.sezione, foglio: c.foglio, particella: c.particella, subalterno: c.subalterno,
        categoria: c.categoria.toUpperCase().replace(/\s/g, ""), classe: c.classe, consistenza: c.consistenza, rendita: c.rendita,
        superficieCatastale: c.superficie, causale: "Da visura catastale",
      }, richiesto(f.o(fd, "dal"), "data di validità"));
      msg = "Dati catastali aggiornati dalla visura.";
    } else if (tipo === "contratto_locazione") {
      const c = est.contratto;
      const q = new URLSearchParams({ documento: d.id });
      if (c?.dataInizio) q.set("dataInizio", c.dataInizio);
      if (c?.dataFine) q.set("dataFine", c.dataFine);
      if (c?.canoneMensile != null) q.set("canone", String(c.canoneMensile));
      if (c?.tipo) q.set("tipo", c.tipo);
      if (c?.regime) q.set("regime", c.regime);
      if (c?.estremiRegistrazione) q.set("registrazione", c.estremiRegistrazione);
      if (c?.conduttori?.length) q.set("conduttori", c.conduttori.join(", "));
      if (d.immobileId) {
        const u = p.unita.find((x) => x.immobileId === d.immobileId);
        if (u) q.set("unita", u.id);
      }
      vai = `/contratti/nuovo?${q}`;
      msg = "Completa il contratto con i dati letti.";
    } else {
      const scad = f.o(fd, "scadenza");
      if (scad) await db.update(s.documenti).set({ scadenza: scad }).where(eq(s.documenti.id, id));
    }
    await db.update(s.documenti).set({ statoEstrazione: "confermata", tipo: d.tipo ?? tipo }).where(eq(s.documenti.id, id));
    return vai ? { vai, msg } : msg;
  });
}


export async function cambiaTipoEstrazione(fd: FormData) {
  return esegui(fd, async ({ db, ws, p }) => {
    const id = f.s(fd, "id");
    const d = p.documenti.find((x) => x.id === id);
    if (!d?.estrazione) throw new Error("Nessun dato letto.");
    const est = SchemaEstrazione.parse(d.estrazione);
    const tipo = SchemaEstrazione.shape.tipoDocumento.parse(f.s(fd, "tipoDocumento"));
    await db.update(s.documenti).set({ estrazione: { ...est, tipoDocumento: tipo } }).where(and(eq(s.documenti.id, id), eq(s.documenti.workspaceId, ws)));
    return "Tipo cambiato. Se mancano dati, fai rileggere il documento.";
  });
}
