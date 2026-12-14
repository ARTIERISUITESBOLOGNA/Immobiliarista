import "server-only";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** Indica se è presente una credenziale per Claude (chiave API o accesso con `ant auth login`). */
export function claudeConfigurato(): { ok: boolean; come: string } {
  if (process.env.ANTHROPIC_API_KEY) return { ok: true, come: "chiave API (ANTHROPIC_API_KEY)" };
  if (process.env.ANTHROPIC_AUTH_TOKEN) return { ok: true, come: "token (ANTHROPIC_AUTH_TOKEN)" };
  const dir = process.env.ANTHROPIC_CONFIG_DIR ?? path.join(process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), ".config"), "anthropic");
  try {
    if (fs.existsSync(dir) && fs.readdirSync(dir).length) return { ok: true, come: "accesso con ant auth login" };
  } catch {}
  return { ok: false, come: "" };
}
