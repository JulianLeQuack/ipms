import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { gzipSync } from "node:zlib";
import { createUser, seedCases } from "./support/db";
import { field, loginToHome, openLoginForm, submitLogin } from "./support/ui";

const KERNSEITEN = ["/", "/akten", "/fristen", "/beteiligte", "/benutzer", "/protokoll", "/konto"];

async function anmelden(page: Page, rolle: "admin" | "bearbeiter" | "lesen" = "admin") {
  const u = await createUser({ role: rolle });
  await loginToHome(page, u.email, u.password);
}

test.describe("Frontend", () => {
  test("REQ-136: [2] axe findet auf Anmeldung und Kernseiten keine Verstöße (WCAG 2.2 AA)", async ({
    page,
  }) => {
    const pruefen = async (pfad: string) => {
      const r = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        r.violations.map((v) => `${pfad}: ${v.id} (${v.nodes.length})`),
        pfad,
      ).toEqual([]);
    };
    await page.goto("/anmeldung");
    await pruefen("/anmeldung");
    await anmelden(page);
    for (const pfad of KERNSEITEN) {
      await page.goto(pfad);
      await page.waitForLoadState("networkidle");
      await pruefen(pfad);
    }
    await page.goto("/akten");
    await page.waitForLoadState("networkidle");
    await page.locator("form:has(button:text('Akte anlegen')) button[type=submit]").click();
    await expect(page.locator(".feld-fehler").first()).toBeVisible();
    await pruefen("/akten (mit Feldfehler)");
  });

  test("REQ-136: [1] Sprunglink springt zum Inhalt und ist per Tastatur erreichbar", async ({
    page,
  }) => {
    await anmelden(page);
    await page.goto("/akten");
    await page.keyboard.press("Tab");
    const link = page.getByRole("link", { name: "Zum Inhalt springen" });
    await expect(link).toBeFocused();
    await expect(link).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#inhalt$/);
  });

  test("REQ-138: [1, 2, 3, 4, 5, 6] Neu-Anlegen-Link oben (nur mit Schreibrecht), Akte mit Seitenkopf und Reitern", async ({
    page,
  }) => {
    const token = `Navi${Date.now()}`;
    await seedCases(token, 1);
    await anmelden(page, "bearbeiter");
    await page.goto("/akten");
    await page.getByRole("link", { name: "Neue Akte anlegen" }).click();
    await expect(page).toHaveURL(/#neu$/);
    await expect(page.getByRole("heading", { name: "Akte anlegen" })).toBeInViewport();
    await page.goto("/beteiligte");
    await expect(page.getByRole("link", { name: "Neuen Beteiligten anlegen" })).toBeVisible();

    // Seitenkopf und Übersicht
    await page.goto(`/akten?suche=${token}`);
    await page.getByRole("link", { name: /^9999-/ }).click();
    await expect(page).toHaveURL(/\/akten\/\d+$/);
    const akteUrl = page.url();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(token);
    await expect(page.locator(".seitenkopf .badge")).toBeVisible();
    const reiter = page.getByRole("navigation", { name: "Bereiche dieser Akte" });
    await expect(reiter.locator('[aria-current="true"]')).toHaveText("Übersicht");
    await expect(page.getByRole("heading", { name: "Stammdaten" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Nächste Fristen" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Status ändern" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Frist anlegen" })).toHaveCount(0);

    // Reiter wechseln, nur dessen Inhalt erscheint
    await reiter.getByRole("link", { name: /^Fristen/ }).click();
    await expect(page).toHaveURL(/\?bereich=fristen$/);
    await expect(reiter.locator('[aria-current="true"]')).toHaveText(/^Fristen\s*0$/);
    await expect(page.getByRole("heading", { name: "Stammdaten" })).toHaveCount(0);
    await reiter.getByRole("link", { name: "Daten bearbeiten" }).click();
    await expect(page).toHaveURL(/\?bereich=daten$/);
    await expect(page.getByRole("button", { name: "Änderungen speichern" })).toBeVisible();
    await page.goto(`${akteUrl}?bereich=gibtsnicht`);
    await expect(reiter.locator('[aria-current="true"]')).toHaveText("Übersicht");

    // [6] Felder der Jahresgebühr nur bei dieser Art
    await reiter.getByRole("link", { name: /^Fristen/ }).click();
    await expect(page).toHaveURL(/\?bereich=fristen$/);
    await page.waitForLoadState("networkidle");
    const form = page.locator("form:has(button:text('Frist anlegen'))");
    await expect(field(form, "gebuehrenjahr")).toHaveCount(0);
    await field(form, "art").selectOption("annual_fee");
    await expect(field(form, "gebuehrenjahr")).toBeVisible();
    await expect(field(form, "betrag")).toBeVisible();
    await field(form, "art").selectOption("response");
    await expect(field(form, "waehrung")).toHaveCount(0);
    await form.evaluate((f: HTMLFormElement) => f.reset()); // keine Warnung beim Verlassen

    // Lesen: kein Anlegen-Link, kein Bearbeiten-Reiter, ?bereich=daten zeigt die Übersicht
    await page.context().clearCookies();
    await anmelden(page, "lesen");
    await page.goto("/akten");
    await expect(page.getByRole("link", { name: "Neue Akte anlegen" })).toHaveCount(0);
    await page.goto(akteUrl);
    await expect(reiter).toBeVisible();
    await expect(reiter.getByRole("link", { name: "Daten bearbeiten" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Status ändern" })).toHaveCount(0);
    await page.goto(`${akteUrl}?bereich=daten`);
    await expect(reiter.locator('[aria-current="true"]')).toHaveText("Übersicht");
    await expect(page.getByRole("heading", { name: "Stammdaten" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Änderungen speichern" })).toHaveCount(0);
  });

  test("REQ-133: [4] ungespeicherte Änderungen lösen eine Warnung vor dem Verlassen aus", async ({
    page,
  }) => {
    await anmelden(page, "bearbeiter");
    await page.goto("/akten");
    await page.waitForLoadState("networkidle");
    const form = page.locator("form:has(button:text('Akte anlegen'))");

    // ohne Änderung keine Warnung
    const dialoge: string[] = [];
    page.on("dialog", async (d) => {
      dialoge.push(d.message());
      await d.dismiss();
    });
    await page.getByRole("link", { name: "Beteiligte" }).click();
    await expect(page).toHaveURL(/\/beteiligte$/);
    expect(dialoge).toEqual([]);

    await page.goto("/akten");
    await page.waitForLoadState("networkidle");
    await field(form, "titel").fill("Nicht gespeichert");
    await page.getByRole("link", { name: "Beteiligte" }).click();
    await expect.poll(() => dialoge.length).toBe(1);
    expect(dialoge[0]).toContain("ungespeicherte Änderungen");
    await expect(page).toHaveURL(/\/akten$/); // abgelehnt: Seite bleibt, Eingabe bleibt
    await expect(field(form, "titel")).toHaveValue("Nicht gespeichert");
  });

  test("REQ-135: [1, 2] Bundle je Seite höchstens 200 KB (gzip), LCP unter 2,5 s, Interaktion unter 200 ms", async ({
    page,
  }) => {
    await anmelden(page);
    await seedCases("Budget", 60);
    for (const pfad of ["/", "/akten", "/fristen"]) {
      const skripte: Promise<number>[] = [];
      const antwort = (r: import("@playwright/test").Response) => {
        if (r.request().resourceType() === "script") {
          skripte.push(r.body().then((b) => gzipSync(b).length));
        }
      };
      page.on("response", antwort);
      await page.addInitScript(() => {
        const w = window as unknown as { __lcp: number; __inp: number };
        w.__lcp = 0;
        w.__inp = 0;
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) w.__lcp = e.startTime;
        }).observe({ type: "largest-contentful-paint", buffered: true });
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) w.__inp = Math.max(w.__inp, e.duration);
        }).observe({
          type: "event",
          durationThreshold: 16,
          buffered: true,
        } as PerformanceObserverInit);
      });
      await page.goto(pfad);
      await page.waitForLoadState("networkidle");
      await page.locator("main").click({ position: { x: 5, y: 5 } });
      if (pfad === "/akten") await page.getByRole("link", { name: /^Titel/ }).click();
      await page.waitForLoadState("networkidle");
      page.off("response", antwort);

      const kb = (await Promise.all(skripte)).reduce((a, b) => a + b, 0) / 1024;
      expect(kb, `${pfad}: JavaScript gzip in KB`).toBeLessThanOrEqual(200);
      const werte = await page.evaluate(() => {
        const w = window as unknown as { __lcp: number; __inp: number };
        return { lcp: w.__lcp, inp: w.__inp };
      });
      expect(werte.lcp, `${pfad}: LCP`).toBeLessThan(2500);
      expect(werte.inp, `${pfad}: INP`).toBeLessThan(200);
    }
  });

  test("REQ-132: [5] nach fehlgeschlagener Anmeldung bleibt die E-Mail-Adresse, das Passwort ist leer", async ({
    page,
  }) => {
    const u = await createUser({ role: "lesen" });
    await openLoginForm(page);
    await submitLogin(page, u.email, "ganz-falsches-passwort-1");
    await expect(page.getByText("Anmeldung fehlgeschlagen.", { exact: false })).toBeVisible();
    await expect(page.getByLabel("E-Mail-Adresse")).toHaveValue(u.email);
    await expect(page.getByLabel("Passwort")).toHaveValue("");
  });

  test("REQ-133: [5] unbekannte Seiten, Akten und Dokumente zeigen einen deutschen Hinweis im Seitenrahmen", async ({
    page,
  }) => {
    await anmelden(page, "lesen");
    for (const pfad of ["/akten/999999", "/beteiligte/999999", "/gibt-es-nicht"]) {
      await page.goto(pfad);
      const main = page.locator("main#inhalt");
      await expect(main.getByRole("heading", { name: "Seite nicht gefunden" }), pfad).toBeVisible();
      await expect(main.getByRole("link", { name: "Zur Startseite" }), pfad).toBeVisible();
      await expect(page.getByText("could not be found"), pfad).toHaveCount(0);
    }
    await page.goto("/akten/999999");
    await expect(page.getByRole("navigation", { name: "Hauptnavigation" })).toBeVisible();
    await page.goto("/dokumente/999999");
    await expect(page.locator("main#inhalt").getByText("Dokument nicht gefunden.")).toBeVisible();
  });

  test("REQ-133: [6, 7] Hauptnavigation kennzeichnet den aktuellen Bereich, Status erscheint als Kennzeichnung", async ({
    page,
  }) => {
    await anmelden(page, "admin");
    await seedCases(`Navigation ${Date.now()}`, 1);
    const nav = page.getByRole("navigation", { name: "Hauptnavigation" });
    await page.goto("/akten");
    await expect(nav.locator('[aria-current="page"]')).toHaveText("Akten");
    await expect(page.locator("tbody .badge").first()).toBeVisible();
    await page.locator("tbody a").first().click();
    await expect(page).toHaveURL(/\/akten\/\d+$/);
    await expect(nav.locator('[aria-current="page"]')).toHaveText("Akten");
    await page.goto("/fristen");
    await expect(nav.locator('[aria-current="page"]')).toHaveText("Fristen");
    await page.goto("/");
    await expect(nav.locator('[aria-current="page"]')).toHaveText("Start");
  });
});
