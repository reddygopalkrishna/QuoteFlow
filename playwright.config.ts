import { execFileSync } from "node:child_process";
import { defineConfig, devices } from "@playwright/test";

const local = JSON.parse(execFileSync("pnpm", ["--silent", "dlx", "supabase@3.6.0", "status", "--output-format", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })) as {
  API_URL: string; PUBLISHABLE_KEY: string; MAILPIT_URL: string;
};
const baseURL = "http://127.0.0.1:3100";
const executablePath = process.env.CHROME_PATH;

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/local-mail-ready.ts",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: { baseURL, trace: "retain-on-failure", launchOptions: { executablePath } },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "pnpm start",
    url: baseURL,
    timeout: 90_000,
    env: {
      PORT: "3100",
      QUOTEFLOW_SITE_URL: baseURL,
      QUOTEFLOW_SUPABASE_URL: local.API_URL,
      QUOTEFLOW_SUPABASE_KEY: local.PUBLISHABLE_KEY,
      SARVAM_API_KEY: "",
    },
  },
});

process.env.E2E_SUPABASE_URL = local.API_URL;
process.env.E2E_SUPABASE_KEY = local.PUBLISHABLE_KEY;
process.env.E2E_MAILPIT_URL = local.MAILPIT_URL;
