import { test, expect } from "@playwright/test";
test("coach workflow, whiteboard, contextual evidence and briefing", async ({
  page,
}, info) => {
  const issues: string[] = [];
  page.on("pageerror", (e) => issues.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) issues.push(r.url());
  });
  let clicks = 0,
    requests = 0;
  page.on("request", (r) => {
    if (r.url().includes("/api/")) requests++;
  });
  await page.exposeFunction("recordClick", () => {
    clicks++;
  });
  await page.addInitScript(() =>
    document.addEventListener(
      "click",
      () => {
        (window as unknown as { recordClick: () => void }).recordClick();
      },
      true,
    ),
  );
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const tab = (name: string) => page.getByRole("tab", { name }).click();
  const real = process.env.STRATOS_TEST !== "1";
  await page.goto("/dashboard");
  await expect(page.locator(".stat")).toHaveCount(4);
  await expect(page.locator("nav button:not(.groupLabel)")).toHaveCount(11);
  await page.getByLabel("Performance metric").selectOption("4");
  await page.locator(".plot button").press("ArrowLeft");
  await btn("Review rounds ↗").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  const t = Date.now(),
    base = clicks,
    start = requests;
  await btn("Prepare for a match").click();
  if (real) await btn("Load demonstration workspace").click();
  else {
    await page.locator(".toolbar summary").click();
    await page.getByLabel("Minimum evidence").selectOption("3");
  }
  await btn("Generate Match Preparation").click();
  await tab("Map and rounds");
  await expect(page.locator(".tendency").first()).toBeVisible();
  if (real) {
    await page
      .locator(".tendency")
      .filter({ hasText: /Alarmbot/i })
      .first()
      .click();
    const except = page.getByRole("button", {
      name: /Show exceptions \([1-9]/,
    });
    await except.click();
    await expect(page.getByLabel("Evidence event")).toBeVisible();
    await page.keyboard.press("Escape");
  }
  await tab("Ask");
  await btn("Who holds the Operator?").click();
  const reply = page.locator(".reply");
  await expect(reply).toContainText(/Operator/);
  // The four-round fixture has no repeated setup, and the answer must say so.
  await btn("Where do they set up utility?").click();
  await expect(reply).toContainText(real ? /\d+\/\d+/ : /No repeated pattern/);
  if (!real) await btn("Who holds the Operator?").click();
  await expect(reply).toContainText(/\d+\/\d+/);
  await reply.getByRole("button").first().click();
  await expect(page.getByLabel("Evidence event")).toBeVisible();
  await page.keyboard.press("Escape");
  await btn("What should we practice?").click();
  await tab("Map and rounds");
  await btn("Add practice item").click();
  await btn("Save preparation").click();
  await expect(page.getByText("Preparation saved locally")).toBeVisible();
  console.log(
    "Guided sample ms, clicks, API requests",
    Date.now() - t,
    clicks - base,
    requests - start,
  );
  const board = page.locator(".pitch");
  await board.getByTitle("Draw", { exact: true }).click();
  const canvas = board.locator("canvas");
  await canvas.scrollIntoViewIfNeeded();
  const r = (await canvas.boundingBox())!;
  await page.mouse.move(r.x + r.width * 0.25, r.y + 65);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * 0.6, r.y + 154, { steps: 9 });
  await page.mouse.up();
  await expect(board.locator(".corner")).toContainText("Coach annotations");
  await board.getByTitle("Undo drawing").click();
  await expect(board.locator(".corner")).not.toContainText("Coach annotations");
  await btn("Redo").click();
  await btn("Save board").click();
  await expect(board.getByText(/Board saved locally/)).toBeVisible();
  await btn("Present").click();
  await page.keyboard.press("ArrowRight");
  await expect(btn("Profile")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(btn("Present")).toBeVisible();
  await page.goto("/dashboard");
  await page
    .locator(".panel")
    .filter({ hasText: "Recent preparations" })
    .getByRole("button", {
      name: real ? /Cloud9 GC vs FlyQuest Red/ : /North vs South/,
    })
    .click();
  await expect(page.getByText(/Saved snapshot/)).toBeVisible();
  await tab("Map and rounds");
  await board.getByTitle("Draw", { exact: true }).click();
  await btn("Load board").click();
  await expect(board.locator(".corner")).toContainText("Coach annotations");
  await board.getByTitle("Zoom in").click();
  await page.evaluate(() => {
    window.print = () => {
      document.body.dataset.ready = "true";
    };
  });
  await btn("Full PDF").click();
  await page.waitForFunction(() => document.body.dataset.ready === "true");
  await expect(
    page.locator(".paper img[alt='Map and visible coaching annotations']"),
  ).toHaveCount(1);
  await expect(page.locator(".paper img.agentIcon").first()).toBeAttached();
  expect(
    await page
      .locator(".paper img")
      .evaluateAll((images) =>
        images.every(
          (i) =>
            i instanceof HTMLImageElement && i.complete && i.naturalWidth > 0,
        ),
      ),
  ).toBe(true);
  await page.pdf({ path: info.outputPath("annotated.pdf"), format: "A4" });
  expect(issues).toEqual([]);
});
