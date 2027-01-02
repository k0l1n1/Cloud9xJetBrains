import { test, expect } from "@playwright/test";
test("Coach navigation and full historical window", async ({ page }) => {
  await page.goto("/match-preparation");
  await expect(
    page.locator("nav > div").first().locator("button:not(.groupLabel)"),
  ).toHaveCount(9);
  await page.getByLabel("Recent series").selectOption("0");
  await expect(page.getByLabel("Recent series")).toHaveValue("0");
  await expect(
    page.getByRole("button", { name: "Overview", exact: true }),
  ).toBeVisible();
});

test("isolated guided walkthrough", async ({ page, context }) => {
  await page.goto("/dashboard");
  const start = page.getByTitle("Start guided demo");
  await start.waitFor();
  const before = await page.evaluate(() => localStorage.getItem("prep-scope"));
  const opening = context.waitForEvent("page");
  await start.click();
  const tour = await opening;
  await tour.waitForLoadState();
  const click = (name: string) =>
    tour.getByRole("button", { name, exact: true }).click();
  await click("Next step");
  await click("Previous step");
  await click("Generate Match Preparation");
  await tour.getByRole("tab", { name: "Map and rounds" }).click();
  await expect(tour.locator(".tendency").first()).toBeVisible();
  await click("Save preparation");
  await expect(tour.getByText("Preparation saved locally")).toBeVisible();
  for (let i = 0; i < 10; i++) await click("Next step");
  await click("Restart guide");
  await click("Skip to export");
  await tour.emulateMedia({ media: "print" });
  await expect(tour.locator('section[aria-label="Guided demo"]')).toBeHidden();
  await expect(tour.locator(".paper")).toBeVisible();
  await tour.emulateMedia({ media: "screen" });
  const closed = tour.waitForEvent("close");
  await click("Exit demo");
  await closed;
  expect(await page.evaluate(() => localStorage.getItem("prep-scope"))).toBe(
    before,
  );
});
test("inspect utility and weapon coverage", async ({ page }) => {
  await page.goto("/utility");
  await page.locator("summary").filter({ hasText: "Teammate utility" }).click();
  await page.getByLabel("Find a combination").fill("unseen ability");
  await expect(page.getByText(/No repeated pair/)).toBeVisible();
  await page.goto("/operator");
  await page
    .locator("summary")
    .filter({ hasText: "timing and holder changes" })
    .click();
  await page.getByLabel("Profile side").selectOption("defender");
  await page.getByLabel("Kill window").selectOption("20–40s");
  await expect(
    page.getByText("Freeze-end holder changes", { exact: true }),
  ).toBeVisible();
});
