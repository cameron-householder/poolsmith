import { expect, test } from "@playwright/test";

// The guides' wording is checked in features/guides/content.test.ts. These check the pages: that
// they are reachable, show the engine's ranges, carry the label notice, and keep ticks.

test.describe("season guides", () => {
  test("home links to the guides, which list all three", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Season guides" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Season guides" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Opening your pool for the season" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Summer pool care in Oklahoma heat" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Closing your pool for the winter" }),
    ).toBeVisible();
  });

  test("a guide shows the engine's ranges with units, the label notice, and a way to log a test", async ({
    page,
  }) => {
    await page.goto("/guides/opening");
    await expect(
      page.getByRole("heading", { level: 1, name: "Opening your pool for the season" }),
    ).toBeVisible();
    await expect(page.getByText("Late March to April in Oklahoma")).toBeVisible();
    await expect(page.getByText("Watch for a late freeze")).toBeVisible();

    // The same ideal pH the pool page and the home page show: from the engine, not typed here.
    const aim = page.getByRole("region", { name: "Where to aim" });
    await expect(aim).toContainText("7.4–7.6 pH");
    await expect(aim).toContainText("80–120 ppm");
    await expect(aim).toContainText("Salt pool: 60–80 ppm");

    // The label rule is on the page, and acid and chlorine are kept apart.
    await expect(page.getByText("Follow the product label")).toBeVisible();
    await expect(
      page.getByText("If the label and the plan disagree, follow the label."),
    ).toBeVisible();
    await expect(page.getByText(/never added together/)).toBeVisible();

    await page.getByRole("link", { name: "Log a test" }).click();
    await expect(page).toHaveURL(/\/pool\/test$/);
  });

  test("ticks are kept after a reload, counted, and can be cleared", async ({ page }) => {
    await page.goto("/guides/summer");
    const progress = page.getByTestId("guide-progress");
    await expect(progress).toHaveText(/^0 of \d+ done$/);
    await expect(page.getByRole("button", { name: "Start again" })).toHaveCount(0);

    await page.getByLabel(/Test at least twice a week/).check();
    await page.getByLabel(/Keep the gate latched/).check();
    await expect(progress).toHaveText(/^2 of \d+ done$/);

    await page.reload();
    await expect(page.getByLabel(/Test at least twice a week/)).toBeChecked();
    await expect(progress).toHaveText(/^2 of \d+ done$/);

    // The other guides keep their own ticks.
    await page.goto("/guides/opening");
    await expect(page.getByTestId("guide-progress")).toHaveText(/^0 of \d+ done$/);

    await page.goto("/guides/summer");
    await page.getByRole("button", { name: "Start again" }).click();
    await expect(progress).toHaveText(/^0 of \d+ done$/);
    await expect(page.getByLabel(/Test at least twice a week/)).not.toBeChecked();
  });

  test("links to the other two guides, and an unknown guide is not found", async ({ page }) => {
    await page.goto("/guides/closing");
    const other = page.getByRole("navigation", { name: "Other guides" });
    await expect(other.getByRole("link")).toHaveCount(2);
    await other.getByRole("link", { name: "Opening your pool for the season" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Opening your pool for the season" }),
    ).toBeVisible();

    const response = await page.goto("/guides/winterizing");
    expect(response?.status()).toBe(404);
  });

  test("works without JavaScript: the guide is in the page, for search engines", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/guides/closing");
    await expect(page.getByRole("heading", { level: 1, name: /Closing your pool/ })).toBeVisible();
    await expect(page.getByText("Don't drain the pool.")).toBeVisible();
    await expect(page).toHaveTitle("Closing your pool for the winter · Poolsmith");
    await context.close();
  });
});

test("every page carries the security headers", async ({ request }) => {
  for (const path of ["/", "/pool", "/guides/opening"]) {
    const headers = (await request.get(path)).headers();
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["x-frame-options"], path).toBe("DENY");
    expect(headers["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
  }
});
