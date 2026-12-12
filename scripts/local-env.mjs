import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";

const file = ".env.local";
if (existsSync(file)) {
  console.error("An .env.local already exists. Keep your settings or move that file before generating local settings.");
  process.exit(1);
}
const status = JSON.parse(execFileSync("pnpm", ["--silent", "dlx", "supabase@3.6.0", "status", "--output-format", "json"], { encoding: "utf8" }));
if (!status.API_URL || !status.PUBLISHABLE_KEY) {
  console.error("Start the local Supabase stack before generating environment settings.");
  process.exit(1);
}
writeFileSync(file, [
  `QUOTEFLOW_SUPABASE_URL=${status.API_URL}`,
  `QUOTEFLOW_SUPABASE_KEY=${status.PUBLISHABLE_KEY}`,
  "QUOTEFLOW_SITE_URL=http://127.0.0.1:3000",
  "",
].join("\n"), { flag: "wx", mode: 0o600 });
console.log("Created .env.local for the local Supabase stack.");
