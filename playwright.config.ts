import { defineConfig } from "@playwright/test";
import {
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  BASE_URL,
  PORT,
  e2eDatabaseUrl,
} from "./tests/acceptance/support/env";

export default defineConfig({
  testDir: "tests/acceptance",
  testMatch: "**/*.spec.ts",
  // Alle Tests teilen sich eine Datenbank (ipms_e2e), daher ein Worker, keine Parallelität.
  workers: 1,
  fullyParallel: false,
  use: {
    baseURL: BASE_URL,
    // Optional: vorinstallierten Browser nutzen (z. B. in Cloud-Threads), sonst Playwrights eigener.
    launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH || undefined },
  },
  webServer: {
    // Datenbank frisch anlegen, bauen (ohne DB und Admin-Konfiguration möglich), starten.
    command: `node tests/acceptance/support/prepare-db.mjs && npm run build && PORT=${PORT} npm run start`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      DATABASE_URL: e2eDatabaseUrl(),
      IPMS_ADMIN_EMAIL: ADMIN_EMAIL,
      IPMS_ADMIN_PASSWORD: ADMIN_PASSWORD,
    },
  },
});
