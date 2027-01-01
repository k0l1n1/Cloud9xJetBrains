import { test, expect } from "@playwright/test";
import catalog from "../src/catalog.json";
test("reference assets decode at catalog dimensions", async ({ page }) => {
  await page.goto("/data-status");
  for (const s of Object.values(catalog.maps)) {
    for (const asset of [s.minimap, s.thumbnail]) {
      expect(
        await page.evaluate(async (url) => {
          const img = new Image();
          img.src = url;
          await img.decode();
          return [img.naturalWidth, img.naturalHeight];
        }, asset.url),
      ).toEqual(asset.size);
    }
  }
  await expect(page.getByRole("heading", { name: "Map health" })).toBeVisible();
  await expect(page.getByText("Counting positions…")).toHaveCount(0);
  await page.getByRole("button", { name: "Refresh & retry artwork" }).click();
  await expect(
    page.getByText("Observation diagnostics unavailable.", { exact: false }),
  ).toHaveCount(0);
});
test("missing plan retains coordinates and recovers on retry", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const fail = "**/catalog/lotus.png";
  await page.route(fail, (route) => route.abort());
  await page.goto("/tactical-map");
  const map = page.getByRole("combobox", { name: "Map", exact: true });
  await map.selectOption("lotus");
  await expect(page.locator(".corner").first()).toContainText("Artwork failed");
  await expect(page.locator("canvas").first()).toHaveAttribute(
    "data-plan",
    "coordinates",
  );
  await page.unroute(fail);
  await page.getByTitle("Retry artwork").click();
  await expect(page.locator("canvas").first()).toHaveAttribute(
    "data-plan",
    "/catalog/lotus.png",
  );
  expect(errors).toEqual([]);
});
