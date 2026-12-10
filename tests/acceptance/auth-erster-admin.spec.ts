import { expect, test } from "@playwright/test";
import { ADMIN_EMAIL, ADMIN_PASSWORD } from "./support/env";
import { getUser } from "./support/db";
import {
  MELDUNG_PASSWORT_GLEICH,
  MELDUNG_PASSWORT_KURZ,
  afterAction,
  field,
  login,
} from "./support/ui";

// Seriell: alle Tests nutzen den konfigurierten ersten Admin; der letzte ändert sein Passwort.
test.describe.configure({ mode: "serial" });

const NEUES_PASSWORT = "Neues-Admin-Passwort-9";

function changeForm(page: import("@playwright/test").Page) {
  return page.locator('form:has([name="neuesPasswort"])');
}

async function submitNewPassword(page: import("@playwright/test").Page, password: string) {
  await page.waitForLoadState("networkidle");
  await field(page, "neuesPasswort").fill(password);
  await afterAction(page, () => changeForm(page).locator('button[type="submit"]').click());
}

test.describe("Erster Admin und Pflicht zum Passwortwechsel", () => {
  test("REQ-005: der erste Admin wurde beim Start angelegt (aktiv, Pflicht zum Wechsel)", async () => {
    const user = await getUser(ADMIN_EMAIL);
    expect(user).toMatchObject({ role: "admin", active: true, must_change_password: true });
  });

  test("REQ-005: die Anmeldung führt statt zur Startseite zum Passwortwechsel", async ({
    page,
  }) => {
    await login(page, ADMIN_EMAIL, ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/passwort-aendern$/);
    await expect(field(page, "neuesPasswort")).toBeVisible();
  });

  test("REQ-005: andere geschützte Seiten und /anmeldung leiten zum Passwortwechsel um", async ({
    page,
  }) => {
    await login(page, ADMIN_EMAIL, ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/passwort-aendern$/);
    for (const path of ["/", "/benutzer", "/keine-berechtigung", "/anmeldung"]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/passwort-aendern$/);
    }
  });

  test("REQ-005: die Datenschnittstelle antwortet bei ausstehendem Wechsel mit 403", async ({
    page,
  }) => {
    await login(page, ADMIN_EMAIL, ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/passwort-aendern$/);
    const response = await page.request.get("/api/sitzung");
    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual({ fehler: "Passwortwechsel erforderlich." });
  });

  test("REQ-005: ein Passwort mit 11 Zeichen wird abgelehnt, die Pflicht bleibt", async ({
    page,
  }) => {
    await login(page, ADMIN_EMAIL, ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/passwort-aendern$/);
    await submitNewPassword(page, "Elf-Zeiche1");
    await expect(page.getByText(MELDUNG_PASSWORT_KURZ)).toBeVisible();
    await expect(page).toHaveURL(/\/passwort-aendern$/);
    expect((await getUser(ADMIN_EMAIL))?.must_change_password).toBe(true);
  });

  test("REQ-005: das bisherige Passwort wird abgelehnt, die Pflicht bleibt", async ({ page }) => {
    await login(page, ADMIN_EMAIL, ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/passwort-aendern$/);
    await submitNewPassword(page, ADMIN_PASSWORD);
    await expect(page.getByText(MELDUNG_PASSWORT_GLEICH)).toBeVisible();
    await expect(page).toHaveURL(/\/passwort-aendern$/);
    expect((await getUser(ADMIN_EMAIL))?.must_change_password).toBe(true);
  });

  test("REQ-005: Abmelden und erneutes Anmelden führt wieder zum Passwortwechsel", async ({
    page,
  }) => {
    await login(page, ADMIN_EMAIL, ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/passwort-aendern$/);
    await page.waitForLoadState("networkidle");
    // Abmelden ist auf dieser Seite möglich (REQ-003, 1; REQ-005)
    await page.getByRole("button", { name: "Abmelden" }).click();
    await expect(page).toHaveURL(/\/anmeldung$/);
    await login(page, ADMIN_EMAIL, ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/passwort-aendern$/);
  });

  test("REQ-005: ein gültiges neues Passwort hebt die Pflicht auf und führt zur Startseite", async ({
    page,
  }) => {
    await login(page, ADMIN_EMAIL, ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/passwort-aendern$/);
    await submitNewPassword(page, NEUES_PASSWORT);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: "IPMS" })).toBeVisible();
    expect((await getUser(ADMIN_EMAIL))?.must_change_password).toBe(false);
  });

  test("REQ-005: danach gilt nur noch das neue Passwort, ohne erneuten Wechsel", async ({
    page,
  }) => {
    await login(page, ADMIN_EMAIL, ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/anmeldung$/);
    await login(page, ADMIN_EMAIL, NEUES_PASSWORT);
    await expect(page).toHaveURL(/\/$/);
  });
});
