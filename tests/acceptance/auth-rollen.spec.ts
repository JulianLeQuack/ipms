import { expect, test } from "@playwright/test";
import { createUser } from "./support/db";
import { loginToHome } from "./support/ui";

// REQ-003, 1 ist zusätzlich durch den Vertragstest (jede Action prüft die Rolle) und den
// Integrationstest der Benutzerverwaltung belegt; fehlende Bedienelemente werden nicht geprüft.
test.describe("Rollen", () => {
  test('REQ-003: ein Benutzer mit Rolle Lesen sieht auf /benutzer "Keine Berechtigung"', async ({
    page,
  }) => {
    const user = await createUser({ role: "lesen" });
    await loginToHome(page, user.email, user.password);
    await page.goto("/benutzer");
    await expect(page).toHaveURL(/\/keine-berechtigung$/);
    await expect(page.getByText("Keine Berechtigung")).toBeVisible();
  });

  test('REQ-003: ein Benutzer mit Rolle Bearbeiter sieht auf /benutzer "Keine Berechtigung"', async ({
    page,
  }) => {
    const user = await createUser({ role: "bearbeiter" });
    await loginToHome(page, user.email, user.password);
    await page.goto("/benutzer");
    await expect(page).toHaveURL(/\/keine-berechtigung$/);
    await expect(page.getByText("Keine Berechtigung")).toBeVisible();
  });

  test("REQ-003: ein Admin erreicht /benutzer", async ({ page }) => {
    const user = await createUser({ role: "admin" });
    await loginToHome(page, user.email, user.password);
    await page.goto("/benutzer");
    await expect(page).toHaveURL(/\/benutzer$/);
    await expect(page.getByText(user.email).first()).toBeVisible();
  });

  test("REQ-002: GET /api/sitzung ohne Cookie wird mit 401 abgelehnt", async ({ page }) => {
    const response = await page.request.get("/api/sitzung");
    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({ fehler: "Nicht angemeldet." });
  });

  test("REQ-003: ein angemeldeter Lesen-Benutzer erhält die Sitzungsdaten mit seiner Rolle", async ({
    page,
  }) => {
    const user = await createUser({ role: "lesen" });
    await loginToHome(page, user.email, user.password);
    const response = await page.request.get("/api/sitzung");
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ email: user.email, rolle: "lesen" });
  });
});
