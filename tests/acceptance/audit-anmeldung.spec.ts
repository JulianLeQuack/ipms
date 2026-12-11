import { expect, test } from "@playwright/test";
import { BASE_URL } from "./support/env";
import {
  auditEntries,
  createUser,
  failAuditInserts,
  getLockState,
  restoreAuditInserts,
  uniqueEmail,
} from "./support/db";
import {
  MELDUNG_ANMELDUNG_FEHLGESCHLAGEN,
  MELDUNG_ANMELDUNG_NICHT_MOEGLICH,
  field,
  loginToHome,
  openLoginForm,
  openProtokoll,
  protokollZeilen,
  submitLogin,
} from "./support/ui";

const FALSCH = "falsches-Passwort-1";

/** Öffnet das Protokoll als frisch angelegter Admin in einem eigenen Kontext. */
async function asAdmin(
  browser: import("@playwright/test").Browser,
  params: Record<string, string | number>,
) {
  const admin = await createUser({ role: "admin" });
  const context = await browser.newContext({ baseURL: BASE_URL });
  const page = await context.newPage();
  await loginToHome(page, admin.email, admin.password);
  await openProtokoll(page, params);
  return { page, close: () => context.close() };
}

test.describe("Anmeldeereignisse im Protokoll", () => {
  test("REQ-013: [2] eine fehlgeschlagene Anmeldung mit unbekannter E-Mail erscheint mit der eingegebenen E-Mail", async ({
    page,
    browser,
  }) => {
    const email = uniqueEmail("unbekannt");
    await openLoginForm(page);
    await submitLogin(page, email.toUpperCase(), FALSCH);
    await expect(page.getByText(MELDUNG_ANMELDUNG_FEHLGESCHLAGEN)).toBeVisible();
    const entries = await auditEntries({ actorLabel: email });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      action: "login_failed",
      actor_id: null,
      object_type: "login",
    });
    const admin = await asAdmin(browser, { typ: "login" });
    try {
      const row = (await protokollZeilen(admin.page)).find((r) => r[1] === email);
      expect(row, "Eintrag im Protokoll").toBeDefined();
      expect(row?.[2]).toBe("Anmeldung fehlgeschlagen");
      expect(row?.[3]).toBe("Anmeldung");
      expect(row?.[4]).toBe("–");
    } finally {
      await admin.close();
    }
  });

  test("REQ-013: [3], REQ-103: [1] fünf Fehlversuche: fünfmal 'Anmeldung fehlgeschlagen' und einmal 'Konto gesperrt'", async ({
    page,
    browser,
  }) => {
    const user = await createUser({ role: "lesen" });
    await openLoginForm(page);
    for (let i = 0; i < 5; i++) await submitLogin(page, user.email, FALSCH);
    expect((await getLockState(user.email)).lockedUntil).not.toBeNull();
    const entries = await auditEntries({ actorId: user.id });
    expect(entries.map((e) => e.action)).toEqual([
      "login_failed",
      "login_failed",
      "login_failed",
      "login_failed",
      "login_failed",
      "account_locked",
    ]);
    const admin = await asAdmin(browser, { benutzer: user.id });
    try {
      const events = (await protokollZeilen(admin.page)).map((r) => r[2]);
      expect(events).toEqual(["Konto gesperrt", ...Array(5).fill("Anmeldung fehlgeschlagen")]);
    } finally {
      await admin.close();
    }
  });

  test("REQ-013: [1, 4] erfolgreiche Anmeldung und Abmeldung erscheinen mit Benutzer und Ereignis", async ({
    page,
    browser,
  }) => {
    const user = await createUser({ role: "bearbeiter" });
    await loginToHome(page, user.email, user.password);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Abmelden" }).click();
    await expect(page).toHaveURL(/\/anmeldung$/);
    expect((await auditEntries({ actorId: user.id })).map((e) => e.action)).toEqual([
      "login_succeeded",
      "logout",
    ]);
    const admin = await asAdmin(browser, { benutzer: user.id });
    try {
      const rows = await protokollZeilen(admin.page);
      expect(rows.map((r) => [r[1], r[2], r[3]])).toEqual([
        [user.email, "Abmeldung", "Anmeldung"],
        [user.email, "Anmeldung erfolgreich", "Anmeldung"],
      ]);
    } finally {
      await admin.close();
    }
  });

  test("REQ-103: [5, 6] ist der Eintrag nicht speicherbar, ist die Anmeldung nicht möglich und der Zähler bleibt unverändert", async ({
    page,
  }) => {
    const user = await createUser({ role: "lesen" });
    await openLoginForm(page);
    await failAuditInserts();
    try {
      await submitLogin(page, user.email, user.password); // richtig
      await expect(page.getByText(MELDUNG_ANMELDUNG_NICHT_MOEGLICH)).toBeVisible();
      await expect(page).toHaveURL(/\/anmeldung$/);
      await submitLogin(page, user.email, FALSCH); // falsch: Fehlversuch wird nicht gezählt
      await expect(page.getByText(MELDUNG_ANMELDUNG_NICHT_MOEGLICH)).toBeVisible();
      await expect(page.getByText(MELDUNG_ANMELDUNG_FEHLGESCHLAGEN)).toHaveCount(0);
    } finally {
      await restoreAuditInserts();
    }
    expect(await getLockState(user.email)).toEqual({ failedAttempts: 0, lockedUntil: null });
    expect(await auditEntries({ actorId: user.id })).toEqual([]);
    await page.goto("/");
    await expect(page).toHaveURL(/\/anmeldung$/); // keine Sitzung entstanden
  });

  test("REQ-103: [6] auch der fünfte Fehlversuch wird ohne Eintrag nicht gezählt und sperrt nicht", async ({
    page,
  }) => {
    const user = await createUser({ role: "lesen" });
    await openLoginForm(page);
    for (let i = 0; i < 4; i++) await submitLogin(page, user.email, FALSCH);
    expect((await getLockState(user.email)).failedAttempts).toBe(4);
    await failAuditInserts();
    try {
      await submitLogin(page, user.email, FALSCH);
      await expect(page.getByText(MELDUNG_ANMELDUNG_NICHT_MOEGLICH)).toBeVisible();
    } finally {
      await restoreAuditInserts();
    }
    expect(await getLockState(user.email)).toEqual({ failedAttempts: 4, lockedUntil: null });
  });

  test("REQ-103: [7] Abmelden ohne speicherbaren Eintrag: Anmeldeseite ohne Fehlermeldung, die alte Sitzung ist ungültig", async ({
    page,
  }) => {
    const user = await createUser({ role: "lesen" });
    await loginToHome(page, user.email, user.password);
    await page.waitForLoadState("networkidle");
    await failAuditInserts();
    try {
      await page.getByRole("button", { name: "Abmelden" }).click();
      await expect(page).toHaveURL(/\/anmeldung$/);
      await // Der Route-Announcer von Next.js hat ebenfalls role="alert"; gemeint ist die Fehlermeldung der Seite.
      await expect(page.locator("p[role=alert]")).toHaveCount(0);
    } finally {
      await restoreAuditInserts();
    }
    await page.goto("/");
    await expect(page).toHaveURL(/\/anmeldung$/);
    expect((await auditEntries({ actorId: user.id, action: "logout" })).length).toBe(0);
  });

  test("REQ-013: [2], REQ-103: [4] Feld 'passwort' aus dem DOM entfernt: einheitliche Meldung und ein Eintrag mit der E-Mail", async ({
    page,
  }) => {
    const user = await createUser({ role: "lesen" });
    await openLoginForm(page);
    await field(page, "email").fill(user.email);
    await page.evaluate(() => document.querySelector('[name="passwort"]')?.remove());
    const response = page.waitForResponse((r) => r.request().method() === "POST");
    await page.locator('form button[type="submit"]').click();
    await response;
    await expect(page.getByText(MELDUNG_ANMELDUNG_FEHLGESCHLAGEN)).toBeVisible();
    const entries = await auditEntries({ actorLabel: user.email, action: "login_failed" });
    expect(entries).toHaveLength(1);
    expect(await getLockState(user.email)).toEqual({ failedAttempts: 0, lockedUntil: null });
  });

  test("REQ-013: [2], REQ-103: [4] Feld 'email' aus dem DOM entfernt: einheitliche Meldung und ein Eintrag 'ungültige Eingabe'", async ({
    page,
  }) => {
    const before = (await auditEntries({ actorLabel: "ungültige Eingabe" })).length;
    await openLoginForm(page);
    await field(page, "passwort").fill(FALSCH);
    await page.evaluate(() => document.querySelector('[name="email"]')?.remove());
    const response = page.waitForResponse((r) => r.request().method() === "POST");
    await page.locator('form button[type="submit"]').click();
    await response;
    await expect(page.getByText(MELDUNG_ANMELDUNG_FEHLGESCHLAGEN)).toBeVisible();
    const entries = await auditEntries({ actorLabel: "ungültige Eingabe" });
    expect(entries).toHaveLength(before + 1);
    expect(entries.at(-1)).toMatchObject({ action: "login_failed", actor_id: null });
    expect(JSON.stringify(entries.at(-1))).not.toContain(FALSCH);
  });

  test("REQ-103: [4] ein ins E-Mail-Feld getipptes Passwort ohne E-Mail-Form wird nicht gespeichert", async ({
    page,
  }) => {
    const secret = `Geheim-${Date.now()}-Passwort`;
    await openLoginForm(page);
    await submitLogin(page, secret, FALSCH);
    await expect(page.getByText(MELDUNG_ANMELDUNG_FEHLGESCHLAGEN)).toBeVisible();
    const all = JSON.stringify(await auditEntries({ action: "login_failed" }));
    expect(all).not.toContain(secret);
  });
});
