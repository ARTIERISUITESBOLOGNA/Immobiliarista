import { contesto } from "@/lib/contesto";
import { letteraDocx, preparaLettera, tappaPerLettera, type TipoLettera } from "@/lib/lettere/disdetta";

/** Scarica la lettera di disdetta (?tipo=disdetta) o di diniego di rinnovo alla prima scadenza (?tipo=diniego) in Word. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { p, oggi } = await contesto();
  const c = p.contratti.find((x) => x.id === id);
  if (!c) return new Response("Contratto non trovato", { status: 404 });
  const q = new URL(req.url).searchParams;
  const tipo: TipoLettera = q.get("tipo") === "diniego" ? "diniego" : "disdetta";
  const tappa = tappaPerLettera(c, oggi, tipo, q.get("scadenza"));
  if (!tappa) return new Response("Nessuna scadenza adatta a questa lettera per il contratto.", { status: 400 });
  const l = preparaLettera(p, c, oggi, tipo, tappa);
  const file = await letteraDocx(l);
  return new Response(new Uint8Array(file), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "content-disposition": `attachment; filename="${l.nomeFile}"`,
      "cache-control": "no-store",
    },
  });
}
