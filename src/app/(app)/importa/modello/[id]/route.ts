import { csvModello, MODELLI, type IdModello } from "@/lib/importazione/modelli";

/** Scarica il modello CSV (?esempio=1 con le righe di esempio). BOM iniziale perché Excel legga gli accenti. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(id in MODELLI)) return new Response("Modello sconosciuto", { status: 404 });
  const esempio = new URL(req.url).searchParams.get("esempio") === "1";
  return new Response("﻿" + csvModello(MODELLI[id as IdModello], esempio), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${id}${esempio ? "-esempio" : ""}.csv"`,
    },
  });
}
