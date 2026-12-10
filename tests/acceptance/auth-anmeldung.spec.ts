import { expect, test } from "@playwright/test";
import { createUser, getLockState, setLastActivityHoursAgo } from "./support/db";
import {
  MELDUNG_ANMELDUNG_FEHLGESCHLAGEN,
  field,
  login,
  loginToHome,
  openLoginForm,
  submitLogin,
} from "./support/ui";

test.describe("Anmeldung und Abmeldung", () => {
  test("REQ-001: Anmeldung mit gültigen Zugangsdaten führt zur Startseite", async ({ page }) => {
    const user = await createUser({ role: "lesen" });
    await loginToHome(page, user.email, user.password);
  });

  test("REQ-001: ein angemeldeter Benutzer, der /anmeldung aufruft, landet auf der Startseite", async ({
    page,
  }) => {
    const user = await createUser({ role: "bearbeiter" });
    await loginToHome(page, user.email, user.password);
    await page.goto("/anmeldung");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: "IPMS" })).toBeVisible();
  });

  test("REQ-001: falsches Passwort und unbekannte E-Mail zeigen denselben Text", async ({
    page,
  }) => {
    const user = await createUser({ role: "lesen" });
    await openLoginForm(page);

    await submitLogin(page, user.email, "ganz-falsches-passwort-1");
    const first = page.getByText(MELDUNG_ANMELDUNG_FEHLGESCHLAGEN);
    await expect(first).toBeVisible();
    const textWrongPassword = await first.first().innerText();

    await submitLogin(page, "niemand-bekannt@example.test", "ganz-falsches-passwort-1");
    const second = page.getByText(MELDUNG_ANMELDUNG_FEHLGESCHLAGEN);
    await expect(second).toBeVisible();
    const textUnknownEmail = await second.first().innerText();

    expect(textUnknownEmail).toBe(textWrongPassword);
    expect(textWrongPassword).toContain(MELDUNG_ANMELDUNG_FEHLGESCHLAGEN);
    await expect(page).toHaveURL(/\/anmeldung$/);
  });

  test("REQ-001: nach fünf Fehlversuchen wird auch die korrekte Anmeldung abgelehnt", async ({
    page,
  }) => {
    const user = await createUser({ role: "lesen" });
    await openLoginForm(page);
    for (let i = 0; i < 5; i++) {
      await submitLogin(page, user.email, `falsch-falsch-${i}-x`);
      await expect(page.getByText(MELDUNG_ANMELDUNG_FEHLGESCHLAGEN)).toBeVisible();
    }
    const state = await getLockState(user.email);
    expect(state.lockedUntil).not.toBeNull();
    const minutes = ((state.lockedUntil as Date).getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(14);
    expect(minutes).toBeLessThanOrEqual(15);

    // korrekte Zugangsdaten während der Sperre: abgelehnt, mit derselben Meldung
    await submitLogin(page, user.email, user.password);
    await expect(page.getByText(MELDUNG_ANMELDUNG_FEHLGESCHLAGEN)).toBeVisible();
    await expect(page).toHaveURL(/\/anmeldung$/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/anmeldung$/);
  });

  test("REQ-001: Abmelden beendet die Sitzung, die Startseite führt dann zur Anmeldung", async ({
    page,
  }) => {
    const user = await createUser({ role: "lesen" });
    await loginToHome(page, user.email, user.password);
    await page.waitForLoadState("networkidle");
    const abmelden = page.getByRole("button", { name: "Abmelden" });
    await expect(abmelden).toBeVisible();
    await abmelden.click();
    await expect(page).toHaveURL(/\/anmeldung$/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/anmeldung$/);
    await expect(field(page, "email")).toBeVisible();
  });

  test("REQ-001: nach 8 Stunden ohne Aktivität landet der nächste Aufruf bei der Anmeldung", async ({
    page,
  }) => {
    const user = await createUser({ role: "lesen" });
    await loginToHome(page, user.email, user.password);
    const changed = await setLastActivityHoursAgo(user.email, 8);
    expect(changed).toBeGreaterThan(0);
    await page.goto("/");
    await expect(page).toHaveURL(/\/anmeldung$/);
  });

  test("REQ-001: bei weniger als 8 Stunden Inaktivität bleibt die Sitzung bestehen", async ({
    page,
  }) => {
    const user = await createUser({ role: "lesen" });
    await loginToHome(page, user.email, user.password);
    await setLastActivityHoursAgo(user.email, 7.9);
    await page.goto("/");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: "IPMS" })).toBeVisible();
  });

  test("REQ-002: ohne Anmeldung führen / und /benutzer zur Anmeldung", async ({ page }) => {
    for (const path of ["/", "/benutzer"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/anmeldung$/);
      await expect(field(page, "email")).toBeVisible();
    }
  });

  test("REQ-002: ohne Anmeldung führen auch weitere geschützte Seiten zur Anmeldung", async ({
    page,
  }) => {
    for (const path of ["/keine-berechtigung", "/passwort-aendern"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/anmeldung$/);
    }
  });

  test("REQ-001: ein deaktivierter Benutzer sieht dieselbe Meldung wie bei falschen Zugangsdaten", async ({
    page,
  }) => {
    const user = await createUser({ role: "lesen", active: false });
    await login(page, user.email, user.password);
    await expect(page.getByText(MELDUNG_ANMELDUNG_FEHLGESCHLAGEN)).toBeVisible();
    await expect(page).toHaveURL(/\/anmeldung$/);
  });
});
