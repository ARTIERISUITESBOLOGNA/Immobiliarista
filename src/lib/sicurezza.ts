/** Hash delle password (scrypt) e cifratura delle credenziali delle caselle di posta (AES-256-GCM). */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt:${salt.toString("hex")}:${hash.toString("hex")}`;
}

export function verificaPassword(password: string, salvato: string): boolean {
  const [alg, saltHex, hashHex] = salvato.split(":");
  if (alg !== "scrypt" || !saltHex || !hashHex) return false;
  const atteso = Buffer.from(hashHex, "hex");
  const calcolato = crypto.scryptSync(password, Buffer.from(saltHex, "hex"), atteso.length);
  return crypto.timingSafeEqual(atteso, calcolato);
}

/** Chiave da APP_SECRET; in prova locale viene generata una volta in data/secret.key. */
function chiave(): Buffer {
  let segreto = process.env.APP_SECRET;
  if (!segreto) {
    const file = path.join(process.cwd(), "data", "secret.key");
    if (fs.existsSync(file)) segreto = fs.readFileSync(file, "utf8").trim();
    else {
      segreto = crypto.randomBytes(32).toString("hex");
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, segreto, { mode: 0o600 });
    }
  }
  return crypto.createHash("sha256").update(segreto).digest();
}

export function cifra(testo: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", chiave(), iv);
  const dati = Buffer.concat([c.update(testo, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), dati].map((b) => b.toString("base64")).join(".");
}

export function decifra(cifrato: string): string {
  const [iv, tag, dati] = cifrato.split(".").map((s) => Buffer.from(s, "base64"));
  const d = crypto.createDecipheriv("aes-256-gcm", chiave(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(dati), d.final()]).toString("utf8");
}
