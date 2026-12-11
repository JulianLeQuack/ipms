import { expect, test, type Page } from "@playwright/test";
import { BASE_URL } from "./support/env";
import {
  auditEntries,
  createUser,
  insertAuditEntries,
  uniqueEmail,
  type NewAuditRow,
} from "./support/db";
import {
  MELDUNG_BENUTZER_UNBEKANNT,
  MELDUNG_KEINE_BERECHTIGUNG,
  MELDUNG_KEINE_EINTRAEGE,
  MELDUNG_OBJEKTTYP_UNBEKANNT,
  MELDUNG_VON_UNGUELTIG,
  MELDUNG_ZEITRAUM_UMGEKEHRT,
  PROTOKOLL_SPALTEN,
  ZEITPUNKT_FORMAT,
  field,
  loginToHome,
  openProtokoll,
  protokollZeilen,
} from "./support/ui";

// Geteilte Datenbank: Aussagen über Reihenfolge und "oben" nur innerhalb eines Filters auf einen
// eigens angelegten Benutzer. Eingefügte Einträge liegen immer in der Vergangenheit (2025),
// weit vor dem Testlauf, damit echte Einträge davor stehen.

async function adminPage(page: Page) {
  const admin = await createUser({ role: "admin" });
  await loginToHome(page, admin.email, admin.password);
  return admin;
}

const labelOf = (row: string[]) => row[4];

test.describe("Gesamtprotokoll", () => {
  test("REQ-012: [1, 2, 3] der Admin öffnet das Protokoll über den Link; die Anmeldung eines Benutzers steht oben, mit E-Mail und Zeitpunkt", async ({
    page,
    browser,
  }) => {
    const user = await createUser({ role: "bearbeiter" });
    const other = await browser.newContext({ baseURL: BASE_URL });
    try {
      await loginToHome(await other.newPage(), user.email, user.password);
    } finally {
      await other.close();
    }
    await adminPage(page);
    await page.getByRole("link", { name: "Protokoll" }).click();
    await expect(page).toHaveURL(/\/protokoll$/);
    await expect(page.getByRole("heading", { name: "Protokoll" })).toBeVisible();
    for (const spalte of PROTOKOLL_SPALTEN) {
      await expect(page.getByRole("columnheader", { name: spalte, exact: true })).toBeVisible();
    }
    await field(page, "benutzer").selectOption(String(user.id));
    await page.getByRole("button", { name: "Filtern" }).click();
    await expect(page).toHaveURL(new RegExp(`benutzer=${user.id}`));
    const rows = await protokollZeilen(page);
    expect(rows.length).toBeGreaterThanOrEqual(1);
    const [zeitpunkt, benutzer, ereignis, typ, objekt] = rows[0] as string[];
    expect(zeitpunkt).toMatch(ZEITPUNKT_FORMAT);
    expect(benutzer).toBe(user.email);
    expect(ereignis).toBe("Anmeldung erfolgreich");
    expect(typ).toBe("Anmeldung");
    expect(objekt).toBe("–"); // Anmeldeereignisse haben kein Objekt
  });

  test("REQ-012: [4, 5, 6, 7, 8] Filter nach Benutzer, Objekttyp, Zeitraum und Kombination", async ({
    page,
  }) => {
    const user = await createUser({ role: "lesen" });
    const tag = uniqueEmail("obj").split("@")[0];
    const rows: NewAuditRow[] = [
      {
        occurredAt: new Date("2025-03-10T10:00:00Z"),
        actorId: null,
        actorLabel: user.email,
        action: "login_failed",
        objectType: "login",
        objectLabel: `${tag}-fehlversuch`,
      },
      {
        occurredAt: new Date("2025-03-11T10:00:00Z"),
        actorId: user.id,
        actorLabel: user.email,
        action: "updated",
        objectType: "user",
        objectId: 1,
        objectLabel: `${tag}-geaendert`,
        changes: [{ feld: "Rolle", alt: "Lesen", neu: "Admin" }],
      },
      {
        occurredAt: new Date("2025-03-12T10:00:00Z"),
        actorId: user.id,
        actorLabel: user.email,
        action: "created",
        objectType: "user",
        objectId: 2,
        objectLabel: `${tag}-angelegt`,
      },
    ];
    await insertAuditEntries(rows);
    // Eintrag eines anderen Benutzers, der nicht erscheinen darf
    const fremd = await createUser();
    await insertAuditEntries([
      {
        occurredAt: new Date("2025-03-11T11:00:00Z"),
        actorId: fremd.id,
        actorLabel: fremd.email,
        objectLabel: `${tag}-fremd`,
      },
    ]);
    await adminPage(page);
    const labels = async (params: Record<string, string | number>) => {
      await openProtokoll(page, { benutzer: user.id, ...params });
      return (await protokollZeilen(page)).map(labelOf);
    };
    // Benutzer: eigene Einträge und Fehlversuch mit seiner E-Mail
    expect(await labels({})).toEqual([`${tag}-angelegt`, `${tag}-geaendert`, `${tag}-fehlversuch`]);
    // Objekttyp
    expect(await labels({ typ: "user" })).toEqual([`${tag}-angelegt`, `${tag}-geaendert`]);
    expect(await labels({ typ: "login" })).toEqual([`${tag}-fehlversuch`]);
    // Zeitraum: beide Grenzen, nur Von, nur Bis, ein einzelner Tag
    expect(await labels({ von: "11.03.2025", bis: "11.03.2025" })).toEqual([`${tag}-geaendert`]);
    expect(await labels({ von: "11.03.2025" })).toEqual([`${tag}-angelegt`, `${tag}-geaendert`]);
    expect(await labels({ bis: "11.03.2025" })).toEqual([`${tag}-geaendert`, `${tag}-fehlversuch`]);
    // Kombination
    expect(await labels({ typ: "user", bis: "11.03.2025" })).toEqual([`${tag}-geaendert`]);
    // Änderungen: Feld, alter und neuer Wert
    await openProtokoll(page, {
      benutzer: user.id,
      typ: "user",
      von: "11.03.2025",
      bis: "11.03.2025",
    });
    const row = (await protokollZeilen(page))[0] as string[];
    expect(row[0]).toBe("11.03.2025 11:00:00");
    expect(row[2]).toBe("geändert");
    expect(row[3]).toBe("Benutzer");
    expect(row[5]).toContain("Rolle");
    expect(row[5]).toContain("Lesen");
    expect(row[5]).toContain("Admin");
  });

  test("REQ-012: [4, 5, 7] das Filterformular wendet die Auswahl an und behält sie", async ({
    page,
  }) => {
    const user = await createUser({ role: "lesen" });
    const tag = uniqueEmail("form").split("@")[0];
    await insertAuditEntries([
      {
        occurredAt: new Date("2025-04-01T10:00:00Z"),
        actorId: user.id,
        actorLabel: user.email,
        objectType: "user",
        objectLabel: `${tag}-a`,
      },
      {
        occurredAt: new Date("2025-04-02T10:00:00Z"),
        actorId: user.id,
        actorLabel: user.email,
        objectType: "login",
        action: "logout",
        objectLabel: `${tag}-b`,
      },
    ]);
    await adminPage(page);
    await openProtokoll(page);
    await field(page, "benutzer").selectOption(String(user.id));
    await field(page, "typ").selectOption("user");
    await field(page, "von").fill("01.04.2025");
    await field(page, "bis").fill("30.04.2025");
    await page.getByRole("button", { name: "Filtern" }).click();
    await expect(page).toHaveURL(/typ=user/);
    expect((await protokollZeilen(page)).map(labelOf)).toEqual([`${tag}-a`]);
    await expect(field(page, "benutzer")).toHaveValue(String(user.id));
    await expect(field(page, "typ")).toHaveValue("user");
    await expect(field(page, "von")).toHaveValue("01.04.2025");
    await expect(field(page, "bis")).toHaveValue("30.04.2025");
    await page.getByRole("link", { name: "Filter zurücksetzen" }).click();
    await expect(field(page, "von")).toHaveValue("");
    await expect(field(page, "benutzer")).toHaveValue("");
  });

  test("REQ-012: [9] 120 Einträge: zweimal 'Ältere Einträge' (50, 50, 20), die Filter bleiben in URL und Formular", async ({
    page,
  }) => {
    const user = await createUser();
    const tag = uniqueEmail("seite").split("@")[0];
    const rows: NewAuditRow[] = [];
    for (let i = 0; i < 120; i++) {
      rows.push({
        occurredAt: new Date(Date.UTC(2025, 4, 1, 0, 0, i)),
        actorId: user.id,
        actorLabel: user.email,
        objectLabel: `${tag}-${String(i).padStart(3, "0")}`,
      });
    }
    await insertAuditEntries(rows);
    await adminPage(page);
    await openProtokoll(page, { benutzer: user.id, typ: "user" });
    await expect(page.getByRole("link", { name: "Zu den neuesten Einträgen" })).toHaveCount(0);
    const first = await protokollZeilen(page);
    expect(first).toHaveLength(50);
    expect(labelOf(first[0] as string[])).toBe(`${tag}-119`);

    await page.getByRole("link", { name: "Ältere Einträge" }).click();
    await expect(page).toHaveURL(new RegExp(`benutzer=${user.id}`));
    await expect(page).toHaveURL(/typ=user/);
    await expect(page).toHaveURL(/nach=\d+/);
    await expect(field(page, "benutzer")).toHaveValue(String(user.id));
    await expect(field(page, "typ")).toHaveValue("user");
    const second = await protokollZeilen(page);
    expect(second).toHaveLength(50);

    await page.getByRole("link", { name: "Ältere Einträge" }).click();
    const third = await protokollZeilen(page);
    expect(third).toHaveLength(20);
    await expect(page.getByRole("link", { name: "Ältere Einträge" })).toHaveCount(0);
    const all = [...first, ...second, ...third].map(labelOf);
    expect(new Set(all).size).toBe(120);

    await page.getByRole("link", { name: "Zu den neuesten Einträgen" }).click();
    await expect(page).not.toHaveURL(/nach=/);
    await expect(page).toHaveURL(new RegExp(`benutzer=${user.id}`));
    expect(await protokollZeilen(page)).toHaveLength(50);
  });

  test("REQ-012: [10] keine Treffer: Hinweis 'Keine Einträge gefunden.' ohne Tabelle", async ({
    page,
  }) => {
    const user = await createUser();
    await adminPage(page);
    await openProtokoll(page, { benutzer: user.id });
    await expect(page.getByText(MELDUNG_KEINE_EINTRAEGE)).toBeVisible();
    expect(await protokollZeilen(page)).toEqual([]);
  });

  test("REQ-012: [11, 12, 13] ungültige Filter: Fehlermeldung statt Einträge", async ({ page }) => {
    await adminPage(page);
    const cases: [Record<string, string>, string][] = [
      [{ von: "02.02.2026", bis: "01.02.2026" }, MELDUNG_ZEITRAUM_UMGEKEHRT],
      [{ von: "31.02.2026" }, MELDUNG_VON_UNGUELTIG],
      [{ von: "2026-01-01" }, MELDUNG_VON_UNGUELTIG],
      [{ typ: "unbekannt" }, MELDUNG_OBJEKTTYP_UNBEKANNT],
      [{ benutzer: "999999" }, MELDUNG_BENUTZER_UNBEKANNT],
    ];
    for (const [params, meldung] of cases) {
      await openProtokoll(page, params);
      await expect(
        page.getByRole("alert").filter({ hasText: meldung }),
        JSON.stringify(params),
      ).toBeVisible();
      expect(await protokollZeilen(page), JSON.stringify(params)).toEqual([]);
      await expect(page.getByText(MELDUNG_KEINE_EINTRAEGE)).toHaveCount(0);
      // das Formular zeigt die eingegebenen Werte wieder
      for (const [name, value] of Object.entries(params)) {
        if (name === "typ" || name === "benutzer") continue; // Auswahlfelder kennen den Wert nicht
        await expect(field(page, name)).toHaveValue(value);
      }
    }
  });

  test("REQ-012: [14] ungültige oder nicht vorhandene Seitenmarke: erste Seite mit denselben Filtern", async ({
    page,
  }) => {
    const user = await createUser();
    const tag = uniqueEmail("marke").split("@")[0];
    const ids = await insertAuditEntries(
      [0, 1, 2].map((i) => ({
        occurredAt: new Date(Date.UTC(2025, 5, 1, 0, 0, i)),
        actorId: user.id,
        actorLabel: user.email,
        objectLabel: `${tag}-${i}`,
      })),
    );
    await adminPage(page);
    const expected = [`${tag}-2`, `${tag}-1`, `${tag}-0`];
    for (const nach of ["abc", "-5", "99999999999", String(ids[0])]) {
      await openProtokoll(page, { benutzer: user.id, nach });
      expect((await protokollZeilen(page)).map(labelOf), `nach=${nach}`).toEqual(expected);
    }
  });

  test("REQ-012: [15] neue Einträge zwischen Seite 1 und 2: kein Eintrag doppelt, keiner fehlt", async ({
    page,
  }) => {
    const user = await createUser();
    const tag = uniqueEmail("neu").split("@")[0];
    const original: NewAuditRow[] = [];
    for (let i = 0; i < 60; i++) {
      original.push({
        occurredAt: new Date(Date.UTC(2025, 6, 1, 0, 0, i)),
        actorId: user.id,
        actorLabel: user.email,
        objectLabel: `${tag}-alt-${String(i).padStart(2, "0")}`,
      });
    }
    await insertAuditEntries(original);
    await adminPage(page);
    await openProtokoll(page, { benutzer: user.id });
    const first = await protokollZeilen(page);
    expect(first).toHaveLength(50);
    // Neue Einträge desselben Benutzers entstehen, während die erste Seite geöffnet ist
    await insertAuditEntries(
      Array.from({ length: 10 }, (_, i) => ({
        occurredAt: new Date(Date.UTC(2025, 7, 1, 0, 0, i)),
        actorId: user.id,
        actorLabel: user.email,
        objectLabel: `${tag}-neu-${i}`,
      })),
    );
    await page.getByRole("link", { name: "Ältere Einträge" }).click();
    const second = await protokollZeilen(page);
    const seen = [...first, ...second].map(labelOf);
    expect(new Set(seen).size).toBe(seen.length);
    for (const row of original) expect(seen).toContain(row.objectLabel);
  });

  test("REQ-012: [16] Bearbeiter und Lesen erhalten 'Keine Berechtigung' ohne Einträge, ohne Link im Kopf", async ({
    browser,
  }) => {
    for (const role of ["bearbeiter", "lesen"] as const) {
      const user = await createUser({ role });
      const context = await browser.newContext({ baseURL: BASE_URL });
      try {
        const page = await context.newPage();
        await loginToHome(page, user.email, user.password);
        await expect(page.getByRole("link", { name: "Protokoll" })).toHaveCount(0);
        await page.goto("/protokoll");
        await expect(page).toHaveURL(/\/keine-berechtigung$/);
        await expect(page.getByText(MELDUNG_KEINE_BERECHTIGUNG)).toBeVisible();
        expect(await protokollZeilen(page)).toEqual([]);
        await page.goto("/protokoll?benutzer=1&typ=user&nach=1");
        await expect(page).toHaveURL(/\/keine-berechtigung$/);
      } finally {
        await context.close();
      }
    }
  });

  test("REQ-012: [16] ohne Anmeldung führt /protokoll zur Anmeldung", async ({ page }) => {
    await page.goto("/protokoll");
    await expect(page).toHaveURL(/\/anmeldung$/);
  });

  test("REQ-012: ein Wert mit <script> erscheint als Text und wird nicht ausgeführt", async ({
    page,
  }) => {
    const user = await createUser();
    const payload = "<script>window.__xss = 1</script>";
    await insertAuditEntries([
      {
        occurredAt: new Date("2025-08-01T10:00:00Z"),
        actorId: user.id,
        actorLabel: user.email,
        objectType: "user",
        objectLabel: payload,
        changes: [{ feld: "Rolle", alt: payload, neu: '<img src=x onerror="window.__xss = 2">' }],
      },
    ]);
    await adminPage(page);
    await openProtokoll(page, { benutzer: user.id });
    await expect(page.getByText(payload).first()).toBeVisible();
    expect(
      await page.evaluate(() => (window as unknown as { __xss?: number }).__xss),
    ).toBeUndefined();
    expect(await page.locator("table script, table img").count()).toBe(0);
  });

  test("REQ-011: [2] ein POST an /protokoll ändert die Zahl der Einträge nicht", async ({
    page,
  }) => {
    const user = await createUser();
    await insertAuditEntries([
      { occurredAt: new Date("2025-09-01T10:00:00Z"), actorId: user.id, actorLabel: user.email },
    ]);
    await adminPage(page);
    const before = (await auditEntries()).length;
    const response = await page.request.post("/protokoll", {
      form: { id: "1", aktion: "loeschen", benutzer: String(user.id) },
    });
    expect(response.status()).toBeLessThan(500);
    const after = await auditEntries();
    expect(after).toHaveLength(before);
    expect(after.filter((e) => e.actor_id === user.id)).toHaveLength(1);
  });
});
