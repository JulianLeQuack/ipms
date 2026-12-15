import { expect, test } from "@playwright/test";
import { createUser, uniqueEmail } from "./support/db";
import { afterAction, field, loginToHome } from "./support/ui";

test("REQ-050: [1, 2, 3, 6] REQ-051: [1, 2, 4] REQ-052: [1] Dokument hochladen, Fehler je Feld, herunterladen, löschen", async ({
  page,
  browser,
}) => {
  const bearbeiter = await createUser({ role: "bearbeiter" });
  await loginToHome(page, bearbeiter.email, bearbeiter.password);
  await page.goto("/akten");
  await page.waitForLoadState("networkidle");
  const aForm = page.locator("form:has(button:text('Akte anlegen'))");
  await field(aForm, "titel").fill(`Dokumente ${uniqueEmail("d")}`);
  await afterAction(page, () => aForm.locator('button[type="submit"]').click());
  await expect(page).toHaveURL(/\/akten\/\d+$/);
  await page.waitForLoadState("networkidle");

  const form = page.locator("form:has(button:text('Dokument hochladen'))");
  const absenden = () => afterAction(page, () => form.locator('button[type="submit"]').click());

  // Fehler stehen beim Feld, Titel und Kategorie bleiben erhalten
  await field(form, "kategorie").selectOption("correspondence");
  await field(form, "titel").fill("Schreiben ans Amt");
  await field(form, "datei").setInputFiles({
    name: "programm.exe",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("MZ"),
  });
  await absenden();
  await expect(form.locator('.feld:has([name="datei"]) .feld-fehler')).toContainText(
    "Dateityp ist nicht erlaubt",
  );
  await expect(field(form, "titel")).toHaveValue("Schreiben ans Amt");
  await expect(field(form, "kategorie")).toHaveValue("correspondence");

  await field(form, "titel").fill("");
  await field(form, "datei").setInputFiles({
    name: "a.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.7"),
  });
  await absenden();
  await expect(form.locator('.feld:has([name="titel"]) .feld-fehler')).toHaveText(
    "Bitte einen Titel angeben.",
  );

  // Über 25 MB wird schon im Formular abgelehnt
  await field(form, "datei").setInputFiles({
    name: "gross.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.alloc(25 * 1024 * 1024 + 1),
  });
  await expect(form.locator('.feld:has([name="datei"]) .feld-fehler')).toHaveText(
    "Die Datei ist größer als 25 MB.",
  );

  // Eine Datei über dem Standardlimit des Proxys (10 MB) kommt vollständig an
  const inhalt = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(12 * 1024 * 1024, 65)]);
  await field(form, "titel").fill("Anmeldung groß");
  await field(form, "datei").setInputFiles({
    name: "Anmeldung ä.pdf",
    mimeType: "application/pdf",
    buffer: inhalt,
  });
  await absenden();
  await expect(page.getByText("Dokument gespeichert.")).toBeVisible();
  const eintrag = page.getByRole("listitem").filter({ hasText: "Anmeldung groß" });
  await expect(eintrag).toContainText("Korrespondenz");
  await expect(eintrag).toContainText("12 MB");

  // Herunterladen: Originalname, nur als Anhang, vollständig
  const href = await eintrag.getByRole("link", { name: "Anmeldung ä.pdf" }).getAttribute("href");
  const antwort = await page.request.get(href ?? "");
  expect(antwort.status()).toBe(200);
  expect(antwort.headers()["content-disposition"]).toContain("attachment");
  expect(antwort.headers()["content-disposition"]).toContain(
    "filename*=UTF-8''Anmeldung%20%C3%A4.pdf",
  );
  expect(antwort.headers()["x-content-type-options"]).toBe("nosniff");
  expect((await antwort.body()).equals(inhalt)).toBe(true);

  // Ohne Anmeldung abgelehnt, unbekanntes Dokument mit verständlicher Meldung
  const anonym = await browser.newContext();
  const ohne = await anonym.request.get(new URL(href ?? "", page.url()).toString());
  expect(ohne.status()).toBe(401);
  await anonym.close();
  const fehlt = await page.request.get("/api/dokumente/999999");
  expect(fehlt.status()).toBe(404);
  expect(await fehlt.json()).toEqual({ fehler: "Dokument nicht gefunden." });

  // Löschen
  await afterAction(page, () => eintrag.getByRole("button", { name: "Dokument löschen" }).click());
  await expect(page.getByText("Keine Dokumente vorhanden.")).toBeVisible();
});
