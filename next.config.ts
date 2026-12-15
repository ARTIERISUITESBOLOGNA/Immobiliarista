import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg", "imapflow", "mailparser", "unpdf", "@napi-rs/canvas"],
  agentRules: false,
  // Dimensione massima di un caricamento (somma dei file inviati insieme).
  experimental: { serverActions: { bodySizeLimit: (process.env.LIMITE_CARICAMENTO ?? "200mb") as `${number}mb` }, agentUpgrade: false },
};

export default config;
