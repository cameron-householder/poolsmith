import { expect, test } from "@playwright/test";
import { createPool } from "./helpers";

// Targets for a plaster pool on chlorine, from the engine (packages/chem/src/ranges.ts):
//   pH acceptable 7.2–7.8, ideal 7.4–7.6;  alkalinity ideal 80–120 ppm;
//   free chlorine (stabilizer unknown, so the stabilizer target of 40 ppm) ideal 3–6 ppm.

test.describe("log a test", () => {
  test("enter readings, see each against the pool's targets, save, and find the test on the pool", async ({
    page,
  }) => {
    await createPool(page);
    await expect(page.getByText("No tests yet")).toBeVisible();
    await page.getByRole("link", { name: "Log a test" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Log a test" })).toBeVisible();
    // Salt isn't asked for on a chlorine pool.
    await page.getByRole("button", { name: "More readings" }).click();
    await expect(page.getByLabel("Salt")).toHaveCount(0);
    await page.getByRole("button", { name: "Fewer readings" }).click();

    // Saving with nothing entered says so, in words.
    await page.getByRole("button", { name: "Save test" }).click();
    await expect(page.getByText("Enter at least one reading from your test kit.")).toBeVisible();

    // An impossible reading is flagged at the field.
    await page.getByLabel("pH", { exact: true }).fill("12");
    await page.getByLabel("pH", { exact: true }).blur();
    await expect(page.getByText("pH should be between 6 and 9.")).toBeVisible();

    // A low pH reads Low, with a word, and says where to aim.
    await page.getByLabel("pH", { exact: true }).fill("7.0");
    await expect(page.getByText("pH is low at 7.0. Aim for 7.4–7.6.")).toBeVisible();
    await expect(page.getByText("Low", { exact: true })).toBeVisible();

    await page.getByLabel("Free chlorine").fill("3");
    await expect(page.getByText("Free chlorine is good at 3 ppm.")).toBeVisible();
    await page.getByLabel("Alkalinity").fill("90");
    await expect(page.getByText("Alkalinity is good at 90 ppm.")).toBeVisible();

    // With pH 7.5, alkalinity 90, calcium 300 and 80 °F the engine's water balance is −0.02.
    await page.getByLabel("pH", { exact: true }).fill("7.5");
    await page.getByRole("button", { name: "More readings" }).click();
    await page.getByLabel("Calcium").fill("300");
    await page.getByLabel("Water temperature").fill("80");
    await expect(page.getByTestId("balance-live")).toHaveText("−0.02");

    await page.getByRole("button", { name: "Save test" }).click();

    // The saved result, then back on the pool as the latest test.
    await expect(page.getByRole("heading", { level: 1, name: "Test saved" })).toBeVisible();
    await expect(page.getByTestId("reading-pH")).toHaveText("7.5 pH");
    await expect(page.getByTestId("reading-saturationIndex")).toHaveText("−0.02");
    await page.getByRole("link", { name: "Back to your pool" }).click();

    const latest = page.getByRole("region", { name: "Latest test" });
    await expect(latest.getByTestId("reading-pH")).toHaveText("7.5 pH");
    await expect(latest.getByTestId("reading-freeChlorine")).toHaveText("3 ppm");
    await expect(latest.getByTestId("reading-temperatureF")).toHaveText("80 °F");
    await expect(latest.getByText(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/)).toBeVisible();

    // It is still there after a reload.
    await page.reload();
    await expect(
      page.getByRole("region", { name: "Latest test" }).getByTestId("reading-pH"),
    ).toHaveText("7.5 pH");
  });

  test("a salt pool is asked for salt", async ({ page }) => {
    await createPool(page, "salt");
    await page.getByRole("link", { name: "Log a test" }).click();
    await page.getByRole("button", { name: "More readings" }).click();
    await page.getByLabel("Salt").fill("3200");
    await expect(page.getByText("Salt is good at 3200 ppm.")).toBeVisible();
    await page.getByRole("button", { name: "Save test" }).click();
    await expect(page.getByTestId("reading-salt")).toHaveText("3200 ppm");
  });

  test("readings that contradict each other still save, with an explanation", async ({ page }) => {
    await createPool(page);
    await page.getByRole("link", { name: "Log a test" }).click();
    await page.getByLabel("pH", { exact: true }).fill("7.5");
    await page.getByLabel("Alkalinity").fill("20");
    await page.getByRole("button", { name: "More readings" }).click();
    await page.getByLabel("Stabilizer").fill("100");
    await page.getByLabel("Calcium").fill("300");
    await page.getByLabel("Water temperature").fill("80");
    await expect(page.getByText("one of the two readings is likely wrong")).toBeVisible();
    await page.getByRole("button", { name: "Save test" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Test saved" })).toBeVisible();
    await expect(page.getByText("We couldn't work out the water balance.")).toBeVisible();
  });

  test("with no pool yet, it sends you to set one up", async ({ page }) => {
    await page.goto("/pool/test");
    await expect(page.getByText("Set up your pool first")).toBeVisible();
    await page.getByRole("link", { name: "Set up your pool" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Set up your pool" })).toBeVisible();
  });
});
