import { expect, test } from "@playwright/test";
import { createUser, uniqueEmail } from "./support/db";
import { afterAction, bestaetigt, field, loginToHome, reiter } from "./support/ui";

test.describe("Fristen und Jahresgebühren", () => {
  test("REQ-040: [1, 5, 9, 10, 11, 12, 13] REQ-041: [1, 5, 6] Frist erfassen, Fehler je Feld mit erhaltenen Eingaben, Jahresgebühr, erledigen", async ({
    page,
  }) => {
    const bearbeiter = await createUser({ role: "bearbeiter" });
    await loginToHome(page, bearbeiter.email, bearbeiter.password);
    await page.goto("/akten");
    await page.waitForLoadState("networkidle");
    const aForm = page.locator("form:has(button:text('Akte anlegen'))");
    await field(aForm, "titel").fill(`Fristen ${uniqueEmail("f")}`);
    await afterAction(page, () => aForm.locator('button[type="submit"]').click());
    await expect(page).toHaveURL(/\/akten\/\d+$/);
    await reiter(page, "Fristen");

    const form = page.locator("form:has(button:text('Frist anlegen'))");
    await expect(field(form, "faelligkeit")).toHaveAttribute("placeholder", "TT.MM.JJJJ");

    // Fehler stehen beim Feld, die übrigen Eingaben bleiben erhalten
    await field(form, "beschreibung").fill("Erwiderung auf Bescheid");
    await afterAction(page, () => form.locator('button[type="submit"]').click());
    await expect(form.locator('.feld:has([name="faelligkeit"]) .feld-fehler')).toHaveText(
      "Bitte ein Fälligkeitsdatum angeben.",
    );
    await expect(field(form, "beschreibung")).toHaveValue("Erwiderung auf Bescheid");

    await field(form, "faelligkeit").fill("2026-05-04");
    await afterAction(page, () => form.locator('button[type="submit"]').click());
    await expect(page.getByText("Frist gespeichert.")).toBeVisible();
    await expect(
      page.getByRole("row", { name: /04\.05\.2026.* Erwiderung Erwiderung auf Bescheid offen/ }),
    ).toBeVisible();

    // REQ-040 [12, 13]: Tippfehler im Jahr führt zur Rückfrage, erneutes Absenden speichert
    await field(form, "faelligkeit").fill("01.03.2062");
    await afterAction(page, () => form.locator('button[type="submit"]').click());
    await expect(form.locator('.feld:has([name="faelligkeit"]) .feld-fehler')).toContainText(
      "mehr als 10 Jahre in der Zukunft",
    );
    await expect(field(form, "faelligkeit")).toHaveValue("01.03.2062");
    await afterAction(page, () => form.locator('button[type="submit"]').click());
    await expect(page.getByRole("row", { name: /01\.03\.2062/ })).toBeVisible();

    // Jahresgebühr: Fehler je Feld, dann speichern, dann dasselbe Gebührenjahr erneut
    await field(form, "art").selectOption("annual_fee");
    await field(form, "faelligkeit").fill("2026-06-30");
    await field(form, "gebuehrenjahr").fill("3");
    await field(form, "betrag").fill("-5");
    await afterAction(page, () => form.locator('button[type="submit"]').click());
    await expect(form.locator('.feld:has([name="betrag"]) .feld-fehler')).toHaveText(
      "Der Betrag darf nicht negativ sein.",
    );
    await expect(field(form, "gebuehrenjahr")).toHaveValue("3");
    await expect(field(form, "faelligkeit")).toHaveValue("30.06.2026");

    await field(form, "betrag").fill("120,50");
    await afterAction(page, () => form.locator('button[type="submit"]').click());
    await expect(page.getByText(/Gebührenjahr 3, 120,50\s€/)).toBeVisible();

    await field(form, "art").selectOption("annual_fee");
    await field(form, "faelligkeit").fill("2027-06-30");
    await field(form, "gebuehrenjahr").fill("3");
    await field(form, "betrag").fill("130");
    await afterAction(page, () => form.locator('button[type="submit"]').click());
    await expect(form.locator('.feld:has([name="gebuehrenjahr"]) .feld-fehler')).toHaveText(
      "Für diese Akte ist dieses Gebührenjahr bereits erfasst.",
    );

    // Erledigen
    // REQ-137: Abbrechen ändert nichts, Bestätigen erledigt die Frist
    const erledigen = page.locator("form:has(input[name=fristId])").first();
    await erledigen.getByRole("button", { name: "Als erledigt markieren" }).click();
    await erledigen.getByRole("button", { name: "Abbrechen" }).click();
    await expect(erledigen.getByRole("button", { name: "Als erledigt markieren" })).toBeVisible();
    await expect(page.getByText(/erledigt am \d{2}\.\d{2}\.\d{4} von /)).toHaveCount(0);
    await afterAction(page, () => bestaetigt(erledigen));
    await expect(page.getByText(/erledigt am \d{2}\.\d{2}\.\d{4} von /)).toBeVisible();
  });
});

test("REQ-042: [1, 2, 3] REQ-043: [1] REQ-138: [7] überfällige Frist in Liste, an der Akte und als Zahl auf der Startseite", async ({
  page,
}) => {
  const bearbeiter = await createUser({ role: "bearbeiter" });
  await loginToHome(page, bearbeiter.email, bearbeiter.password);
  await page.goto("/akten");
  await page.waitForLoadState("networkidle");
  const titel = `Fällig ${uniqueEmail("d")}`;
  const aForm = page.locator("form:has(button:text('Akte anlegen'))");
  await field(aForm, "titel").fill(titel);
  await afterAction(page, () => aForm.locator('button[type="submit"]').click());
  await expect(page).toHaveURL(/\/akten\/\d+$/);
  await reiter(page, "Fristen");
  const form = page.locator("form:has(button:text('Frist anlegen'))");
  await field(form, "faelligkeit").fill("2020-01-15");
  await field(form, "beschreibung").fill("Längst fällig");
  await afterAction(page, () => form.locator('button[type="submit"]').click());
  await expect(page.getByRole("row", { name: /15\.01\.2020/ })).toContainText("überfällig");

  await page.goto("/fristen");
  await field(page, "akte").fill(titel);
  await page.getByRole("button", { name: "Filtern" }).click();
  const zeile = page.getByRole("row", { name: /15\.01\.2020/ });
  await expect(zeile).toContainText("überfällig");
  await expect(zeile).toContainText("Längst fällig");
  // REQ-138 [7]: die Akte öffnet sich im Reiter Fristen
  await zeile.getByRole("link", { name: titel }).click();
  await expect(page).toHaveURL(/\/akten\/\d+\?bereich=fristen$/);
  await expect(page.getByRole("row", { name: /15\.01\.2020/ })).toContainText("Längst fällig");
  await page.goto("/fristen");
  await field(page, "akte").fill("gibt-es-nicht-xyz");
  await page.getByRole("button", { name: "Filtern" }).click();
  await expect(page.getByText("Keine Fristen gefunden.")).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("link", { name: /^\d+ überfällig$/ })).toBeVisible();
  await expect(
    page.getByRole("link", { name: /^\d+ in den nächsten 14 Tagen fällig$/ }),
  ).toBeVisible();
});

test("REQ-042: [7] REQ-043: [3, 4] REQ-139: [1, 2, 3] Startseite mit Kennzahlen, nächsten Fristen und Schnellaktionen, Erledigen in der Fälligkeitsliste", async ({
  page,
}) => {
  const bearbeiter = await createUser({ role: "bearbeiter" });
  await loginToHome(page, bearbeiter.email, bearbeiter.password);
  await expect(page.getByRole("link", { name: "Neuen Beteiligten anlegen" })).toBeVisible();
  await page.getByRole("link", { name: "Neue Akte anlegen" }).click();
  await expect(page).toHaveURL(/\/akten#neu$/);
  await page.waitForLoadState("networkidle");
  const titel = `Start ${uniqueEmail("s")}`;
  const aForm = page.locator("form:has(button:text('Akte anlegen'))");
  await field(aForm, "titel").fill(titel);
  await afterAction(page, () => aForm.locator('button[type="submit"]').click());
  await expect(page).toHaveURL(/\/akten\/\d+$/);
  await reiter(page, "Fristen");
  const form = page.locator("form:has(button:text('Frist anlegen'))");
  await field(form, "faelligkeit").fill("03.01.2000");
  await field(form, "beschreibung").fill("Uralt");
  await afterAction(page, () => form.locator('button[type="submit"]').click());
  await expect(page.getByText("Frist gespeichert.")).toBeVisible();

  // Kennzahlen und nächste Fristen mit Verweis auf den Reiter Fristen der Akte
  await page.goto("/");
  const zahlen = page.getByRole("region", { name: "Fristen in Zahlen" });
  await expect(zahlen.getByRole("link", { name: /^\d+ überfällig$/ })).toBeVisible();
  await expect(
    zahlen.getByRole("link", { name: /^\d+ in den nächsten 14 Tagen fällig$/ }),
  ).toBeVisible();
  await expect(
    zahlen.getByRole("link", { name: /^\d+ offen in den nächsten 90 Tagen$/ }),
  ).toBeVisible();
  const eintrag = page
    .getByRole("region", { name: "Nächste Fristen" })
    .getByRole("listitem")
    .filter({ hasText: titel });
  await expect(eintrag).toContainText("03.01.2000");
  await expect(eintrag).toContainText("überfällig");
  await eintrag.getByRole("link").click();
  await expect(page).toHaveURL(/\/akten\/\d+\?bereich=fristen$/);

  // Aktensuche auf der Startseite
  await page.goto("/");
  const suche = page.getByRole("search", { name: "Akten" });
  await field(suche, "suche").fill(titel);
  await suche.getByRole("button", { name: "Suchen" }).click();
  await expect(page).toHaveURL(/\/akten\?suche=/);
  await expect(page.getByRole("row", { name: new RegExp(titel) })).toBeVisible();

  // Erledigen direkt in der Fälligkeitsliste, nach Rückfrage
  await page.goto(`/fristen?akte=${encodeURIComponent(titel)}`);
  await page.waitForLoadState("networkidle");
  const zeile = page.getByRole("row", { name: /03\.01\.2000/ });
  await expect(zeile).toContainText("Uralt");
  await afterAction(page, () => bestaetigt(zeile.locator("form")));
  await expect(page.getByText("Keine Fristen gefunden.")).toBeVisible();

  // Lesen: keine Schnellaktionen, kein Erledigen
  await page.context().clearCookies();
  const lesen = await createUser({ role: "lesen" });
  await loginToHome(page, lesen.email, lesen.password);
  await expect(page.getByRole("search", { name: "Akten" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Neue Akte anlegen" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Neuen Beteiligten anlegen" })).toHaveCount(0);
  await page.goto("/fristen");
  await expect(page.getByRole("button", { name: "Als erledigt markieren" })).toHaveCount(0);
});

test("REQ-044: [1, 2, 6, 7, 9] Frist mit Grund stornieren: Pflichtgrund, Abbrechen ändert nichts, danach nicht mehr fällig", async ({
  page,
}) => {
  const bearbeiter = await createUser({ role: "bearbeiter" });
  await loginToHome(page, bearbeiter.email, bearbeiter.password);
  await page.goto("/akten");
  await page.waitForLoadState("networkidle");
  const titel = `Storno ${uniqueEmail("x")}`;
  const aForm = page.locator("form:has(button:text('Akte anlegen'))");
  await field(aForm, "titel").fill(titel);
  await afterAction(page, () => aForm.locator('button[type="submit"]').click());
  await expect(page).toHaveURL(/\/akten\/\d+$/);
  await reiter(page, "Fristen");
  const form = page.locator("form:has(button:text('Frist anlegen'))");
  await field(form, "faelligkeit").fill("02.01.2001");
  await field(form, "beschreibung").fill("Falsch erfasst");
  await afterAction(page, () => form.locator('button[type="submit"]').click());
  const zeile = page.getByRole("row", { name: /02\.01\.2001/ });
  await expect(zeile).toContainText("offen");

  // Abbrechen ändert nichts
  await zeile.getByRole("button", { name: "Stornieren" }).click();
  await zeile.getByRole("button", { name: "Abbrechen" }).click();
  await expect(zeile.getByRole("button", { name: "Stornieren" })).toBeVisible();

  // Ohne Grund abgelehnt, Fehler am Feld
  await zeile.getByRole("button", { name: "Stornieren" }).click();
  await afterAction(page, () =>
    zeile.getByRole("button", { name: "Stornieren bestätigen" }).click(),
  );
  await expect(zeile.locator('.feld:has([name="grund"]) .feld-fehler')).toHaveText(
    "Bitte einen Grund für das Stornieren angeben.",
  );
  await field(zeile, "grund").fill("Datum war ein Tippfehler");
  await afterAction(page, () =>
    zeile.getByRole("button", { name: "Stornieren bestätigen" }).click(),
  );
  await expect(zeile).toContainText(
    /storniert am \d{2}\.\d{2}\.\d{4} von .+: Datum war ein Tippfehler/,
  );
  await expect(zeile.getByRole("button")).toHaveCount(0);

  await page.goto(`/fristen?akte=${encodeURIComponent(titel)}`);
  await expect(page.getByText("Keine Fristen gefunden.")).toBeVisible();
});
