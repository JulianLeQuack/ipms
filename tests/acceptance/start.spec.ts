import { expect, test } from "@playwright/test";

test("Startseite zeigt den Namen der Anwendung", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "IPMS" })).toBeVisible();
});
