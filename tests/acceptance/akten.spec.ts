import { expect, test } from "@playwright/test";
import { createUser, seedCases, uniqueEmail } from "./support/db";
import { afterAction, bestaetigt, field, loginToHome, reiter } from "./support/ui";

function anlegenForm(page: import("@playwright/test").Page) {
  return page.locator("form:has(button:text('Akte anlegen'))");
}

test.describe("Akten", () => {
  test("REQ-030: [1, 6] REQ-031: [1, 2] REQ-034: [1, 2, 3] Bearbeiter legt an, ändert den Status, findet und filtert; Lesen sieht nur", async ({
    page,
  }) => {
    const bearbeiter = await createUser({ role: "bearbeiter" });
    const titel = `Verfahren ${uniqueEmail("a")}`;
    await loginToHome(page, bearbeiter.email, bearbeiter.password);
    await page.goto("/akten");
    await page.waitForLoadState("networkidle");

    const form = anlegenForm(page);
    await field(form, "typ").selectOption("trademark");
    await field(form, "titel").fill(titel);
    await field(form, "land").selectOption("AT");
    await field(form, "anmeldedatum").fill("01.02.2026");
    await afterAction(page, () => form.locator('button[type="submit"]').click());
    await expect(page).toHaveURL(/\/akten\/\d+$/);
    await expect(page.getByRole("heading", { name: new RegExp(titel) })).toBeVisible();
    await expect(page.locator(".seitenkopf")).toContainText("in Vorbereitung seit");
    const detailUrl = page.url();

    // Status ändern, Erloschen ist danach nicht mehr auf angemeldet setzbar
    await page.waitForLoadState("networkidle");
    const statusForm = page.locator("form:has(button:text('Status ändern'))");
    await field(statusForm, "status").selectOption("lapsed");
    await field(statusForm, "statusdatum").fill("05.03.2026");
    await afterAction(page, () => statusForm.locator('button[type="submit"]').click());
    await expect(page.locator(".seitenkopf")).toContainText("erloschen seit 05.03.2026");
    await field(statusForm, "status").selectOption("filed");
    await afterAction(page, () => statusForm.locator('button[type="submit"]').click());
    await expect(statusForm.getByRole("alert")).toHaveText(
      "Eine erloschene Akte kann nicht wieder auf „angemeldet“ gesetzt werden.",
    );

    // Suchen und filtern, mit Hinweis ohne Treffer
    await page.goto("/akten");
    const suche = page.getByRole("search");
    await field(suche, "suche").fill(titel.toUpperCase());
    await field(suche, "typ").selectOption("trademark");
    await page.getByRole("button", { name: "Suchen" }).click();
    await expect(
      page.getByRole("row", { name: new RegExp(`${titel}.*Marke.*Österreich.*erloschen`) }),
    ).toBeVisible();
    await field(suche, "typ").selectOption("patent");
    await page.getByRole("button", { name: "Suchen" }).click();
    await expect(page.getByText("Keine Akten gefunden.")).toBeVisible();

    // Lesen sieht, ändert nichts
    await page.context().clearCookies();
    const lesen = await createUser({ role: "lesen" });
    await loginToHome(page, lesen.email, lesen.password);
    await page.goto(detailUrl);
    await expect(page.getByRole("heading", { name: new RegExp(titel) })).toBeVisible();
    await expect(page.getByRole("button", { name: "Status ändern" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Änderungen speichern" })).toHaveCount(0);
    await page.goto("/akten");
    await expect(page.getByRole("button", { name: "Akte anlegen" })).toHaveCount(0);
  });

  test("REQ-035: [1, 2, 3, 4] Akte beim Europäischen Patentamt anlegen, anzeigen und filtern", async ({
    page,
  }) => {
    const bearbeiter = await createUser({ role: "bearbeiter" });
    const titel = `Europa ${uniqueEmail("e")}`;
    await loginToHome(page, bearbeiter.email, bearbeiter.password);
    await page.goto("/akten");
    await page.waitForLoadState("networkidle");
    const form = anlegenForm(page);
    await expect(form.locator('[name="land"] optgroup').first()).toHaveAttribute("label", "Ämter");
    await field(form, "titel").fill(titel);
    await field(form, "land").selectOption("EP");
    await afterAction(page, () => form.locator('button[type="submit"]').click());
    await expect(page).toHaveURL(/\/akten\/\d+$/);
    await expect(page.locator(".seitenkopf")).toContainText("Europäisches Patentamt");

    await page.goto("/akten?land=EP");
    await expect(
      page.getByRole("row", { name: new RegExp(`${titel}.*Europäisches Patentamt`) }),
    ).toBeVisible();
    await page.goto("/akten?land=WO");
    await expect(page.getByRole("row", { name: new RegExp(titel) })).toHaveCount(0);
  });

  test("REQ-030: [2, 3] ungültige Eingaben zeigen eine Meldung und speichern nichts", async ({
    page,
  }) => {
    const bearbeiter = await createUser({ role: "bearbeiter" });
    await loginToHome(page, bearbeiter.email, bearbeiter.password);
    await page.goto("/akten");
    await page.waitForLoadState("networkidle");
    const form = anlegenForm(page);
    const vorher = await page.getByRole("link", { name: /^\d{4}-\d{4}$/ }).count();

    await afterAction(page, () => form.locator('button[type="submit"]').click());
    await expect(form.getByRole("alert")).toHaveText("Bitte einen Titel angeben.");

    await field(form, "titel").fill("Ungültige Akte");
    await field(form, "anmeldedatum").fill("10.03.2026");
    await field(form, "veroeffentlichungsdatum").fill("09.03.2026");
    await afterAction(page, () => form.locator('button[type="submit"]').click());
    await expect(form.getByRole("alert")).toHaveText(
      "Das Veröffentlichungsdatum darf nicht vor dem Anmeldedatum liegen.",
    );
    await expect(page).toHaveURL(/\/akten$/);
    await expect(page.getByRole("link", { name: /^\d{4}-\d{4}$/ })).toHaveCount(vorher);
  });

  test("REQ-132: [1, 2, 3] REQ-131: [2] Fehler stehen am Feld, Eingaben bleiben, Fokus auf dem ersten Fehlerfeld", async ({
    page,
  }) => {
    const bearbeiter = await createUser({ role: "bearbeiter" });
    await loginToHome(page, bearbeiter.email, bearbeiter.password);
    await page.goto("/akten");
    await page.waitForLoadState("networkidle");
    const form = anlegenForm(page);

    await field(form, "aktenzeichen").fill("EP 123");
    await field(form, "anmeldedatum").fill("31.02.2026");
    await afterAction(page, () => form.locator('button[type="submit"]').click());

    const titel = field(form, "titel");
    await expect(titel).toHaveAttribute("aria-invalid", "true");
    await expect(titel).toBeFocused();
    await expect(
      form.getByRole("alert").filter({ hasText: "Bitte einen Titel angeben." }),
    ).toBeVisible();
    await expect(field(form, "anmeldedatum")).toHaveAttribute("aria-invalid", "true");
    await expect(field(form, "aktenzeichen")).toHaveValue("EP 123");
    await expect(field(form, "anmeldedatum")).toHaveValue("31.02.2026");
    const beschreibung = await titel.getAttribute("aria-describedby");
    await expect(page.locator(`#${beschreibung}`)).toHaveText("Bitte einen Titel angeben.");
  });

  test("REQ-134: [1, 2] Liste ist seitenweise (50), Navigation und Sortierung behalten die Suche", async ({
    page,
  }) => {
    const lesen = await createUser({ role: "lesen" });
    const token = `Seite${uniqueEmail("s").replace(/\W/g, "")}`;
    await seedCases(token, 55);
    await loginToHome(page, lesen.email, lesen.password);
    await page.goto(`/akten?suche=${token}`);

    await expect(page.locator("tbody tr")).toHaveCount(50);
    await expect(page.getByText("1–50 von 55")).toBeVisible();
    await page.getByRole("link", { name: "Weiter" }).click();
    await expect(page).toHaveURL(/seite=2/);
    await expect(page.locator("tbody tr")).toHaveCount(5);
    await expect(page.getByText("51–55 von 55")).toBeVisible();

    await page.getByRole("link", { name: /^Titel/ }).click();
    await expect(page).toHaveURL(/sortierung=titel/);
    await expect(page).not.toHaveURL(/seite=/);
    await expect(page.locator("th[aria-sort=ascending]")).toHaveText(/Titel/);
    await expect(page.locator("tbody tr").first()).toContainText(`${token} 001`);

    // ungültige Seite fällt auf Seite 1 zurück
    await page.goto(`/akten?suche=${token}&seite=999&sortierung=gibtsnicht`);
    await expect(page.getByText("1–50 von 55")).toBeVisible();
  });

  test("REQ-032: [1, 3] REQ-023: [1, 2] Anmelder verknüpfen, anmelden; verknüpfter Beteiligter ist geschützt und zeigt seine Akten", async ({
    page,
  }) => {
    const bearbeiter = await createUser({ role: "bearbeiter" });
    const titel = `Verknüpft ${uniqueEmail("a")}`;
    const name = `Anmelder ${uniqueEmail("p")} GmbH`;
    await loginToHome(page, bearbeiter.email, bearbeiter.password);

    await page.goto("/beteiligte");
    await page.waitForLoadState("networkidle");
    const pForm = page.locator("form:has(button:text('Beteiligten anlegen'))");
    await field(pForm, "name").fill(name);
    await afterAction(page, () => pForm.locator('button[type="submit"]').click());
    await expect(page).toHaveURL(/\/beteiligte\/\d+$/);
    const parteiUrl = page.url();

    await page.goto("/akten");
    await page.waitForLoadState("networkidle");
    const aForm = anlegenForm(page);
    await field(aForm, "titel").fill(titel);
    await afterAction(page, () => aForm.locator('button[type="submit"]').click());
    await expect(page).toHaveURL(/\/akten\/\d+$/);
    await page.waitForLoadState("networkidle");

    // Ohne Anmelder ist „angemeldet“ verweigert
    const statusForm = page.locator("form:has(button:text('Status ändern'))");
    await field(statusForm, "status").selectOption("filed");
    await afterAction(page, () => statusForm.locator('button[type="submit"]').click());
    await expect(statusForm.getByRole("alert")).toHaveText(
      "Ohne Anmelder kann die Akte nicht auf „angemeldet“ gesetzt werden.",
    );
    // REQ-031 [7]: Regel vorab als Hinweis, Eingaben bleiben nach dem Fehler erhalten
    await expect(statusForm.getByText("setzt mindestens einen Beteiligten")).toBeVisible();
    await expect(field(statusForm, "status")).toHaveValue("filed");

    await reiter(page, "Beteiligte");
    const vForm = page.locator("form:has(button:text('Beteiligten hinzufügen'))");
    await field(vForm, "beteiligterId").selectOption({ label: name });
    await field(vForm, "rolle").selectOption("applicant");
    await afterAction(page, () => vForm.locator('button[type="submit"]').click());
    await expect(page.getByRole("listitem").filter({ hasText: name })).toContainText("Anmelder");
    await reiter(page, "Übersicht");
    await field(statusForm, "status").selectOption("filed");
    await afterAction(page, () => statusForm.locator('button[type="submit"]').click());
    await expect(page.locator(".seitenkopf")).toContainText("angemeldet seit");

    // Beteiligter zeigt die Akte und lässt sich nicht löschen
    await page.goto(parteiUrl);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("link", { name: new RegExp(titel) })).toBeVisible();
    await afterAction(page, () =>
      bestaetigt(page.locator("form:has(input[name=beteiligterId])").last()),
    );
    await expect(page.locator("form [role=alert]")).toContainText("mit Akten verknüpft");
    await expect(page).toHaveURL(parteiUrl);
  });

  test("REQ-033: [1, 2, 4] REQ-137: [1] Akten zur Familie zusammenfassen, doppelte Zuordnung ablehnen, nach Rückfrage entfernen", async ({
    page,
  }) => {
    const bearbeiter = await createUser({ role: "bearbeiter" });
    await loginToHome(page, bearbeiter.email, bearbeiter.password);
    const nummern: string[] = [];
    const urls: string[] = [];
    for (const titel of ["Erste", "Zweite", "Dritte"]) {
      await page.goto("/akten");
      await page.waitForLoadState("networkidle");
      const form = anlegenForm(page);
      await field(form, "titel").fill(`Familie ${titel} ${uniqueEmail("f")}`);
      await afterAction(page, () => form.locator('button[type="submit"]').click());
      await expect(page).toHaveURL(/\/akten\/\d+$/);
      urls.push(page.url());
      const h1 = (await page.getByRole("heading", { level: 1 }).innerText()).trim();
      nummern.push(h1.split(" ")[0] as string);
    }

    const famForm = () => page.locator("form:has(button:text('Zur Familie hinzufügen'))");
    await page.goto(`${urls[0]}?bereich=familie`);
    await page.waitForLoadState("networkidle");
    await field(famForm(), "nummer").fill(nummern[1] as string);
    await afterAction(page, () => famForm().locator('button[type="submit"]').click());
    await expect(page.getByRole("link", { name: new RegExp(`^${nummern[1]}`) })).toBeVisible();

    // Eine Akte, die schon in einer Familie ist, lässt sich nicht in eine andere ziehen
    await page.goto(`${urls[2]}?bereich=familie`);
    await page.waitForLoadState("networkidle");
    await field(famForm(), "nummer").fill(nummern[0] as string);
    await afterAction(page, () => famForm().locator('button[type="submit"]').click());
    await expect(famForm().getByRole("alert")).toContainText("anderen Familie");

    // Die dritte Akte kommt über die erste in die Familie und ist in jeder Akte sichtbar
    await page.goto(`${urls[0]}?bereich=familie`);
    await page.waitForLoadState("networkidle");
    await field(famForm(), "nummer").fill(nummern[2] as string);
    await afterAction(page, () => famForm().locator('button[type="submit"]').click());
    await page.goto(`${urls[1]}?bereich=familie`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("link", { name: new RegExp(`^${nummern[2]}`) })).toBeVisible();

    // Entfernen erst nach Rückfrage (REQ-137)
    const label = "Diese Akte aus der Familie entfernen";
    await page.getByRole("button", { name: label }).click();
    await afterAction(page, () =>
      page.getByRole("group", { name: label }).getByRole("button", { name: "Bestätigen" }).click(),
    );
    await expect(page.getByText("Die Akte gehört keiner Familie an.")).toBeVisible();
  });
});
