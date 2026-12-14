import "server-only";
import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";

/** Cartella dei file caricati. In produzione si potrà sostituire con un archivio S3 compatibile. */
export const CARTELLA = process.env.UPLOAD_DIR ?? path.join(process.cwd(), "data", "uploads");

export async function salvaFile(workspaceId: string, nome: string, dati: Buffer): Promise<string> {
  const pulito = nome.normalize("NFD").replace(/[^\w.\-]+/g, "_").slice(-120) || "file";
  const rel = path.join(workspaceId, `${crypto.randomUUID()}-${pulito}`);
  const abs = path.join(CARTELLA, rel);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, dati);
  return rel;
}

export async function leggiFile(rel: string): Promise<Buffer> {
  const abs = path.resolve(CARTELLA, rel);
  if (!abs.startsWith(path.resolve(CARTELLA) + path.sep)) throw new Error("Percorso non valido");
  return fs.readFile(abs);
}

export async function eliminaFile(rel: string) {
  if (!rel) return;
  const abs = path.resolve(CARTELLA, rel);
  if (!abs.startsWith(path.resolve(CARTELLA) + path.sep)) return;
  await fs.rm(abs, { force: true });
}

export function mimeDa(nome: string, dichiarato?: string): string {
  if (dichiarato && dichiarato !== "application/octet-stream") return dichiarato;
  const ext = nome.toLowerCase().split(".").pop();
  return (
    { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", txt: "text/plain", eml: "message/rfc822" } as Record<string, string>
  )[ext ?? ""] ?? "application/octet-stream";
}
