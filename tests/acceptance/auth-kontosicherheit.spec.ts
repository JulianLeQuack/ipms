import { expect, test, type Page } from "@playwright/test";
import { BASE_URL } from "./support/env";
import { createUser, getUser } from "./support/db";
import { afterAction, bestaetigt, field, login, loginToHome, userForm } from "./support/ui";

const START = "Zurueckgesetzt-Start-1";
const NEU = "Mein-eigenes-Passwort-2";

async function benutzerSeite(page: Page) {
  await page.goto("/benutzer");
  await page.waitForLoadState("networkidle");
}

function zeile(page: Page, email: string) {
  return page.getByRole("row").filter({ hasText: email });
}

test.describe("Kontosicherheit", () => {
  test("REQ-006: [1, 2, 3] Admin setzt das Passwort zurück: die Person wird abgemeldet und muss es bei der Anmeldung ändern", async ({
    page,
    browser,
  }) => {
    const admin = await createUser({ role: "admin" });
    const target = await createUser({ role: "bearbeiter" });
    const second = await browser.newContext({ baseURL: BASE_URL });
    try {
      const otherPage = await second.newPage();
      await loginToHome(otherPage, target.email, target.password);

      await loginToHome(page, admin.email, admin.password);
      await benutzerSeite(page);
      const row = zeile(page, target.email);
      await row.getByRole("button", { name: "Passwort zurücksetzen" }).click();
      const gruppe = row.getByRole("group", { name: `Passwort zurücksetzen für ${target.email}` });
      await field(gruppe, "startpasswort").fill(START);
      await afterAction(page, () =>
        gruppe.getByRole("button", { name: "Zurücksetzen bestätigen" }).click(),
      );
      await expect(
        row.getByText(
          "Das Passwort wurde zurückgesetzt. Die Person muss es bei der nächsten Anmeldung ändern.",
        ),
      ).toBeVisible();
      expect((await getUser(target.email))?.must_change_password).toBe(true);

      // die laufende Sitzung der Person ist beendet
      await otherPage.goto("/");
      await expect(otherPage).toHaveURL(/\/anmeldung$/);
      // Anmeldung mit dem neuen Startpasswort führt zum Pflicht-Passwortwechsel
      await login(otherPage, target.email, START);
      await expect(otherPage).toHaveURL(/\/passwort-aendern$/);
    } finally {
      await second.close();
    }
  });

  test("REQ-007: [1, 2, 3] REQ-003: [1] Benutzer mit Rolle Lesen ändert sein Passwort unter Mein Konto, andere Sitzungen enden", async ({
    page,
    browser,
  }) => {
    const user = await createUser({ role: "lesen" });
    const second = await browser.newContext({ baseURL: BASE_URL });
    try {
      const otherPage = await second.newPage();
      await loginToHome(otherPage, user.email, user.password);

      await loginToHome(page, user.email, user.password);
      await page.getByRole("link", { name: "Mein Konto" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Mein Konto" })).toBeVisible();
      await page.waitForLoadState("networkidle");
      const form = page.getByRole("form", { name: "Passwort ändern" });
      await field(form, "aktuellesPasswort").fill("Falsches-Passwort-0");
      await field(form, "neuesPasswort").fill(NEU);
      await afterAction(page, () => form.getByRole("button", { name: "Passwort ändern" }).click());
      await expect(page.getByText("Das aktuelle Passwort ist falsch.")).toBeVisible();

      await field(form, "aktuellesPasswort").fill(user.password);
      await field(form, "neuesPasswort").fill(NEU);
      await afterAction(page, () => form.getByRole("button", { name: "Passwort ändern" }).click());
      await expect(
        page.getByText("Ihr Passwort wurde geändert. Ihre anderen Sitzungen wurden beendet."),
      ).toBeVisible();
      // Felder sind geleert, das Passwort steht nirgends auf der Seite
      await expect(field(form, "aktuellesPasswort")).toHaveValue("");
      expect(await page.content()).not.toContain(NEU);

      // diese Sitzung bleibt, die andere ist beendet
      await page.goto("/");
      await expect(page).toHaveURL(/\/$/);
      await otherPage.goto("/");
      await expect(otherPage).toHaveURL(/\/anmeldung$/);
    } finally {
      await second.close();
    }
  });

  test("REQ-008: [1] Admin deaktiviert und reaktiviert ein Konto, danach gelingt die Anmeldung wieder", async ({
    page,
    browser,
  }) => {
    const admin = await createUser({ role: "admin" });
    const target = await createUser({ role: "lesen" });
    await loginToHome(page, admin.email, admin.password);
    await benutzerSeite(page);
    await afterAction(page, () => bestaetigt(userForm(page, target.id, "deaktivieren")));
    await expect.poll(async () => (await getUser(target.email))?.active).toBe(false);

    const row = zeile(page, target.email);
    await expect(row.getByText("deaktiviert")).toBeVisible();
    await afterAction(page, () => row.getByRole("button", { name: "Reaktivieren" }).click());
    await expect(row.getByText("aktiv", { exact: true })).toBeVisible();
    expect((await getUser(target.email))?.active).toBe(true);

    const second = await browser.newContext({ baseURL: BASE_URL });
    try {
      await loginToHome(await second.newPage(), target.email, target.password);
    } finally {
      await second.close();
    }
  });
});
