import { test, expect } from "@playwright/test";
test("coach workflow", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text().slice(0, 150));
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url() + ":" + r.status());
  });
  const start = Date.now();
  await page.goto("/dashboard");
  const nav = (s: string) =>
    page.locator("nav").getByRole("button", { name: s, exact: true }).click();
  const choose = (name: string, label: string) =>
    page.getByRole("combobox", { name, exact: true }).selectOption({ label });
  await expect(page.locator(".stat")).toHaveCount(4);
  console.log("Dashboard ready ms", Date.now() - start);
  const real = process.env.STRATOS_TEST !== "1";
  if (
    real &&
    (await page
      .getByRole("button", { name: "Search Team", exact: true })
      .count())
  ) {
    await page
      .getByRole("button", { name: "Search Team", exact: true })
      .click();
    await page.getByLabel("Find Team").fill("Cloud9");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cloud9", exact: true })
      .first()
      .click();
  }
  await choose("Team", real ? "Cloud9" : "North");
  await choose("Opponent", real ? "Sentinels" : "South");
  await choose("Map", "Lotus");
  await expect(page.locator(".stat")).toHaveCount(4);
  await page.locator(".stat").first().click();
  await expect(page.getByRole("dialog", { name: /Maps won/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Analyst mode" }).click();
  await nav("Utility");
  await expect(page.locator("canvas")).toBeVisible();
  const ability = page.getByRole("combobox", { name: "Ability", exact: true });
  await ability.selectOption({ index: 1 });
  await expect(page.locator(".tallList .row").first()).toBeVisible();
  await page.getByTitle("Zoom in").click();
  await page.getByTitle("Reset view").click();
  await page.getByTitle("Full screen").click();
  await page.getByTitle("Aim direction").click();
  await page.keyboard.press("Escape");
  await page.locator(".tallList .row").first().click();
  await expect(
    page.getByRole("heading", { name: "Historical match replay" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("slider").press("End");
  await expect(page.locator(".tallList .row").last()).toBeVisible();
  await page.getByTitle("Restart").click();
  await page.getByTitle("Next event").click();
  await page.getByRole("button", { name: "Saved rounds" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await nav("Operator");
  await expect(
    page.getByText("Possession timeline", { exact: false }),
  ).toBeVisible();
  await choose("Weapon", "Odin");
  await expect(page.getByText("Odin kills", { exact: true })).toBeVisible();
  await nav("Compare");
  await choose("Compare by", "Player");
  await page
    .getByRole("combobox", { name: "First selection" })
    .selectOption({ index: 0 });
  await page
    .getByRole("combobox", { name: "Second selection" })
    .selectOption({ index: 1 });
  await expect(page.getByText("Casts per round", { exact: false })).toHaveCount(
    2,
  );
  await nav("Analyst");
  await page.getByText("Who holds the Operator?").click();
  await expect(page.getByText(/Freeze-end inventory only/)).toBeVisible();
  await nav("Reports");
  await page.getByLabel("Report title").fill("QA scouting brief");
  await page.getByLabel("Coach notes").fill("Review round timings");
  await page.getByText("Generate & save").click();
  await expect(page.getByText("Saved locally")).toBeVisible();
  let printed = false;
  await page.exposeFunction("capturePrint", () => {
    printed = true;
  });
  await page.evaluate(() => {
    window.print = () => {
      (window as unknown as { capturePrint: () => void }).capturePrint();
    };
  });
  await page.getByText("Print / Save PDF").click();
  await expect.poll(() => printed).toBeTruthy();
  const pdf = await page.pdf({ path: info.outputPath("qa.pdf"), format: "A4" });
  expect(pdf.byteLength).toBeGreaterThan(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1366, height: 768 });
  page.once("dialog", (d) => d.accept());
  await page.getByTitle("Delete report").click();
  await expect(page.getByText("Generate & save")).toBeVisible();
  for (const name of [
    "Scouting",
    "Tactical map",
    "Patterns",
    "Self-scouting",
    "Settings",
    "Dashboard",
  ]) {
    await nav(name);
    await expect(page.locator("nav [aria-current]")).toHaveText(name);
  }
  await expect(page.locator("canvas")).toBeVisible();
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1366, 768],
    [820, 1100],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(250);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.screenshot({
      path: info.outputPath("review-" + width + ".png"),
    });
  }
  await page.getByRole("button", { name: "Open navigation" }).click();
  await nav("Settings");
  await expect(
    page.getByRole("heading", { name: "Dataset management" }),
  ).toBeVisible();
  const exporting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export quality summary" }).click();
  expect((await exporting).suggestedFilename()).toBe(
    "stratos-quality-summary.json",
  );
  if (process.env.STRATOS_FULL === "1") {
    await expect(page.getByRole("progressbar")).toHaveAttribute("max", "857");
    await expect(page.getByRole("progressbar")).toHaveAttribute("value", "857");
    await expect(
      page.getByRole("button", { name: "Resume ingestion" }),
    ).toBeDisabled();
  }
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.evaluate(() => localStorage.setItem("filters", "invalid json"));
  await page.getByRole("button", { name: "Restore filters" }).click();
  await expect(
    page.getByRole("dialog", { name: "No usable saved filters" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Save current filters" }).click();
  await page.getByRole("button", { name: "Restore filters" }).click();
  await expect(page.locator(".stat")).toHaveCount(4);
  await page.keyboard.press("Control+k");
  await expect(
    page.getByRole("dialog", { name: "Search workspace" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  expect(errors).toEqual([]);
});
