import { cpSync } from "node:fs";

cpSync(".next/static", ".next/standalone/.next/static", { recursive: true });
cpSync("public", ".next/standalone/public", { recursive: true });
process.env.HOSTNAME = process.env.QUOTEFLOW_HOST || "127.0.0.1";
await import("../.next/standalone/server.js");
