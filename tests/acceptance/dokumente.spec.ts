import { expect, test } from "@playwright/test";
import { createUser, uniqueEmail } from "./support/db";
import { afterAction, field, loginToHome } from "./support/ui";

test("REQ-050: [1, 2, 3, 6, 10, 11] REQ-051: [1, 2, 4] REQ-052: [1] Dokument hochladen, Fehler je Feld, herunterladen, löschen", async ({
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
  // REQ-050: [10] leerer Titel wird aus dem Dateinamen vorbelegt, ein eingegebener bleibt
  await expect(field(form, "titel")).toHaveValue("a");
  await field(form, "datei").setInputFiles({
    name: "b.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.7"),
  });
  await expect(field(form, "titel")).toHaveValue("a");
  await field(form, "titel").fill("");
  await absenden();
  // REQ-050: [11] Hinweis, die Datei erneut zu wählen
  await expect(form.getByText("bitte die Datei erneut wählen")).toBeVisible();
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

test("REQ-053: [1, 2, 3, 4, 5, 6] Dokumente im Browser ansehen, Word nur als Download", async ({
  page,
  browser,
}) => {
  const bearbeiter = await createUser({ role: "bearbeiter" });
  await loginToHome(page, bearbeiter.email, bearbeiter.password);
  await page.goto("/akten");
  await page.waitForLoadState("networkidle");
  const aForm = page.locator("form:has(button:text('Akte anlegen'))");
  await field(aForm, "titel").fill(`Ansicht ${uniqueEmail("v")}`);
  await afterAction(page, () => aForm.locator('button[type="submit"]').click());
  await expect(page).toHaveURL(/\/akten\/\d+$/);
  await page.waitForLoadState("networkidle");
  const akteUrl = page.url();

  const form = page.locator("form:has(button:text('Dokument hochladen'))");
  const hochladen = async (titel: string, name: string, mimeType: string, buffer: Buffer) => {
    await field(form, "kategorie").selectOption("other");
    await field(form, "titel").fill(titel);
    await field(form, "datei").setInputFiles({ name, mimeType, buffer });
    await afterAction(page, () => form.locator('button[type="submit"]').click());
    await expect(page.getByText("Dokument gespeichert.")).toBeVisible();
  };
  await hochladen(
    "Notiz",
    "notiz.txt",
    "text/plain",
    Buffer.from("<script>alert(1)</script> Hallo"),
  );
  await hochladen("Skizze", "skizze.pdf", "application/pdf", Buffer.from("%PDF-1.4 Test"));
  await hochladen("Brief", "brief.docx", "application/octet-stream", Buffer.from("PK\x03\x04x"));

  // Word: nur Download, kein Ansehen (Kriterium 2); Ansicht per Adresse wird abgewiesen (5)
  const word = page.getByRole("listitem").filter({ hasText: "Brief" });
  await expect(word.getByRole("link", { name: "Ansehen" })).toHaveCount(0);
  const wordId = (await word.getByRole("link", { name: "brief.docx" }).getAttribute("href"))
    ?.split("/")
    .pop();
  const abgelehnt = await page.request.get(`/api/dokumente/${wordId}/ansicht`);
  expect(abgelehnt.status()).toBe(415);
  await page.goto(`/dokumente/${wordId}`);
  await expect(page.getByText("nicht im Browser angezeigt")).toBeVisible();
  await page.goto(akteUrl);

  // Text: Inhalt als Text, Skript wird nicht ausgeführt (1, 6)
  await page
    .getByRole("listitem")
    .filter({ hasText: "Notiz" })
    .getByRole("link", { name: "Ansehen" })
    .click();
  await expect(page.locator("pre")).toContainText("<script>alert(1)</script> Hallo");
  await expect(page.getByRole("link", { name: "Herunterladen" })).toBeVisible();

  // PDF: eingebettet, inline mit sicheren Headern (1, 6)
  await page.goto(akteUrl);
  await page
    .getByRole("listitem")
    .filter({ hasText: "Skizze" })
    .getByRole("link", { name: "Ansehen" })
    .click();
  const rahmen = page.locator("iframe");
  await expect(rahmen).toBeVisible();
  const src = (await rahmen.getAttribute("src")) ?? "";
  const inline = await page.request.get(src);
  expect(inline.status()).toBe(200);
  expect(inline.headers()["content-disposition"]).toBe("inline");
  expect(inline.headers()["x-content-type-options"]).toBe("nosniff");
  expect(inline.headers()["content-type"]).toBe("application/pdf");
  expect(inline.headers()["content-security-policy"]).toContain("default-src 'none'");
  expect(inline.headers()["x-frame-options"]).toBe("SAMEORIGIN");

  // Ohne Anmeldung abgelehnt (3), unbekanntes Dokument verständlich (4)
  const anonym = await browser.newContext();
  const ohne = await anonym.request.get(new URL(src, page.url()).toString());
  expect(ohne.status()).toBe(401);
  await anonym.close();
  expect((await page.request.get("/api/dokumente/999999/ansicht")).status()).toBe(404);
  await page.goto("/dokumente/999999");
  await expect(page.getByText("Dokument nicht gefunden.")).toBeVisible();
});
