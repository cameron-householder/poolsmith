import { expect, test } from "@playwright/test";
import { ROUTINE, createPool, logTest } from "./helpers";

// The engine does the chemistry and has its own reference tests (packages/chem). These tests check
// that the screen shows its plan faithfully: in order, with units, waits, the label notice, and the
// stops. The pool is 16,831 gallons; for the routine test the engine plans acid for the high pH,
// then chlorine for the low free chlorine.

test.describe("the treatment plan", () => {
  test("lists the steps in order, with amounts, waits and the label notice, and keeps them after a reload", async ({
    page,
  }) => {
    await createPool(page);
    await logTest(page, ROUTINE);
    await page.getByRole("link", { name: "See your plan" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Your plan" })).toBeVisible();
    await expect(page.getByText("Follow the product label")).toBeVisible();
    await expect(
      page.getByText("If the label and this plan disagree, follow the label."),
    ).toBeVisible();

    // In order: acid first, chlorine second, never together.
    const steps = page.getByRole("listitem").filter({ has: page.getByTestId("step-amount") });
    await expect(steps).toHaveCount(2);
    await expect(steps.nth(0)).toContainText("Add Muriatic acid 31.45%");
    await expect(steps.nth(1)).toContainText("Add Liquid chlorine 12.5%");
    await expect(steps.nth(0).getByTestId("step-amount")).toHaveText("16 fl oz");
    await expect(steps.nth(1).getByTestId("step-amount")).toHaveText("1.5 qt");
    await expect(steps.nth(0)).toContainText("pH 7.8 → 7.5");
    await expect(steps.nth(1)).toContainText("Free chlorine 1.5 → 4.5 ppm");
    await expect(steps.nth(0)).toContainText("Then wait 5 minutes, pump running.");
    await expect(steps.nth(1)).toContainText("Then wait 30 minutes, pump running.");
    await expect(steps.nth(0)).toContainText("Never mix acid and chlorine");

    // It says why acid and chlorine are apart.
    await expect(page.getByText("Acid and chlorine are separate steps on purpose.")).toBeVisible();

    // Where it should end up, with units; and what it assumed.
    await expect(page.getByTestId("reading-pH")).toHaveText("7.5 pH");
    await expect(page.getByTestId("reading-freeChlorine")).toHaveText("4.5 ppm");
    await expect(
      page.getByText(/For 16,800 gallons, using Liquid chlorine 12.5% and Muriatic acid 31.45%/),
    ).toBeVisible();
    await expect(page.getByText(/If your products are a different strength/)).toBeVisible();

    // The same plan after a reload.
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Your plan" })).toBeVisible();
    await expect(page.getByTestId("step-amount").first()).toHaveText("16 fl oz");
  });

  test("chlorine above the shock level stops the plan with 'don't swim', in words with units", async ({
    page,
  }) => {
    await createPool(page);
    await logTest(page, {
      pH: "7.5",
      freeChlorine: "25",
      alkalinity: "90",
      stabilizer: "40",
      calcium: "300",
      temperature: "82",
    });
    await page.getByRole("link", { name: "See your plan" }).click();

    const stop = page.getByRole("alert").filter({ hasText: "Don't swim yet" });
    await expect(stop).toBeVisible();
    await expect(stop).toContainText("Free chlorine is 25 ppm, above the 16 ppm shock level");
    await expect(page.getByTestId("step-amount")).toHaveCount(0);
  });

  test("a green pool gets the shock plan and an offer of a pro", async ({ page }) => {
    await createPool(page);
    await logTest(page, {
      pH: "7.6",
      freeChlorine: "0",
      alkalinity: "90",
      stabilizer: "40",
      calcium: "300",
      temperature: "82",
      water: "Green",
    });
    await page.getByRole("link", { name: "See your plan" }).click();

    await expect(page.getByRole("heading", { name: /Brush the pool/ })).toBeVisible();
    await expect(page.getByText("A pro could save you days")).toBeVisible();
    await expect(page.getByText("Follow the product label")).toBeVisible();
  });

  test("balanced water needs nothing added", async ({ page }) => {
    await createPool(page);
    await logTest(page, {
      pH: "7.5",
      freeChlorine: "4",
      alkalinity: "100",
      stabilizer: "40",
      calcium: "350",
      temperature: "80",
    });
    await page.getByRole("link", { name: "See your plan" }).click();
    await expect(page.getByText("Nothing to add right now")).toBeVisible();
    await expect(page.getByTestId("step-amount")).toHaveCount(0);
  });

  test("with no test yet, it asks for one", async ({ page }) => {
    await createPool(page);
    await page.goto("/pool/plan");
    await expect(page.getByText("No plan yet")).toBeVisible();
    await page.getByRole("link", { name: "Log a test" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Log a test" })).toBeVisible();
  });

  test("the pool page links to the plan once there is a test", async ({ page }) => {
    await createPool(page);
    await expect(page.getByRole("link", { name: "See your plan" })).toHaveCount(0);
    await logTest(page, ROUTINE);
    await page.getByRole("link", { name: "Back to your pool" }).click();
    await page.getByRole("link", { name: "See your plan" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your plan" })).toBeVisible();
  });
});
