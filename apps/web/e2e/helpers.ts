import { expect, type Page } from "@playwright/test";

/** Creates a 30 × 15 ft, 5 ft deep plaster pool (16,800 gallons) and lands on its profile. */
export async function createPool(page: Page, sanitizer: "chlorine" | "salt" = "chlorine") {
  await page.goto("/pool");
  await page.getByLabel("Pool name").fill("Backyard pool");
  await page.getByLabel("Length").fill("30");
  await page.getByLabel("Width").fill("15");
  await page.getByLabel("Average depth").fill("5");
  if (sanitizer === "salt") await page.getByRole("radio", { name: /Salt system/ }).check();
  await page.getByRole("button", { name: "Save pool" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Backyard pool" })).toBeVisible();
}
