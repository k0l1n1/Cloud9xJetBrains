import { test, expect } from "@playwright/test";
import { registry } from "../src/agents";
test("agent health decodes registered artwork and lists available observations", async ({
  page,
}) => {
  await page.goto("/data-status");
  const panel = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Agent health" }) })
    .last();
  await expect(panel.locator("tbody tr").first()).toBeAttached();
  await expect(
    panel.getByText("Missing portrait", { exact: true }),
  ).toHaveCount(0);
  for (const a of registry) {
    const urls = [
      a.portrait,
      a.roleIcon,
      ...a.abilities.map((x) => x.icon),
    ].filter(Boolean);
    expect(
      await page.evaluate(
        async (urls) =>
          Promise.all(
            urls.map(async (url) => {
              const i = new Image();
              i.src = String(url);
              await i.decode();
              return i.naturalWidth > 0 && i.naturalHeight > 0;
            }),
          ),
        urls,
      ),
    ).toEqual(urls.map(() => true));
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const details = panel.locator("tbody details").first();
  await details.locator("summary").click();
  await expect(details.locator("p").first()).toBeVisible();
  expect(await details.evaluate((el) => el.clientWidth)).toBeGreaterThan(260);
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await panel.getByRole("button", { name: "Retry agent assets" }).click();
  await expect(panel.locator("tbody tr").first()).toBeAttached();
});
test("agent role filtering and token persistence", async ({ page }) => {
  await page.goto("/dashboard");
  await page
    .locator("summary")
    .filter({ hasText: "Team compositions" })
    .click();
  await page.getByLabel("Composition role").selectOption("Sentinel");
  await expect(
    page.locator('a[title^="Explore"] img[title*="Sentinel"]').first(),
  ).toBeVisible();
  await page.goto("/tactical-map");
  await page.getByTitle("Draw", { exact: true }).click();
  const canvas = page.locator("canvas").first();
  await page.getByLabel("Drawing tool").selectOption("Agent");
  await page.getByLabel("Token agent").selectOption("Vyse");
  await canvas.click();
  await page.getByLabel("Drawing tool").selectOption("Ability");
  await page.getByLabel("Token ability").selectOption("Arc Rose");
  await canvas.click({ position: { x: 150, y: 120 } });
  await page.getByText("Save board", { exact: true }).click();
  await page.reload();
  await page.getByTitle("Draw", { exact: true }).click();
  await page.getByText("Load board", { exact: true }).click();
  await expect(page.locator(".corner").first()).toContainText(
    "Coach annotations",
  );
  await expect(canvas).toHaveAttribute("data-plan", /catalog/);
});
test("a failed portrait keeps the correct identity", async ({ page }) => {
  await page.route("**/catalog/cypher.png*", (r) => r.abort());
  await page.goto("/dashboard");
  await page
    .locator("summary")
    .filter({ hasText: "Team compositions" })
    .click();
  await expect(
    page.getByRole("img", { name: /Cypher.*unavailable/ }).first(),
  ).toBeVisible();
});
