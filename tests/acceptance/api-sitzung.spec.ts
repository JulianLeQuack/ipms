import { existsSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { createUser } from "./support/db";
import { BASE_URL } from "./support/env";
import { login, loginToHome, openLoginForm, submitLogin } from "./support/ui";

// HTTP- und Cookie-Vertrag über den Browser-Kontext (page.request), nicht über das
// eigenständige request-Fixture: das Secure-Cookie wird so wie im Browser mitgeschickt.
test.describe("GET /api/sitzung und Cookie", () => {
  test("REQ-002: ohne Cookie → 401 mit Cache-Control no-store", async ({ page }) => {
    const response = await page.request.get("/api/sitzung");
    expect(response.status()).toBe(401);
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(await response.json()).toEqual({ fehler: "Nicht angemeldet." });
  });

  test("REQ-002: mit manipuliertem Cookie → 401 mit Cache-Control no-store", async ({ page }) => {
    await page.context().addCookies([
      {
        name: "ipms_session",
        value: "x".repeat(43),
        url: BASE_URL,
        httpOnly: true,
        secure: true,
        sameSite: "Lax",
      },
    ]);
    const response = await page.request.get("/api/sitzung");
    expect(response.status()).toBe(401);
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(await response.json()).toEqual({ fehler: "Nicht angemeldet." });
  });

  test("REQ-001: angemeldet → 200 mit {email, rolle} und Cache-Control no-store", async ({
    page,
  }) => {
    const user = await createUser({ role: "bearbeiter" });
    await loginToHome(page, user.email, user.password);
    const response = await page.request.get("/api/sitzung");
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(await response.json()).toEqual({ email: user.email, rolle: "bearbeiter" });
  });

  test("REQ-005: ausstehender Passwortwechsel → 403 mit Cache-Control no-store", async ({
    page,
  }) => {
    const user = await createUser({ role: "lesen", mustChangePassword: true });
    await login(page, user.email, user.password);
    await expect(page).toHaveURL(/\/passwort-aendern$/);
    const response = await page.request.get("/api/sitzung");
    expect(response.status()).toBe(403);
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(await response.json()).toEqual({ fehler: "Passwortwechsel erforderlich." });
  });

  test("REQ-001: das Sitzungs-Cookie ist HttpOnly, SameSite=Lax, Path=/ und Secure", async ({
    page,
  }) => {
    const user = await createUser({ role: "lesen" });
    await loginToHome(page, user.email, user.password);
    const cookies = (await page.context().cookies()).filter((c) => c.name === "ipms_session");
    expect(cookies).toHaveLength(1);
    expect(cookies[0]).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "Lax",
      path: "/",
    });
    expect(cookies[0]?.value).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // Sitzungscookie: kein Ablaufdatum (das Ende bestimmt der Server)
    expect(cookies[0]?.expires).toBe(-1);
  });

  test("REQ-001: erneute Anmeldung im selben Kontext ersetzt das Cookie, die alte Sitzung ist danach ungültig", async ({
    page,
  }) => {
    const user = await createUser({ role: "lesen" });
    const other = await createUser({ role: "bearbeiter" });
    const cookieValue = async () =>
      (await page.context().cookies()).find((c) => c.name === "ipms_session")?.value;

    // Formular in einem Tab öffnen, solange noch niemand angemeldet ist ...
    await openLoginForm(page);
    // ... dann in einem zweiten Tab desselben Kontexts anmelden ...
    const second = await page.context().newPage();
    await loginToHome(second, user.email, user.password);
    const oldToken = await cookieValue();
    expect(oldToken).toBeTruthy();
    expect((await page.request.get("/api/sitzung")).status()).toBe(200);

    // ... und das alte Formular absenden: der Server ersetzt Cookie und Sitzung.
    await submitLogin(page, other.email, other.password);
    await expect(page).toHaveURL(/\/$/);
    const newToken = await cookieValue();
    expect(newToken).toBeTruthy();
    expect(newToken).not.toBe(oldToken);
    const current = await page.request.get("/api/sitzung");
    expect(current.status()).toBe(200);
    expect(await current.json()).toEqual({ email: other.email, rolle: "bearbeiter" });

    // das alte Token liefert danach 401 (alte Sitzung gelöscht)
    await page.context().addCookies([
      {
        name: "ipms_session",
        value: oldToken as string,
        url: BASE_URL,
        httpOnly: true,
        secure: true,
        sameSite: "Lax",
      },
    ]);
    const old = await page.request.get("/api/sitzung");
    expect(old.status()).toBe(401);
    await second.close();
  });

  test("REQ-001: [Sicherheit, ADR 0003] /anmeldung sendet frame-ancestors 'none' und X-Frame-Options: DENY", async ({
    page,
  }) => {
    const response = await page.request.get("/anmeldung");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(response.headers()["x-frame-options"]).toBe("DENY");
  });

  test("REQ-101: jede Antwort sendet Schutz-Header und verrät das Framework nicht", async ({
    page,
  }) => {
    for (const pfad of ["/anmeldung", "/api/sitzung"]) {
      const h = (await page.request.get(pfad)).headers();
      expect(h["x-powered-by"]).toBeUndefined();
      expect(h["x-content-type-options"]).toBe("nosniff");
      expect(h["referrer-policy"]).toBe("same-origin");
      expect(h["permissions-policy"]).toContain("camera=()");
      const csp = h["content-security-policy"] ?? "";
      for (const d of [
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "object-src 'none'",
      ]) {
        expect(csp).toContain(d);
      }
    }
  });
});

test("BUG-4: Build-Artefakt enthält weder Quellcode, Tests noch lokale Daten", () => {
  // Läuft nach dem Build des Webservers (playwright.config.ts).
  const standalone = path.resolve(".next/standalone");
  expect(existsSync(path.join(standalone, "server.js"))).toBe(true);
  // Eine lokale .env kopiert Next.js bewusst mit; aus dem Image hält sie .dockerignore fern (REQ-101, 2).
  for (const name of ["src", "tests", "specs", "data"]) {
    expect(existsSync(path.join(standalone, name)), name).toBe(false);
  }
  // Migrationen bleiben im Artefakt (REQ-100).
  expect(existsSync(path.join(standalone, "db/migrations"))).toBe(true);
});
