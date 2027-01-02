import { test, expect } from "@playwright/test";
test("Coach navigation and full historical window", async ({ page }) => {
  await page.goto("/match-preparation");
  await expect(
    page.locator("nav > div").first().locator("button:not(.groupLabel)"),
  ).toHaveCount(6);
  await page.getByLabel("Recent series").selectOption("0");
  await expect(page.getByLabel("Recent series")).toHaveValue("0");
  await expect(
    page.getByRole("button", { name: "Overview", exact: true }),
  ).toBeVisible();
});
