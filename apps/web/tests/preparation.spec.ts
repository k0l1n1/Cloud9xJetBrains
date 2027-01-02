import { test, expect } from "@playwright/test";
test("prepare, review and retain a coaching plan", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const tab = (name: string) => page.getByRole("tab", { name }).click();
  const real = process.env.STRATOS_TEST !== "1";
  await page.addInitScript(() => {
    const original = IDBObjectStore.prototype.getAll;
    IDBObjectStore.prototype.getAll = function (...args) {
      if (this.name === "briefs")
        throw new Error("History must load only summaries");
      return original.apply(this, args);
    };
  });
  await page.goto("/match-preparation");
  await expect(button("Generate Match Preparation")).toBeVisible();
  await page
    .getByLabel("Our team", { exact: true })
    .selectOption({ label: real ? "Cloud9" : "North" });
  await page
    .getByLabel("Preparation opponent", { exact: true })
    .selectOption({ label: real ? "Sentinels" : "South" });
  await page.getByLabel("Preparation map").selectOption({ label: "Lotus" });
  if (!real) {
    await page
      .locator("summary")
      .filter({ hasText: "Dates, competition" })
      .click();
    await page.getByLabel("Minimum evidence").selectOption("3");
  }
  const start = Date.now();
  await button("Generate Match Preparation").click();
  await expect(page.locator(".signature").first()).toBeVisible({
    timeout: 45000,
  });
  console.log("preparation ms", Date.now() - start);
  const card = page.locator(".signature").first();
  await expect(card).toContainText(real ? "other teams on" : "Too few other");
  await card.getByRole("button", { name: "Watch rounds" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await tab("Team profile");
  await button("Inspect Early").first().press("Enter");
  await button("Inspect Openings").first().click();
  await expect(
    page
      .locator(".findings")
      .getByText(/First opposing kill credited to selection/),
  ).toBeVisible();
  await tab("Map and rounds");
  await page.locator(".tendency").first().click();
  await button("Review evidence").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Evidence event")).toBeVisible();
  await dialog.getByLabel("Compare rounds").selectOption({ index: 1 });
  await expect(dialog.locator("canvas")).toHaveCount(2);
  await dialog.getByLabel("Comparison mode").selectOption("Difference");
  await expect(dialog.getByLabel("Cast density difference")).toBeVisible();
  await dialog.getByLabel("Comparison mode").selectOption("Overlay");
  await dialog.getByLabel("Synchronized time").press("Home");
  await dialog.getByRole("button", { name: "Play synchronized" }).click();
  await dialog.getByRole("button", { name: "Pause synchronized" }).click();
  await page.keyboard.press("Escape");
  await button("Add practice item").click();
  await button("Bookmark finding").click();
  await page
    .getByLabel("Preparation notes")
    .fill("Check the timing with the entry pair.");
  await button("Save preparation").click();
  await expect(page.getByText("Preparation saved locally")).toBeVisible();
  await page.evaluate(() => {
    window.print = () => {
      document.body.dataset.printed = "yes";
    };
  });
  for (const [name, file] of [
    ["One-page PDF", "brief"],
    ["Full PDF", "full"],
  ]) {
    await page.evaluate(() => {
      delete document.body.dataset.printed;
    });
    await button(name).click();
    await page.waitForFunction(() => document.body.dataset.printed === "yes");
    const pdf = await page.pdf({
      path: info.outputPath(file + ".pdf"),
      format: "A4",
      margin: { top: "12mm", bottom: "12mm", left: "12mm", right: "12mm" },
    });
    expect(pdf.byteLength).toBeGreaterThan(5000);
  }
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1366, 768],
    [1024, 768],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    await page.screenshot({
      path: info.outputPath("prepare-" + width + ".png"),
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await page
    .locator("summary")
    .filter({ hasText: "Dates, competition" })
    .click();
  const previous = page.locator('.toolbar input[type="date"]').nth(2);
  await previous.fill("2019-01-01");
  await page.getByLabel("Saved preparations").selectOption({ index: 1 });
  await expect(previous).toHaveValue("");
  await expect(page.getByLabel("Preparation notes")).toHaveValue(
    "Check the timing with the entry pair.",
  );
  await tab("Map and rounds");
  await button("Review evidence").first().click();
  await dialog.getByRole("button", { name: "Jump to replay" }).click();
  await expect(page.getByLabel("Replay round", { exact: true })).toBeVisible();
  await button("Practice planner").click();
  await page.getByLabel("Practice status").selectOption("Practicing");
  await page.reload();
  await expect(page.getByLabel("Practice status")).toHaveValue("Practicing");
  await page.getByText("Edit assignment", { exact: true }).click();
  await page.getByLabel("Drill minutes").fill("25");
  await page.getByLabel("Players or roles").fill("Support");
  await button("30 min").click();
  await expect(page.getByText(/25 min scheduled/)).toBeVisible();
  const session = page.waitForEvent("download");
  await button("Export session locally").click();
  expect((await session).suggestedFilename()).toBe("private-practice.txt");
  await page.reload();
  await page.getByText("Edit assignment", { exact: true }).click();
  await expect(page.getByLabel("Players or roles")).toHaveValue("Support");
  await button("More tools").click();
  await button("Bookmarks").click();
  await expect(button("Unbookmark")).toBeVisible();
  await button("Match preparation").click();
  await page.getByLabel("Saved preparations").selectOption({ index: 1 });
  await button("Tactical DNA").click();
  await expect(page.locator(".radar").first()).toBeVisible();
  await button("Peer percentiles").click();
  await expect(button("Raw rates")).toBeVisible();
  await button("Strategy evolution").click();
  await expect(
    page.getByRole("heading", { name: "What changed?" }),
  ).toBeVisible();
  await button("Self-scouting").click();
  await button("Analyze Our Predictability")
    .or(button("Regenerate report"))
    .first()
    .click();
  await expect(page.locator(".synopsis")).toBeVisible();
  const keep = page.locator(".signature").first().getByRole("button", {
    name: "Intentional",
  });
  await keep.click();
  await expect(keep).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/Marked intentional/).first()).toBeVisible();
  expect(errors).toEqual([]);
});
