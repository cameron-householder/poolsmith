import { expect, test } from "@playwright/test";
import { createPool } from "./helpers";

// Hand calculation behind the numbers below:
//   30 ft × 15 ft × 5 ft = 2,250 ft³;  2,250 × 7.48052 gal/ft³ = 16,831 gal → "16,800 gallons".

test.describe("pool profile", () => {
  test("a visitor sets up a pool, sees its volume and targets, and keeps it after a reload", async ({
    page,
  }) => {
    await page.goto("/pool");

    // First visit: straight to the form, no account, nothing focused.
    await expect(page.getByRole("heading", { level: 1, name: "Set up your pool" })).toBeVisible();
    await expect(page.getByLabel("Pool name")).not.toBeFocused();

    // Submitting empty flags every missing field, in words, and focuses the first.
    await page.getByRole("button", { name: "Save pool" }).click();
    await expect(page.getByText("Give your pool a name")).toBeVisible();
    await expect(page.getByText("Enter the length in feet.")).toBeVisible();
    await expect(page.getByText("Enter the average depth in feet.")).toBeVisible();
    await expect(page.getByLabel("Pool name")).toBeFocused();

    // An impossible reading is flagged at the field, before the form is sent.
    await page.getByLabel("Length").fill("3000");
    await page.getByLabel("Length").blur();
    await expect(page.getByText("Length should be between 1 and 200 ft.")).toBeVisible();

    // A ZIP code is optional, but when given it must be five digits.
    await page.getByLabel("ZIP code").fill("7303");
    await page.getByLabel("ZIP code").blur();
    await expect(page.getByText("Enter a 5-digit ZIP code")).toBeVisible();
    await page.getByLabel("ZIP code").fill("73034");

    await page.getByLabel("Pool name").fill("Backyard pool");
    await page.getByLabel("Length").fill("30");
    await page.getByLabel("Width").fill("15");
    await page.getByLabel("Average depth").fill("5");

    // The volume appears as the form fills in.
    await expect(page.getByTestId("volume-preview")).toHaveText("16,800 gallons");

    await page.getByRole("button", { name: "Save pool" }).click();

    // The profile: name, volume with its unit, and what to aim for with units.
    await expect(page.getByRole("heading", { level: 1, name: "Backyard pool" })).toBeVisible();
    await expect(page.getByTestId("volume")).toHaveText("16,800 gallons");
    await expect(page.getByText("73034")).toBeVisible();
    await expect(page.getByTestId("aim-pH")).toHaveText("7.4–7.6 pH");
    await expect(page.getByTestId("aim-totalAlkalinity")).toHaveText("80–120 ppm");
    await expect(page.getByTestId("aim-calciumHardness")).toHaveText("250–450 ppm");
    await expect(page.getByTestId("aim-saturationIndex")).toHaveText("−0.3 to 0.3");

    // It is still there after a reload.
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Backyard pool" })).toBeVisible();
    await expect(page.getByTestId("volume")).toHaveText("16,800 gallons");
  });

  test("buttons and button-links show the pointing hand", async ({ page }) => {
    await page.goto("/pool");
    await expect(page.getByRole("button", { name: "Save pool" })).toHaveCSS("cursor", "pointer");
    await createPool(page);
    await expect(page.getByRole("button", { name: "Edit" })).toHaveCSS("cursor", "pointer");
    await expect(page.getByRole("link", { name: "Log a test" })).toHaveCSS("cursor", "pointer");
  });

  test("editing a pool changes its volume and its targets", async ({ page }) => {
    await page.goto("/pool");
    await page.getByLabel("Pool name").fill("Backyard pool");
    await page.getByLabel("Length").fill("30");
    await page.getByLabel("Width").fill("15");
    await page.getByLabel("Average depth").fill("5");
    await page.getByRole("button", { name: "Save pool" }).click();
    await expect(page.getByTestId("volume")).toHaveText("16,800 gallons");

    await page.getByRole("button", { name: "Edit" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Edit your pool" })).toBeVisible();

    // Cancel leaves the pool as it was.
    await page.getByLabel("Pool name").fill("Changed my mind");
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Backyard pool" })).toBeVisible();

    // Round, 20 ft across, 4 ft deep, vinyl with a salt system:
    //   π/4 × 20² = 314.16 ft²;  × 4 = 1,256.6 ft³;  × 7.48052 = 9,401 gal → "9,400 gallons".
    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByRole("radio", { name: "Round" }).check();
    await page.getByLabel("Diameter").fill("20");
    await page.getByLabel("Average depth").fill("4");
    await page.getByRole("radio", { name: "Vinyl liner" }).check();
    await page.getByRole("radio", { name: /Salt system/ }).check();
    await page.getByRole("button", { name: "Save pool" }).click();

    await expect(page.getByTestId("volume")).toHaveText("9,400 gallons");
    await expect(page.getByTestId("aim-salt")).toHaveText("2,700–3,400 ppm");
    await expect(page.getByTestId("aim-calciumHardness")).toHaveText("150–300 ppm");
  });

  test("damaged saved data shows an error and a way to start over", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("poolsmith.pool.v1", "{not json"));
    await page.goto("/pool");
    await expect(
      page.getByRole("alert").filter({ hasText: "We couldn't read your saved pool" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Start over" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Set up your pool" })).toBeVisible();
  });
});
