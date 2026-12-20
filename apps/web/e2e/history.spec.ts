import { expect, test } from "@playwright/test";
import { ROUTINE, createPool, logTest, seedTests } from "./helpers";

// The numbers behind the chart (the series, the band, the water balance) have unit tests in
// features/pool/history.test.ts. These check the screen: its states, that a logged test shows up
// with units, the reading picker, the shaded band's caption, and "show more".

test.describe("history", () => {
  test("says so when there is no pool, and when there are no tests", async ({ page }) => {
    await page.goto("/pool/history");
    await expect(page.getByText("No history yet")).toBeVisible();
    await page.getByRole("link", { name: "Set up your pool" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Set up your pool" })).toBeVisible();

    await createPool(page);
    // No tests, so the pool page offers no History link yet.
    await expect(page.getByRole("link", { name: "History" })).toHaveCount(0);
    await page.goto("/pool/history");
    await expect(page.getByText("No tests yet")).toBeVisible();
    await page.getByRole("link", { name: "Log a test" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Log a test" })).toBeVisible();
  });

  test("charts a reading with its ideal band, lists the tests with units, and switches reading", async ({
    page,
  }) => {
    await createPool(page);
    await logTest(page, ROUTINE);
    await page.getByRole("link", { name: "Back to your pool" }).click();
    await logTest(page, { ...ROUTINE, pH: "7.5", freeChlorine: "4.5" });
    await page.getByRole("link", { name: "Back to your pool" }).click();

    await page.getByRole("link", { name: "History" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "History" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "pH over time" })).toBeVisible();

    // The chart is described in words, with units, and says where the ideal band is.
    const chart = page.getByTestId("history-chart");
    await expect(chart).toHaveAttribute("aria-label", /pH over 2 tests: from 7\.8 pH to 7\.5 pH\./);
    await expect(chart).toHaveAttribute("aria-label", /Ideal: 7\.\d pH to 7\.\d pH\./);
    await expect(page.getByTestId("chart-caption")).toContainText("Shaded band: the ideal range");
    await expect(chart.locator("svg")).toBeVisible();
    await expect(chart.getByText("Date tested")).toBeVisible();
    // The ideal range is drawn as a shaded band, and the line has a point for each test.
    await expect(chart.locator(".recharts-reference-area")).toHaveCount(1);
    await expect(chart.locator(".recharts-line-dots circle")).toHaveCount(2);

    // Every test is listed, newest first, with the unit on each reading.
    await expect(page.getByTestId("test-count")).toHaveText("Showing 2 of 2 tests.");
    const rows = page.getByTestId("test-row");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText("7.5 pH");
    await expect(rows.nth(0)).toContainText("4.5 ppm");
    await expect(rows.nth(1)).toContainText("7.8 pH");
    await expect(rows.nth(1)).toContainText("1.5 ppm");

    // Another reading, and the unit it carries.
    await page.getByLabel("Reading").selectOption({ label: "Free chlorine" });
    await expect(
      page.getByRole("heading", { level: 2, name: "Free chlorine over time" }),
    ).toBeVisible();
    await expect(chart).toHaveAttribute(
      "aria-label",
      /Free chlorine over 2 tests: from 1\.5 ppm to 4\.5 ppm\./,
    );
    await expect(page.getByTestId("chart-caption")).toContainText(
      "for your latest stabilizer reading",
    );

    // Only readings that were logged are offered; salt is not (this is a chlorine pool).
    await expect(page.getByLabel("Reading").locator("option")).toHaveText([
      "pH",
      "Free chlorine",
      "Alkalinity",
      "Stabilizer",
      "Calcium",
      "Water temperature",
      "Water balance",
    ]);

    // Still there after a reload.
    await page.reload();
    await expect(page.getByTestId("test-row")).toHaveCount(2);
  });

  test("one test shows its point and says a trend needs another", async ({ page }) => {
    await createPool(page);
    await logTest(page, ROUTINE);
    await page.goto("/pool/history");
    await expect(page.getByTestId("history-chart")).toHaveAttribute(
      "aria-label",
      /pH: one reading so far, 7\.8 pH\./,
    );
    await expect(page.getByTestId("chart-caption")).toContainText(
      "Log another test to see a trend.",
    );
    await expect(page.getByTestId("test-count")).toHaveText("Showing 1 of 1 test.");
  });

  test("lists ten at a time and says how many there are", async ({ page }) => {
    await createPool(page);
    await seedTests(page, 12);
    await page.goto("/pool/history");
    await expect(page.getByTestId("test-count")).toHaveText("Showing 10 of 12 tests.");
    await expect(page.getByTestId("test-row")).toHaveCount(10);
    await page.getByRole("button", { name: "Show 2 more" }).click();
    await expect(page.getByTestId("test-count")).toHaveText("Showing 12 of 12 tests.");
    await expect(page.getByTestId("test-row")).toHaveCount(12);
    await expect(page.getByRole("button", { name: /Show .* more/ })).toHaveCount(0);
    await expect(page.getByTestId("history-chart")).toHaveAttribute(
      "aria-label",
      /pH over 12 tests: from 7\.2 pH to 7\.75 pH\./,
    );
  });

  test("a damaged saved pool shows the error, not a chart", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("poolsmith.pool.v1", "{not json"));
    await page.goto("/pool/history");
    await expect(page.getByRole("button", { name: "Start over" })).toBeVisible();
  });
});
