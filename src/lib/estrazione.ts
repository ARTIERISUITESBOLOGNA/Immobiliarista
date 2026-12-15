import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

import { estraiLocale, MODELLO_LOCALE, OllamaNonDisponibile, statoOllama } from "./estrazione-locale";

/**
 * Lettura automatica dei documenti. Il risultato non modifica mai i dati da solo:
 * finisce in "Da confermare" e l'utente lo conferma.
 *
 * Motore (variabile ESTRAZIONE):
 * - "locale" (predefinito): modello open source sul proprio computer con Ollama, gratuito.
 * - "claude": Claude via API (a pagamento); credenziali con `ant auth login` o ANTHROPIC_API_KEY.
 * - "nessuna": lettura automatica disattivata.
 */
export type Motore = "locale" | "claude" | "nessuna";
export function motoreEstrazione(): Motore {
  const m = process.env.ESTRAZIONE;
  return m === "claude" || m === "nessuna" ? m : "locale";
}

const MODELLO = process.env.CLAUDE_MODEL ?? "claude-opus-5-5";

const Scadenza = z.object({
  descrizione: z.string(),
  data: z.string().describe("YYYY-MM-DD"),
  importo: z.number().nullable(),
  tipoRata: z.enum(["ordinaria", "straordinaria", "conguaglio"]).nullable().describe("Solo per rate condominiali"),
});

const VoceRiparto = z.object({
  voce: z.string().describe("Voce di spesa, es. 'Pulizia scale'"),
  tabella: z.string().nullable().describe("Tabella millesimale, es. 'A · Proprietà'"),
  millesimi: z.number().nullable(),
  importo: z.number(),
  pagina: z.number().int().nullable(),
});

const RigaRiparto = z.object({
  nome: z.string().describe("Nominativo del condomino come scritto nel riparto"),
  scala: z.string().nullable(),
  interno: z.string().nullable(),
  millesimi: z.number().nullable().describe("Millesimi di proprietà"),
  totale: z.number().nullable(),
  voci: z.array(VoceRiparto),
});

export const SchemaEstrazione = z.object({
  tipoDocumento: z.enum(["comunicazione_condominio", "riparto_condominiale", "contratto_locazione", "visura_catastale", "documento_identita", "altro"]),
  riepilogo: z.string().describe("Una o due frasi in italiano"),
  condominio: z.string().nullable(),
  mittente: z.string().nullable(),
  scadenze: z.array(Scadenza).describe("Rate, assemblee, termini con data"),
  importoTotale: z.number().nullable(),
  iban: z.string().nullable(),
  scadenzaDocumento: z.string().nullable().describe("Per documenti d'identità o garanzie: data di scadenza YYYY-MM-DD"),
  riparto: z
    .object({
      anno: z.number().int().nullable(),
      tipo: z.enum(["preventivo", "consuntivo"]).nullable(),
      righe: z.array(RigaRiparto),
    })
    .nullable(),
  contratto: z
    .object({
      tipo: z.string().nullable().describe("Es. 4+4 libero, 3+2 concordato, transitorio, 6+6 commerciale"),
      dataInizio: z.string().nullable(),
      dataFine: z.string().nullable(),
      canoneMensile: z.number().nullable(),
      regime: z.enum(["cedolare", "ordinario", "iva"]).nullable(),
      conduttori: z.array(z.string()),
      indirizzo: z.string().nullable(),
      depositoCauzionale: z.number().nullable(),
      estremiRegistrazione: z.string().nullable(),
      istat: z.boolean().nullable(),
    })
    .nullable(),
  catasto: z
    .object({
      comune: z.string().nullable(),
      sezione: z.string().nullable(),
      foglio: z.string().nullable(),
      particella: z.string().nullable(),
      subalterno: z.string().nullable(),
      categoria: z.string().nullable(),
      classe: z.string().nullable(),
      consistenza: z.string().nullable(),
      rendita: z.number().nullable(),
      superficie: z.number().nullable(),
      intestati: z.array(z.object({ nome: z.string(), diritto: z.string().nullable(), quota: z.string().nullable() })),
    })
    .nullable(),
});

export type Estrazione = z.infer<typeof SchemaEstrazione>;

const ISTRUZIONI = `Sei l'assistente di un proprietario di immobili in Italia. Leggi il documento allegato (comunicazione di un amministratore di condominio, riparto preventivo o consuntivo, contratto di locazione, visura catastale, documento d'identità o altro) e restituisci i dati richiesti dallo schema.

Regole:
- Riporta solo ciò che è scritto nel documento; se un dato non c'è usa null o un elenco vuoto. Non stimare.
- Date nel formato YYYY-MM-DD, importi in euro come numeri (1.234,56 diventa 1234.56).
- Per un riparto, riporta tutte le righe dei condomini che riesci a leggere, ciascuna con il dettaglio per voce di spesa e la pagina in cui compare. Non dividere le spese tra proprietario e inquilino.
- Per una comunicazione, elenca in "scadenze" rate, conguagli, assemblee e termini con la loro data.
- Il riepilogo è in italiano, breve e concreto.`;

export class EstrazioneNonDisponibile extends Error {}

function client() {
  // Il costruttore senza argomenti usa ANTHROPIC_API_KEY oppure il profilo di `ant auth login`.
  return new Anthropic({ maxRetries: 3, timeout: 10 * 60 * 1000 });
}

export type Sorgente = { mime: string; dati: Buffer; nome: string } | { testo: string; nome: string };

export async function estrai(sorgenti: Sorgente[], contesto?: string): Promise<Estrazione> {
  const motore = motoreEstrazione();
  if (motore === "nessuna") throw new EstrazioneNonDisponibile("Lettura automatica disattivata: inserisci i dati a mano.");
  if (motore === "locale") {
    try {
      return await estraiLocale(SchemaEstrazione, ISTRUZIONI, sorgenti, `${contesto ? contesto + "\n\n" : ""}Estrai i dati di questo documento.`);
    } catch (e) {
      if (e instanceof OllamaNonDisponibile) throw new EstrazioneNonDisponibile(e.message);
      throw e;
    }
  }
  return estraiClaude(sorgenti, contesto);
}

async function estraiClaude(sorgenti: Sorgente[], contesto?: string): Promise<Estrazione> {
  const contenuto: Anthropic.Beta.Messages.BetaContentBlockParam[] = [];
  for (const s of sorgenti) {
    if ("testo" in s) {
      contenuto.push({ type: "text", text: `--- ${s.nome} ---\n${s.testo.slice(0, 200_000)}` });
    } else if (s.mime === "application/pdf") {
      contenuto.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: s.dati.toString("base64") }, title: s.nome });
    } else if (["image/jpeg", "image/png", "image/webp", "image/gif"].includes(s.mime)) {
      contenuto.push({ type: "image", source: { type: "base64", media_type: s.mime as "image/png", data: s.dati.toString("base64") } });
    } else if (s.mime.startsWith("text/")) {
      contenuto.push({ type: "text", text: `--- ${s.nome} ---\n${s.dati.toString("utf8").slice(0, 200_000)}` });
    }
  }
  if (!contenuto.length) throw new EstrazioneNonDisponibile("Formato non leggibile automaticamente (servono PDF, immagini o testo).");
  contenuto.push({ type: "text", text: `${contesto ? contesto + "\n\n" : ""}Estrai i dati di questo documento.` });

  let risposta;
  try {
    risposta = await client().beta.messages.parse({
      model: MODELLO,
      max_tokens: 16000,
      system: ISTRUZIONI,
      messages: [{ role: "user", content: contenuto }],
      output_config: { format: betaZodOutputFormat(SchemaEstrazione) },
      // Se il modello principale rifiuta, il server riprova automaticamente con un modello di riserva.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new EstrazioneNonDisponibile("Credenziali Claude non valide: esegui `ant auth login` o imposta ANTHROPIC_API_KEY.");
    if (e instanceof Anthropic.RateLimitError) throw new Error("Troppe richieste a Claude in questo momento: riprova tra qualche minuto.");
    if (e instanceof Anthropic.BadRequestError) throw new Error(`Richiesta non accettata da Claude: ${e.message}`);
    if (e instanceof Anthropic.APIError) throw new Error(`Errore del servizio Claude (${e.status ?? "rete"}): ${e.message}`);
    if (e instanceof Error && /credentials|api key|apiKey|authentication/i.test(e.message)) {
      throw new EstrazioneNonDisponibile("Claude non è configurato: esegui `ant auth login` o imposta ANTHROPIC_API_KEY, poi riavvia l'app.");
    }
    throw e;
  }
  if (risposta.stop_reason === "refusal") throw new Error("Claude non ha elaborato questo documento. Inserisci i dati a mano.");
  if (risposta.stop_reason === "max_tokens") throw new Error("Documento troppo lungo per una sola lettura: dividilo in parti più piccole.");
  if (!risposta.parsed_output) throw new Error("Risposta di Claude non leggibile.");
  return risposta.parsed_output;
}

/** null se la lettura automatica è pronta, altrimenti il motivo (da mostrare all'utente). */
export async function verificaEstrazione(): Promise<string | null> {
  const motore = motoreEstrazione();
  if (motore === "nessuna") return "Lettura automatica disattivata: inserisci i dati a mano.";
  if (motore === "claude") {
    const { claudeConfigurato } = await import("./claude-stato");
    return claudeConfigurato().ok ? null : "Claude non è configurato (vedi Impostazioni).";
  }
  const st = await statoOllama();
  if (!st.attivo) return "Lettura automatica non attiva: apri l'app Ollama sul computer (vedi Impostazioni).";
  if (!st.modello) return `Modello ${MODELLO_LOCALE} non installato: nel Terminale esegui "ollama pull ${MODELLO_LOCALE}".`;
  return null;
}

/** Stato della lettura automatica, per le pagine. */
export async function statoLettura(): Promise<{ ok: boolean; motore: Motore; descrizione: string; problema: string | null }> {
  const motore = motoreEstrazione();
  const problema = await verificaEstrazione();
  const descrizione =
    motore === "locale" ? `modello locale ${MODELLO_LOCALE} con Ollama (gratuito, sul tuo computer)` : motore === "claude" ? "Claude (API a pagamento)" : "disattivata";
  return { ok: !problema, motore, descrizione, problema };
}
