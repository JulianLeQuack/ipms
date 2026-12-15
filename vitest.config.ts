import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: [
      "tests/unit/**/*.test.{ts,tsx}",
      "tests/contract/**/*.test.ts",
      "tests/integration/**/*.test.ts",
    ],
    // Echte PostgreSQL-Datenbank (ADR 0002): Vorlagen-DB pro Lauf, eigene DB pro Testdatei.
    globalSetup: ["tests/support/db-global-setup.ts"],
    // scrypt (ca. 100 ms pro Hash) und Datenbankzugriffe brauchen mehr als die 5 s Standard.
    testTimeout: 30_000,
    hookTimeout: 60_000,
    coverage: {
      provider: "v8",
      include: ["src/lib/**/*.ts"],
      thresholds: { lines: 70, functions: 70, branches: 70, statements: 70 },
    },
  },
});
