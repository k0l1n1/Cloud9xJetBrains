import { test, expect } from "@playwright/test";

test("empty scopes, errors and independent team selection", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("/match-preparation");
  const team = page.getByLabel("Our team", { exact: true });
  const rival = page.getByLabel("Preparation opponent", { exact: true });
  await expect(team).toBeVisible();
  const original = await rival.inputValue();
  const subject = await team.inputValue();
  await rival.selectOption(subject);
  await expect(
    page.getByRole("button", { name: "Generate Match Preparation" }),
  ).toBeDisabled();
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "different",
  );
  await rival.selectOption(original);
  await page
    .locator("summary")
    .filter({ hasText: "Dates, competition" })
    .click();
  const previous = page.locator('.toolbar input[type="date"]').nth(2);
  await previous.fill("2020-01-01");
  await page.evaluate(() => localStorage.removeItem("prep-scope"));
  await page.reload();
  await expect(previous).toHaveValue("2020-01-01");
  await page
    .locator("summary")
    .filter({ hasText: "Dates, competition" })
    .click();
  await previous.fill("");
  await page.getByLabel("Since", { exact: true }).fill("2099-01-01");
  await page.getByText("Generate Match Preparation").click();
  await expect(
    page.getByText(/No eligible rounds for this selection/),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Since", { exact: true })).toHaveValue(
    "2099-01-01",
  );
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(previous).toHaveValue("");
  await page.route("**/api/v1/preparation", (route) =>
    route.fulfill({
      status: 503,
      json: { detail: "Fixture service unavailable" },
    }),
  );
  // Reports load ahead of the click, so use a scope that was not requested yet.
  await page.getByLabel("Recent series").selectOption("5");
  await page.getByText("Generate Match Preparation").click();
  await expect(page.locator(".toolbar").getByRole("status")).toContainText(
    "Fixture service unavailable",
  );
  await page.unroute("**/api/v1/preparation");
  await page.getByText("Generate Match Preparation").click();
  await expect(page.locator(".synopsis")).toBeVisible();
  await page.goto("/tactical-dna/" + original);
  await expect(rival).toHaveValue(original);
  await page.getByRole("button", { name: "Data status", exact: true }).click();
  await expect(page.getByText("Data quality · prep-3.0")).toBeVisible();
  let retries = 0;
  await page.route("**/api/v1/evidence/*", (route) => {
    retries++;
    return retries === 1
      ? route.fulfill({ status: 502, body: "Transient gateway error" })
      : route.continue();
  });
  await page.goto("/replay");
  await expect(page.getByLabel("Seek", { exact: true })).toBeVisible();
  expect(retries).toBe(2);
  expect(errors).toEqual([]);
});
