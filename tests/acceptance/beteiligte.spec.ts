import { expect, test } from "@playwright/test";
import { auditEntries, createUser, uniqueEmail } from "./support/db";
import {
  afterAction,
  bestaetigt,
  field,
  loginToHome,
  openProtokoll,
  protokollZeilen,
} from "./support/ui";

function anlegenForm(page: import("@playwright/test").Page) {
  return page.locator("form:has(button:text('Beteiligten anlegen'))");
}

test.describe("Beteiligte", () => {
  test("REQ-020: [1, 4, 7] REQ-021: [1] REQ-022: [1] Bearbeiter legt an, findet, ändert und löscht; der Admin sieht es im Protokoll", async ({
    page,
  }) => {
    const bearbeiter = await createUser({ role: "bearbeiter" });
    const name = `Muster ${uniqueEmail("p")} GmbH`;
    await loginToHome(page, bearbeiter.email, bearbeiter.password);
    await page.goto("/beteiligte");
    await page.waitForLoadState("networkidle");

    const form = anlegenForm(page);
    await field(form, "name").fill(name);
    await field(form, "art").selectOption("organisation");
    await field(form, "anschrift").fill("Weg 1\n12345 Ort");
    await field(form, "land").selectOption("AT");
    await afterAction(page, () => form.locator('button[type="submit"]').click());
    await expect(page).toHaveURL(/\/beteiligte\/\d+$/);
    await expect(page.getByRole("heading", { name })).toBeVisible();
    const id = Number(page.url().split("/").pop());

    // Suche ohne Beachtung der Groß-/Kleinschreibung, mit Hinweis ohne Treffer
    await page.goto("/beteiligte");
    await field(page, "suche").fill(name.toUpperCase());
    await page.getByRole("button", { name: "Suchen" }).click();
    await expect(page.getByRole("link", { name })).toBeVisible();
    await field(page, "suche").fill("gibt-es-nicht-xyz");
    await page.getByRole("button", { name: "Suchen" }).click();
    await expect(page.getByText("Keine Beteiligten gefunden.")).toBeVisible();

    // Ändern
    await page.goto(`/beteiligte/${id}`);
    await page.waitForLoadState("networkidle");
    const neu = `${name} AG`;
    await field(page, "name").fill(neu);
    await afterAction(page, () =>
      page.getByRole("button", { name: "Änderungen speichern" }).click(),
    );
    await expect(page.getByText("Gespeichert.")).toBeVisible();

    // Löschen
    await afterAction(page, () =>
      bestaetigt(page.locator("form:has(input[name=beteiligterId])").last()),
    );
    await expect(page).toHaveURL(/\/beteiligte$/);
    await expect(page.getByRole("link", { name: neu })).toHaveCount(0);

    const entries = await auditEntries({ objectType: "party", actorId: bearbeiter.id });
    const mine = entries.filter((e) => e.object_id === id);
    expect(mine.map((e) => [e.action, e.actor_id])).toEqual([
      ["created", bearbeiter.id],
      ["updated", bearbeiter.id],
      ["deleted", bearbeiter.id],
    ]);

    const admin = await createUser({ role: "admin" });
    await page.context().clearCookies();
    await loginToHome(page, admin.email, admin.password);
    await openProtokoll(page, { benutzer: bearbeiter.id, typ: "party" });
    const rows = (await protokollZeilen(page)).filter((r) => r[3] === "Beteiligter");
    expect(rows.map((r) => r[2])).toEqual(["gelöscht", "geändert", "angelegt"]);
  });

  test("REQ-020: [2, 3] ungültige Eingaben zeigen eine Meldung und speichern nichts", async ({
    page,
  }) => {
    const bearbeiter = await createUser({ role: "bearbeiter" });
    await loginToHome(page, bearbeiter.email, bearbeiter.password);
    await page.goto("/beteiligte");
    await page.waitForLoadState("networkidle");
    const form = anlegenForm(page);

    await afterAction(page, () => form.locator('button[type="submit"]').click());
    await expect(form.getByRole("alert")).toHaveText("Bitte einen Namen angeben.");

    await field(form, "name").fill("Ungültig AG");
    await field(form, "email").fill("keine-adresse");
    await afterAction(page, () => form.locator('button[type="submit"]').click());
    await expect(form.getByRole("alert")).toHaveText("Die E-Mail-Adresse ist ungültig.");
    await expect(page).toHaveURL(/\/beteiligte$/);
    await expect(page.getByRole("link", { name: "Ungültig AG" })).toHaveCount(0);
  });

  test("REQ-020: [6] REQ-021: [1] Lesen sieht und sucht Beteiligte, kann aber nichts ändern", async ({
    page,
  }) => {
    const bearbeiter = await createUser({ role: "bearbeiter" });
    const name = `Lesbar ${uniqueEmail("p")} GmbH`;
    await loginToHome(page, bearbeiter.email, bearbeiter.password);
    await page.goto("/beteiligte");
    await page.waitForLoadState("networkidle");
    const form = anlegenForm(page);
    await field(form, "name").fill(name);
    await afterAction(page, () => form.locator('button[type="submit"]').click());
    await expect(page).toHaveURL(/\/beteiligte\/\d+$/);
    const detailUrl = page.url();
    await page.context().clearCookies();

    const lesen = await createUser({ role: "lesen" });
    await loginToHome(page, lesen.email, lesen.password);
    await page.goto("/beteiligte");
    await expect(page.getByRole("link", { name })).toBeVisible();
    await expect(page.getByRole("button", { name: "Beteiligten anlegen" })).toHaveCount(0);
    await page.goto(detailUrl);
    await expect(page.getByRole("heading", { name })).toBeVisible();
    await expect(page.getByRole("button", { name: "Beteiligten löschen" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Änderungen speichern" })).toHaveCount(0);
  });
});
