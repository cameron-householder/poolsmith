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

export interface TestInput {
  pH?: string;
  freeChlorine?: string;
  alkalinity?: string;
  stabilizer?: string;
  calcium?: string;
  temperature?: string;
  water?: "Clear" | "Cloudy" | "Green";
}

/** From the pool page: logs a test, saves it, and lands on the "Test saved" screen. */
export async function logTest(page: Page, input: TestInput) {
  await page.getByRole("link", { name: "Log a test" }).click();
  if (input.pH) await page.getByLabel("pH", { exact: true }).fill(input.pH);
  if (input.freeChlorine) await page.getByLabel("Free chlorine").fill(input.freeChlorine);
  if (input.alkalinity) await page.getByLabel("Alkalinity").fill(input.alkalinity);
  if (input.stabilizer || input.calcium || input.temperature) {
    await page.getByRole("button", { name: "More readings" }).click();
    if (input.stabilizer) await page.getByLabel("Stabilizer").fill(input.stabilizer);
    if (input.calcium) await page.getByLabel("Calcium").fill(input.calcium);
    if (input.temperature) await page.getByLabel("Water temperature").fill(input.temperature);
  }
  if (input.water) await page.getByRole("radio", { name: new RegExp(input.water) }).check();
  await page.getByRole("button", { name: "Save test" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Test saved" })).toBeVisible();
}

/** The routine case: pH high, free chlorine under the minimum for 40 ppm of stabilizer. */
export const ROUTINE: TestInput = {
  pH: "7.8",
  freeChlorine: "1.5",
  alkalinity: "90",
  stabilizer: "40",
  calcium: "300",
  temperature: "82",
};

/** Puts `count` saved tests in this browser, one a day ending today, pH rising 0.05 a day. */
export async function seedTests(page: Page, count: number) {
  await page.evaluate((n) => {
    const day = 86_400_000;
    const tests = Array.from({ length: n }, (_, i) => ({
      testedAt: new Date(Date.now() - (n - 1 - i) * day).toISOString(),
      readings: { pH: Math.round((7.2 + i * 0.05) * 100) / 100, freeChlorine: 3 },
    }));
    window.localStorage.setItem("poolsmith.tests.v1", JSON.stringify(tests));
  }, count);
  await page.reload();
}
