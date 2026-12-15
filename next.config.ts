import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg", "imapflow", "mailparser", "unpdf", "@napi-rs/canvas"],
  agentRules: false,
  experimental: { serverActions: { bodySizeLimit: "25mb" }, agentUpgrade: false },
};

export default config;
