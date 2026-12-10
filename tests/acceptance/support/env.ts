// Gemeinsame Konstanten für Playwright-Konfiguration, Hilfen und Tests.
export const PORT = 3100;
export const BASE_URL = `http://127.0.0.1:${PORT}`;

export const DEFAULT_TEST_DATABASE_URL = "postgres://postgres@127.0.0.1:5432/postgres";
export const E2E_DATABASE = "ipms_e2e";

// Feste Testwerte, keine Geheimnisse (Design: Testaufbau).
export const ADMIN_EMAIL = "erster-admin@example.test";
export const ADMIN_PASSWORD = "Start-Passwort-123";

export function adminDatabaseUrl(): string {
  return process.env.IPMS_TEST_DATABASE_URL || DEFAULT_TEST_DATABASE_URL;
}

export function urlForDatabase(name: string): string {
  const url = new URL(adminDatabaseUrl());
  url.pathname = `/${name}`;
  return url.toString();
}

export function e2eDatabaseUrl(): string {
  return urlForDatabase(E2E_DATABASE);
}
