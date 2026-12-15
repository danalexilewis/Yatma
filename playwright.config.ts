import { createHash, X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import { defineConfig } from "@playwright/test";
import { ensureDevTls } from "./scripts/dev-tls.mjs";

const tls = ensureDevTls();
const key = new X509Certificate(readFileSync(tls.cert)).publicKey;
const pin = createHash("sha256")
  .update(key.export({ type: "spki", format: "der" }))
  .digest("base64");
const port = 8497;

export default defineConfig({
  testDir: "./e2e/web",
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: {
    actionTimeout: 15_000,
    baseURL: `https://localhost:${port}`,
    launchOptions: { args: [`--ignore-certificate-errors-spki-list=${pin}`] },
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `pnpm dev:web --port ${port} --localhost`,
    port,
    timeout: 120_000,
    env: {
      CI: "1",
      EXPO_NO_DOTENV: "1",
      EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: "",
      EXPO_PUBLIC_GMAIL_WEB_CLIENT_ID: "playwright.apps.googleusercontent.com",
      EXPO_PUBLIC_SYNC_URL: "",
      OPENROUTER_API_KEY: "",
    },
  },
});
