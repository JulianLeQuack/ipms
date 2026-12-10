import { expect, test } from "@playwright/test";
import { createUser } from "./support/db";
import { login } from "./support/ui";

// Die Startseite ist durch REQ-002 geschützt; der Test meldet sich vorher an.
// Erwartung unverändert (keine Abschwächung); das Umleiten ohne Anmeldung prüft auth-anmeldung.spec.ts.
test("Startseite zeigt den Namen der Anwendung", async ({ page }) => {
  const user = await createUser({ role: "lesen" });
  await login(page, user.email, user.password);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "IPMS" })).toBeVisible();
});
