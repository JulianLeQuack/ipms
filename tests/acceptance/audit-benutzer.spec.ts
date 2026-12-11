import { expect, test } from "@playwright/test";
import {
  auditEntries,
  createUser,
  failAuditInserts,
  getUser,
  restoreAuditInserts,
  uniqueEmail,
} from "./support/db";
import { ADMIN_EMAIL } from "./support/env";
import {
  MELDUNG_NICHT_PROTOKOLLIERT,
  afterAction,
  createUserViaUi,
  field,
  loginToHome,
  openProtokoll,
  protokollZeilen,
  userForm,
} from "./support/ui";

const GUELTIG = "Gueltiges-Start-Pw-1";
const NEU = "Neues-Passwort-4711";

test.describe("Benutzerverwaltung im Protokoll", () => {
  test("REQ-102: [1, 2, 3, 10] anlegen, Rolle ändern und deaktivieren: drei Einträge mit Werten unter dem Objekttyp 'Benutzer'", async ({
    page,
  }) => {
    const admin = await createUser({ role: "admin" });
    await loginToHome(page, admin.email, admin.password);
    await page.goto("/benutzer");
    await page.waitForLoadState("networkidle");
    const email = uniqueEmail("audit-neu");
    await createUserViaUi(page, { email, role: "lesen", password: GUELTIG });
    await expect(page.getByText(email)).toBeVisible();
    const created = await getUser(email);
    const id = (created as NonNullable<typeof created>).id;

    const roleForm = userForm(page, id, "rolle");
    await field(roleForm, "rolle").selectOption("bearbeiter");
    await afterAction(page, () => roleForm.locator('button[type="submit"]').click());
    await page.waitForLoadState("networkidle");
    const deactivate = userForm(page, id, "deaktivieren");
    await afterAction(page, () => deactivate.locator('button[type="submit"]').click());
    await page.waitForLoadState("networkidle");

    const entries = await auditEntries({ objectType: "user", objectLabel: email });
    expect(entries.map((e) => [e.action, e.actor_id, e.object_id])).toEqual([
      ["created", admin.id, id],
      ["updated", admin.id, id],
      ["updated", admin.id, id],
    ]);

    await openProtokoll(page, { benutzer: admin.id, typ: "user" });
    const rows = (await protokollZeilen(page)).filter((r) => r[4] === email);
    expect(rows.map((r) => [r[1], r[2], r[3]])).toEqual([
      [admin.email, "geändert", "Benutzer"],
      [admin.email, "geändert", "Benutzer"],
      [admin.email, "angelegt", "Benutzer"],
    ]);
    // jüngster zuerst: Status, dann Rolle, dann Anlegen mit E-Mail, Rolle, Status
    expect(rows[0]?.[5]).toMatch(/Status.*aktiv.*deaktiviert/s);
    expect(rows[1]?.[5]).toMatch(/Rolle.*Lesen.*Bearbeiter/s);
    expect(rows[2]?.[5]).toContain(email);
    expect(rows[2]?.[5]).toContain("Lesen");
    expect(rows[2]?.[5]).toContain("aktiv");
    // kein Passwort im Protokoll
    const text = JSON.stringify(entries);
    expect(text).not.toContain(GUELTIG);
    expect(text).not.toContain("scrypt$");
  });

  test("REQ-102: [4] der Pflicht-Passwortwechsel erscheint als 'Passwort geändert' ohne Werte", async ({
    page,
    browser,
  }) => {
    const user = await createUser({ role: "lesen", mustChangePassword: true });
    await page.goto("/anmeldung");
    await field(page, "email").fill(user.email);
    await field(page, "passwort").fill(user.password);
    await afterAction(page, () => page.locator('form button[type="submit"]').click());
    await expect(page).toHaveURL(/\/passwort-aendern$/);
    await page.waitForLoadState("networkidle");
    await field(page, "neuesPasswort").fill(NEU);
    await afterAction(page, () => page.getByRole("button", { name: "Passwort speichern" }).click());
    await expect(page).toHaveURL(/\/$/);

    const entries = await auditEntries({ actorId: user.id, action: "password_changed" });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ object_type: "user", object_id: user.id, changes: [] });
    expect(JSON.stringify(entries)).not.toContain(NEU);

    const admin = await createUser({ role: "admin" });
    const context = await browser.newContext({ baseURL: page.url().replace(/\/$/, "") });
    try {
      const adminPage = await context.newPage();
      await loginToHome(adminPage, admin.email, admin.password);
      await openProtokoll(adminPage, { benutzer: user.id, typ: "user" });
      const rows = await protokollZeilen(adminPage);
      expect(rows.map((r) => r[2])).toEqual(["Passwort geändert"]);
      expect(rows[0]?.[5]).toBe(""); // keine Änderungen
    } finally {
      await context.close();
    }
  });

  test("REQ-102: [5] der erste Admin beim Start steht mit dem Benutzer 'System' im Protokoll", async ({
    page,
  }) => {
    const entries = await auditEntries({ objectType: "user", objectLabel: ADMIN_EMAIL });
    const first = entries.find((e) => e.action === "created");
    expect(first, "Eintrag zum ersten Admin").toBeDefined();
    expect(first).toMatchObject({ actor_id: null, actor_label: "System" });
    expect(first?.changes).toEqual([
      { feld: "E-Mail", neu: ADMIN_EMAIL },
      { feld: "Rolle", neu: "Admin" },
      { feld: "Status", neu: "aktiv" },
    ]);

    const admin = await createUser({ role: "admin" });
    await loginToHome(page, admin.email, admin.password);
    await openProtokoll(page, { typ: "user" });
    // Der Eintrag ist der älteste Benutzereintrag: durch die Seiten blättern, bis er erscheint.
    let found = false;
    for (let i = 0; i < 20 && !found; i++) {
      found = (await protokollZeilen(page)).some(
        (r) => r[1] === "System" && r[2] === "angelegt" && r[4] === ADMIN_EMAIL,
      );
      const older = page.getByRole("link", { name: "Ältere Einträge" });
      if (found || (await older.count()) === 0) break;
      await older.click();
    }
    expect(found).toBe(true);
  });

  test("REQ-102: [7] ist der Eintrag nicht speicherbar, zeigt die Benutzerverwaltung die Meldung und legt nichts an", async ({
    page,
  }) => {
    const admin = await createUser({ role: "admin" });
    await loginToHome(page, admin.email, admin.password);
    await page.goto("/benutzer");
    await page.waitForLoadState("networkidle");
    const email = uniqueEmail("audit-fehl");
    await failAuditInserts();
    try {
      await createUserViaUi(page, { email, role: "lesen", password: GUELTIG });
      await expect(page.getByText(MELDUNG_NICHT_PROTOKOLLIERT)).toBeVisible();
    } finally {
      await restoreAuditInserts();
    }
    expect(await getUser(email)).toBeUndefined();
    await page.goto("/benutzer");
    await expect(page.getByText(email)).toHaveCount(0);
    expect(await auditEntries({ objectLabel: email })).toEqual([]);
  });
});
