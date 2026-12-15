import "server-only";
import { z } from "zod";

/**
 * Lettura dei documenti con un modello open source che gira sul proprio computer tramite Ollama.
 * Nessun costo e nessun invio a servizi esterni.
 *
 * - PDF digitali: si legge il testo e lo si passa al modello (veloce, preciso).
 * - Scansioni (PDF senza testo) e foto: le pagine diventano immagini e il modello le "guarda".
 */

export const OLLAMA_URL = (process.env.OLLAMA_URL ?? "http://127.0.0.1:11434").replace(/\/$/, "");
export const MODELLO_LOCALE = process.env.OLLAMA_MODEL ?? "qwen2.5vl:7b";
const CONTESTO = Number(process.env.OLLAMA_NUM_CTX ?? 24576);
const MAX_PAGINE_IMMAGINE = Number(process.env.OLLAMA_MAX_PAGINE ?? 6);
const MAX_LATO = 1400; // pixel: oltre, le immagini costano molto tempo senza migliorare la lettura
const MAX_TESTO = 60_000; // caratteri di testo passati al modello

export class OllamaNonDisponibile extends Error {}

export async function statoOllama(): Promise<{ attivo: boolean; modello: boolean; modelli: string[] }> {
  try {
    const r = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(1500), cache: "no-store" });
    if (!r.ok) return { attivo: false, modello: false, modelli: [] };
    const j = (await r.json()) as { models?: { name: string }[] };
    const modelli = (j.models ?? []).map((m) => m.name);
    const base = MODELLO_LOCALE.includes(":") ? MODELLO_LOCALE : `${MODELLO_LOCALE}:latest`;
    return { attivo: true, modello: modelli.includes(base), modelli };
  } catch {
    return { attivo: false, modello: false, modelli: [] };
  }
}

type Parte = { testo: string } | { immagine: Buffer };

async function ridimensiona(dati: Buffer): Promise<Buffer> {
  const { createCanvas, loadImage } = await import("@napi-rs/canvas");
  const img = await loadImage(dati);
  const f = Math.min(1, MAX_LATO / Math.max(img.width, img.height));
  if (f === 1 && dati.length < 3_000_000) return dati;
  const c = createCanvas(Math.round(img.width * f), Math.round(img.height * f));
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toBuffer("image/jpeg", 85);
}

/**
 * Parti di un PDF, pagina per pagina: le pagine con testo (PDF digitale) passano come testo,
 * quelle senza testo (scansioni) come immagine. Così funzionano anche i PDF misti.
 */
async function partiDaPdf(dati: Buffer, nome: string): Promise<Parte[]> {
  const { getDocumentProxy, extractText, renderPageAsImage } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(dati));
  const { totalPages, text } = await extractText(pdf, { mergePages: false });
  const parti: Parte[] = [];
  const testi: string[] = [];
  let immagini = 0;
  let saltate = 0;
  for (let n = 1; n <= totalPages; n++) {
    const t = (text[n - 1] ?? "").trim();
    if (t.replace(/\s/g, "").length >= 20) {
      testi.push(`[pagina ${n}]\n${t}`);
      continue;
    }
    if (immagini >= MAX_PAGINE_IMMAGINE) { saltate++; continue; }
    const pagina = await pdf.getPage(n);
    const vp = pagina.getViewport({ scale: 1 });
    const scala = Math.min(2, MAX_LATO / Math.max(vp.width, vp.height));
    const img = await renderPageAsImage(pdf, n, { canvasImport: () => import("@napi-rs/canvas"), scale: scala, format: "jpeg", quality: 0.85 });
    testi.push(`[pagina ${n}: scansione, vedi immagine ${++immagini}]`);
    parti.push({ immagine: Buffer.from(img) });
  }
  const intestazione = `--- ${nome} (${totalPages} pagine${immagini ? `, ${immagini} scansionate` : ""}${saltate ? `, ${saltate} pagine scansionate non lette per limite` : ""}) ---`;
  return [{ testo: `${intestazione}\n${testi.join("\n\n").slice(0, MAX_TESTO)}` }, ...parti];
}

export type SorgenteLocale = { mime: string; dati: Buffer; nome: string } | { testo: string; nome: string };

export async function estraiLocale<S extends z.ZodType>(schema: S, istruzioni: string, sorgenti: SorgenteLocale[], richiesta: string): Promise<z.infer<S>> {
  const stato = await statoOllama();
  if (!stato.attivo) throw new OllamaNonDisponibile("Lettura automatica non attiva: apri l'app Ollama sul computer (vedi Impostazioni).");
  if (!stato.modello) throw new OllamaNonDisponibile(`Modello ${MODELLO_LOCALE} non installato: nel Terminale esegui "ollama pull ${MODELLO_LOCALE}".`);

  const parti: Parte[] = [];
  for (const s of sorgenti) {
    if ("testo" in s) parti.push({ testo: `--- ${s.nome} ---\n${s.testo.slice(0, MAX_TESTO)}` });
    else if (s.mime === "application/pdf") parti.push(...(await partiDaPdf(s.dati, s.nome)));
    else if (/^image\/(jpeg|png|webp|gif)$/.test(s.mime)) parti.push({ immagine: await ridimensiona(s.dati) });
    else if (s.mime.startsWith("text/")) parti.push({ testo: `--- ${s.nome} ---\n${s.dati.toString("utf8").slice(0, MAX_TESTO)}` });
  }
  if (!parti.length) throw new OllamaNonDisponibile("Formato non leggibile automaticamente (servono PDF, immagini o testo).");

  const testi = parti.filter((p): p is { testo: string } => "testo" in p).map((p) => p.testo);
  const immagini = parti.filter((p): p is { immagine: Buffer } => "immagine" in p).map((p) => p.immagine.toString("base64"));
  const formato = z.toJSONSchema(schema, { target: "draft-7" });

  const r = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(15 * 60 * 1000),
    body: JSON.stringify({
      model: MODELLO_LOCALE,
      stream: false,
      format: formato,
      keep_alive: "10m",
      options: { temperature: 0, num_ctx: CONTESTO, num_predict: 8192 },
      messages: [
        { role: "system", content: `${istruzioni}\n\nRispondi solo con JSON conforme allo schema.` },
        { role: "user", content: `${testi.join("\n\n")}\n\n${richiesta}`, ...(immagini.length ? { images: immagini } : {}) },
      ],
    }),
  }).catch((e) => {
    throw new Error(`Ollama non ha risposto: ${e instanceof Error ? e.message : e}`);
  });
  if (!r.ok) throw new Error(`Ollama ha risposto ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const j = (await r.json()) as { message?: { content?: string }; done_reason?: string };
  if (j.done_reason === "length") throw new Error("Documento troppo lungo per il modello locale: dividilo in parti più piccole o inserisci i dati a mano.");
  let grezzo: unknown;
  try {
    grezzo = JSON.parse(j.message?.content ?? "");
  } catch {
    throw new Error("Il modello locale ha dato una risposta non leggibile: riprova con \"Rileggi\".");
  }
  const ok = schema.safeParse(grezzo);
  if (!ok.success) throw new Error(`Risposta del modello locale incompleta (${ok.error.issues[0]?.path.join(".")}): riprova o inserisci i dati a mano.`);
  return ok.data;
}
