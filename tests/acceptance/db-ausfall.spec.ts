import { expect, test } from "@playwright/test";
import {
  blockConnections,
  createDatabase,
  createUser,
  dropDatabase,
  snapshot,
  unblockConnections,
} from "./support/db";
import { ADMIN_EMAIL } from "./support/env";
import { startServer, waitUntilReady, type ServerHandle } from "./support/server";
import {
  MELDUNG_ANMELDUNG_NICHT_MOEGLICH,
  MELDUNG_DIENST_NICHT_VERFUEGBAR,
  field,
  loginToHome,
  openLoginForm,
  submitLogin,
} from "./support/ui";

// Echter Ausfall: zweiter Server mit eigener Datenbank, neue Verbindungen werden gesperrt
// und bestehende beendet.
test.describe("Datenbank nicht erreichbar", () => {
  test.describe.configure({ timeout: 240_000 });

  test('REQ-001: Fehlerseite, "derzeit nicht möglich" und 503; danach sind die Daten unverändert; REQ-012: [17] auch /protokoll zeigt die Fehlerseite', async ({
    browser,
  }) => {
    const name = `ipms_e2e_ausfall_${process.pid}_${Date.now().toString(36)}`;
    const url = await createDatabase(name);
    let server: ServerHandle | undefined;
    let blocked = false;
    const adminContexts: import("@playwright/test").BrowserContext[] = [];
    try {
      server = await startServer({
        DATABASE_URL: url,
        IPMS_ADMIN_EMAIL: ADMIN_EMAIL,
        IPMS_ADMIN_PASSWORD: "Start-Passwort-123",
      });
      await waitUntilReady(server, 90_000);
      const user = await createUser({ role: "bearbeiter" }, url);

      const loggedIn = await browser.newContext({ baseURL: server.baseUrl });
      const anonymous = await browser.newContext({ baseURL: server.baseUrl });
      try {
        const page = await loggedIn.newPage();
        await loginToHome(page, user.email, user.password);
        expect((await page.request.get("/api/sitzung")).status()).toBe(200);

        // Angemeldeter Admin des zweiten Servers (für /protokoll nach dem Sperren)
        const adminUser = await createUser({ role: "admin" }, url);
        const adminContext = await browser.newContext({ baseURL: server.baseUrl });
        adminContexts.push(adminContext);
        const adminPage = await adminContext.newPage();
        await loginToHome(adminPage, adminUser.email, adminUser.password);
        await adminPage.goto("/protokoll");
        await expect(adminPage.getByRole("heading", { name: "Protokoll" })).toBeVisible();

        // Formular bereitstellen, solange die Datenbank noch läuft (ohne Sitzung nötig keine DB)
        const anonPage = await anonymous.newPage();
        await openLoginForm(anonPage);

        const before = await snapshot(url);

        await blockConnections(name);
        blocked = true;

        // geschützte Seite: deutsche Fehlerseite, keine technischen Details
        await page.goto("/");
        await expect(page.getByText(MELDUNG_DIENST_NICHT_VERFUEGBAR)).toBeVisible();
        await expect(page.getByRole("button", { name: "Erneut versuchen" })).toBeVisible();
        const body = await page.locator("body").innerText();
        expect(body).not.toMatch(/ECONNREFUSED|57P0|postgres|pg_|stack/i);

        // Anmeldung: verständliche Meldung statt "falsche Zugangsdaten"
        await submitLogin(anonPage, user.email, user.password);
        await expect(anonPage.getByText(MELDUNG_ANMELDUNG_NICHT_MOEGLICH)).toBeVisible();
        await expect(field(anonPage, "email")).toBeVisible();

        // Gesamtprotokoll (REQ-012, 17): deutsche Fehlerseite, keine Tabelle, keine Teilliste
        await adminPage.goto("/protokoll");
        await expect(adminPage.getByText(MELDUNG_DIENST_NICHT_VERFUEGBAR)).toBeVisible();
        expect(await adminPage.locator("table").count()).toBe(0);
        const protokollBody = await adminPage.locator("body").innerText();
        expect(protokollBody).not.toMatch(/ECONNREFUSED|57P0|postgres|pg_|stack/i);

        // Datenschnittstelle: 503
        const api = await page.request.get("/api/sitzung");
        expect(api.status()).toBe(503);
        expect(api.headers()["cache-control"]).toContain("no-store");
        expect(await api.json()).toEqual({ fehler: "Dienst vorübergehend nicht verfügbar." });

        await unblockConnections(name);
        blocked = false;
        const after = await snapshot(url);
        expect(after).toEqual(before);
      } finally {
        await loggedIn.close();
        await anonymous.close();
        for (const c of adminContexts) await c.close();
      }
    } finally {
      if (blocked) await unblockConnections(name).catch(() => undefined);
      await server?.stop();
      await dropDatabase(name);
    }
  });
});
