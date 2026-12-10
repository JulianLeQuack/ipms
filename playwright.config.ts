import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/acceptance",
  testMatch: "**/*.spec.ts",
  use: {
    baseURL: "http://127.0.0.1:3100",
    // Optional: vorinstallierten Browser nutzen (z. B. in Cloud-Threads), sonst Playwrights eigener.
    launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH || undefined },
  },
  webServer: {
    command: "npm run build && PORT=3100 npm run start",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
