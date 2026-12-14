import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { utenteCorrente } from "@/lib/auth";
import { leggiFile } from "@/lib/archivio";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await utenteCorrente();
  if (!u) return new Response("Accesso richiesto", { status: 401 });
  const { id } = await params;
  const db = await getDb();
  const [d] = await db.select().from(schema.documenti).where(and(eq(schema.documenti.id, id), eq(schema.documenti.workspaceId, u.workspaceId)));
  if (!d || !d.percorso) return new Response("Non trovato", { status: 404 });
  const dati = await leggiFile(d.percorso);
  return new Response(new Uint8Array(dati), {
    headers: {
      "Content-Type": d.mime,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(d.nomeFile)}`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
