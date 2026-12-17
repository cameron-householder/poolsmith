import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// WCAG 2.0/2.1/2.2 A and AA rules. Every screen is scanned in each state it can be in,
// in both themes (docs/DESIGN.md §14).
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(
    violations.map(
      (v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(" ")).join(", ")})`,
    ),
  ).toEqual([]);
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`accessibility, ${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test("home", async ({ page }) => {
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1, name: "Poolsmith" })).toBeVisible();
      await expectNoViolations(page);
    });

    test("pool profile: set up, with errors showing", async ({ page }) => {
      await page.goto("/pool");
      await expect(page.getByRole("heading", { level: 1, name: "Set up your pool" })).toBeVisible();
      await expectNoViolations(page);
      await page.getByRole("button", { name: "Save pool" }).click();
      await expect(page.getByText("Give your pool a name")).toBeVisible();
      await expectNoViolations(page);
    });

    test("pool profile: saved pool and edit form", async ({ page }) => {
      await page.goto("/pool");
      await page.getByLabel("Pool name").fill("Backyard pool");
      await page.getByLabel("Length").fill("30");
      await page.getByLabel("Width").fill("15");
      await page.getByLabel("Average depth").fill("5");
      await page.getByRole("button", { name: "Save pool" }).click();
      await expect(page.getByTestId("volume")).toBeVisible();
      await expectNoViolations(page);
      await page.getByRole("button", { name: "Edit" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Edit your pool" })).toBeVisible();
      await expectNoViolations(page);
    });

    test("pool profile: error state", async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem("poolsmith.pool.v1", "{not json"));
      await page.goto("/pool");
      await expect(page.getByRole("button", { name: "Start over" })).toBeVisible();
      await expectNoViolations(page);
    });
  });
}
