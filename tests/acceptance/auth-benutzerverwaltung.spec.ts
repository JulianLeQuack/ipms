import { expect, test } from "@playwright/test";
import { BASE_URL } from "./support/env";
import { createUser, getUser, isolateAdmin, uniqueEmail, userIdByEmail } from "./support/db";
import {
  MELDUNG_ANMELDUNG_FEHLGESCHLAGEN,
  MELDUNG_EMAIL_UNGUELTIG,
  MELDUNG_EMAIL_VERGEBEN,
  MELDUNG_LETZTER_ADMIN,
  MELDUNG_PASSWORT_KURZ,
  afterAction,
  createUserForm,
  createUserViaUi,
  field,
  login,
  loginToHome,
  submitLogin,
  openLoginForm,
  userForm,
} from "./support/ui";

const GUELTIG = "Gueltiges-Start-Pw-1";

test.describe("Benutzerverwaltung", () => {
  test("REQ-004: ein Admin legt einen Benutzer an, er erscheint in der Liste", async ({ page }) => {
    const admin = await createUser({ role: "admin" });
    await loginToHome(page, admin.email, admin.password);
    await page.goto("/benutzer");
    await page.waitForLoadState("networkidle");
    const email = uniqueEmail("neu");
    await createUserViaUi(page, { email, role: "bearbeiter", password: GUELTIG });
    await expect(page.getByText(email)).toBeVisible();
    expect(await getUser(email)).toMatchObject({ role: "bearbeiter", active: true });
  });

  test("REQ-004: eine bereits vergebene E-Mail wird mit Meldung abgelehnt", async ({ page }) => {
    const admin = await createUser({ role: "admin" });
    const existing = await createUser({ role: "lesen" });
    await loginToHome(page, admin.email, admin.password);
    await page.goto("/benutzer");
    await page.waitForLoadState("networkidle");
    await createUserViaUi(page, {
      email: existing.email.toUpperCase(),
      role: "lesen",
      password: GUELTIG,
    });
    await expect(page.getByText(MELDUNG_EMAIL_VERGEBEN)).toBeVisible();
  });

  test("REQ-004: ein Startpasswort mit 11 Zeichen wird mit Meldung abgelehnt", async ({ page }) => {
    const admin = await createUser({ role: "admin" });
    await loginToHome(page, admin.email, admin.password);
    await page.goto("/benutzer");
    await page.waitForLoadState("networkidle");
    const email = uniqueEmail("kurz");
    await createUserViaUi(page, { email, role: "lesen", password: "Elf-Zeiche1" });
    await expect(page.getByText(MELDUNG_PASSWORT_KURZ)).toBeVisible();
    expect(await getUser(email)).toBeUndefined();
  });

  test("REQ-004: eine ungültige E-Mail wird mit Meldung abgelehnt", async ({ page }) => {
    const admin = await createUser({ role: "admin" });
    await loginToHome(page, admin.email, admin.password);
    await page.goto("/benutzer");
    await page.waitForLoadState("networkidle");
    await createUserViaUi(page, { email: "keine-mail", role: "lesen", password: GUELTIG });
    await expect(page.getByText(MELDUNG_EMAIL_UNGUELTIG)).toBeVisible();
    expect(await getUser("keine-mail")).toBeUndefined();
  });

  test("REQ-004: der einzige aktive Admin kann sich weder herabstufen noch deaktivieren", async ({
    page,
  }) => {
    const admin = await createUser({ role: "admin" });
    const restore = await isolateAdmin(admin.email);
    try {
      await loginToHome(page, admin.email, admin.password);
      await page.goto("/benutzer");
      await page.waitForLoadState("networkidle");

      const roleForm = userForm(page, admin.id, "rolle");
      await field(roleForm, "rolle").selectOption("lesen");
      await afterAction(page, () => roleForm.locator('button[type="submit"]').click());
      await expect(page.getByText(MELDUNG_LETZTER_ADMIN).first()).toBeVisible();
      expect(await getUser(admin.email)).toMatchObject({ role: "admin", active: true });

      const deactivate = userForm(page, admin.id, "deaktivieren");
      await afterAction(page, () => deactivate.locator('button[type="submit"]').click());
      await expect(page.getByText(MELDUNG_LETZTER_ADMIN).first()).toBeVisible();
      expect(await getUser(admin.email)).toMatchObject({ role: "admin", active: true });
    } finally {
      await restore();
    }
  });

  test("REQ-004: ein deaktivierter Benutzer in einem zweiten Browser-Kontext landet beim nächsten Aufruf bei der Anmeldung", async ({
    page,
    browser,
  }) => {
    const admin = await createUser({ role: "admin" });
    const target = await createUser({ role: "bearbeiter" });
    const second = await browser.newContext({ baseURL: BASE_URL });
    try {
      const otherPage = await second.newPage();
      await loginToHome(otherPage, target.email, target.password);
      await otherPage.goto("/");
      await expect(otherPage).toHaveURL(/\/$/);

      await loginToHome(page, admin.email, admin.password);
      await page.goto("/benutzer");
      await page.waitForLoadState("networkidle");
      const deactivate = userForm(page, target.id, "deaktivieren");
      await afterAction(page, () => deactivate.locator('button[type="submit"]').click());
      await expect.poll(async () => (await getUser(target.email))?.active).toBe(false);

      await otherPage.goto("/");
      await expect(otherPage).toHaveURL(/\/anmeldung$/);
    } finally {
      await second.close();
    }
  });

  test("REQ-004: ein deaktivierter Benutzer meldet sich an und sieht die einheitliche Meldung", async ({
    page,
  }) => {
    const admin = await createUser({ role: "admin" });
    const target = await createUser({ role: "lesen" });
    await loginToHome(page, admin.email, admin.password);
    await page.goto("/benutzer");
    await page.waitForLoadState("networkidle");
    await afterAction(page, () =>
      userForm(page, target.id, "deaktivieren").locator('button[type="submit"]').click(),
    );
    await expect.poll(async () => (await getUser(target.email))?.active).toBe(false);

    const context = await page.context().browser()!.newContext({ baseURL: BASE_URL });
    try {
      const otherPage = await context.newPage();
      await openLoginForm(otherPage);
      await submitLogin(otherPage, target.email, target.password);
      await expect(otherPage.getByText(MELDUNG_ANMELDUNG_FEHLGESCHLAGEN)).toBeVisible();
      await expect(otherPage).toHaveURL(/\/anmeldung$/);
    } finally {
      await context.close();
    }
  });

  test("REQ-004: ein von einem Admin angelegter Benutzer muss bei der ersten Anmeldung das Passwort wechseln", async ({
    page,
    browser,
  }) => {
    const admin = await createUser({ role: "admin" });
    await loginToHome(page, admin.email, admin.password);
    await page.goto("/benutzer");
    await page.waitForLoadState("networkidle");
    const email = uniqueEmail("pflicht");
    await createUserViaUi(page, { email, role: "lesen", password: GUELTIG });
    await expect(page.getByText(email)).toBeVisible();
    expect(await userIdByEmail(email)).toBeGreaterThan(0);

    const context = await browser.newContext({ baseURL: BASE_URL });
    try {
      const p = await context.newPage();
      await login(p, email, GUELTIG);
      await expect(p).toHaveURL(/\/passwort-aendern$/);
      await p.goto("/");
      await expect(p).toHaveURL(/\/passwort-aendern$/);

      const form = p.locator('form:has([name="neuesPasswort"])');
      await p.waitForLoadState("networkidle");
      await field(p, "neuesPasswort").fill("Elf-Zeiche1");
      await afterAction(p, () => form.locator('button[type="submit"]').click());
      await expect(p.getByText(MELDUNG_PASSWORT_KURZ)).toBeVisible();
      await expect(p).toHaveURL(/\/passwort-aendern$/);

      await field(p, "neuesPasswort").fill("Mein-Neues-Passwort-3");
      await afterAction(p, () => form.locator('button[type="submit"]').click());
      await expect(p).toHaveURL(/\/$/);
      await expect(p.getByRole("heading", { name: "IPMS" })).toBeVisible();
      expect((await getUser(email))?.must_change_password).toBe(false);
    } finally {
      await context.close();
    }
  });

  test("REQ-003: das Formular zum Anlegen ist nur für Admins erreichbar (Bearbeiter sieht es nicht)", async ({
    page,
  }) => {
    const user = await createUser({ role: "bearbeiter" });
    await loginToHome(page, user.email, user.password);
    await page.goto("/benutzer");
    await expect(page).toHaveURL(/\/keine-berechtigung$/);
    await expect(createUserForm(page)).toHaveCount(0);
  });
});
