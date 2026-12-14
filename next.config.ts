import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg", "imapflow", "mailparser"],
  agentRules: false,
  experimental: { serverActions: { bodySizeLimit: "25mb" }, agentUpgrade: false },
};

export default config;
