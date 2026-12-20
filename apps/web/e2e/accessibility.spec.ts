import AxeBuilder from "@axe-core/playwright";
import { ROUTINE, createPool, logTest, seedTests } from "./helpers";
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

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`accessibility of logging a test, ${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test("the form with readings and statuses showing, and the saved result", async ({ page }) => {
      await createPool(page);
      await page.getByRole("link", { name: "Log a test" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Log a test" })).toBeVisible();
      await expectNoViolations(page);

      await page.getByLabel("pH", { exact: true }).fill("7.0");
      await page.getByLabel("Free chlorine").fill("3");
      await page.getByLabel("Alkalinity").fill("140");
      await page.getByRole("button", { name: "More readings" }).click();
      await page.getByLabel("Calcium").fill("300");
      await page.getByLabel("Water temperature").fill("80");
      await expect(page.getByTestId("balance-live")).toBeVisible();
      await expectNoViolations(page);

      await page.getByLabel("pH", { exact: true }).fill("12");
      await page.getByLabel("pH", { exact: true }).blur();
      await expect(page.getByText("pH should be between 6 and 9.")).toBeVisible();
      await expectNoViolations(page);

      await page.getByLabel("pH", { exact: true }).fill("7.0");
      await page.getByRole("button", { name: "Save test" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Test saved" })).toBeVisible();
      await expectNoViolations(page);

      await page.getByRole("link", { name: "Back to your pool" }).click();
      await expect(page.getByRole("region", { name: "Latest test" })).toBeVisible();
      await expectNoViolations(page);
    });

    test("no pool yet", async ({ page }) => {
      await page.goto("/pool/test");
      await expect(page.getByText("Set up your pool first")).toBeVisible();
      await expectNoViolations(page);
    });
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`accessibility of the plan, ${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test("a plan with steps, and a plan that stops", async ({ page }) => {
      await createPool(page);
      await logTest(page, ROUTINE);
      await page.getByRole("link", { name: "See your plan" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Your plan" })).toBeVisible();
      await expect(page.getByTestId("step-amount").first()).toBeVisible();
      await expectNoViolations(page);

      await page.getByRole("link", { name: "Done" }).click();
      await logTest(page, { ...ROUTINE, freeChlorine: "25", pH: "7.5" });
      await page.getByRole("link", { name: "See your plan" }).click();
      await expect(page.getByRole("alert").filter({ hasText: "Don't swim yet" })).toBeVisible();
      await expectNoViolations(page);
    });

    test("no plan yet", async ({ page }) => {
      await createPool(page);
      await page.goto("/pool/plan");
      await expect(page.getByText("No plan yet")).toBeVisible();
      await expectNoViolations(page);
    });
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`accessibility of history, ${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test("the chart with its list, and each empty state", async ({ page }) => {
      await page.goto("/pool/history");
      await expect(page.getByText("No history yet")).toBeVisible();
      await expectNoViolations(page);

      await createPool(page);
      await page.goto("/pool/history");
      await expect(page.getByText("No tests yet")).toBeVisible();
      await expectNoViolations(page);

      await seedTests(page, 12);
      await page.goto("/pool/history");
      await expect(page.getByTestId("history-chart")).toBeVisible();
      await expectNoViolations(page);
      await page.getByRole("button", { name: "Show 2 more" }).click();
      await expectNoViolations(page);
    });
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`accessibility of the guides, ${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test("the index and every guide, with a box ticked", async ({ page }) => {
      await page.goto("/guides");
      await expect(page.getByRole("heading", { level: 1, name: "Season guides" })).toBeVisible();
      await expectNoViolations(page);
      for (const slug of ["opening", "summer", "closing"]) {
        await page.goto(`/guides/${slug}`);
        await expect(page.getByTestId("guide-progress")).toBeVisible();
        await expectNoViolations(page);
        await page.getByRole("checkbox").first().check();
        await expect(page.getByRole("button", { name: "Start again" })).toBeVisible();
        await expectNoViolations(page);
      }
    });
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`accessibility of the home page, ${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test("for a new visitor and for someone with a pool", async ({ page }) => {
      await page.goto("/");
      await expect(page.getByRole("link", { name: "Set up your pool" })).toBeVisible();
      await expectNoViolations(page);
      await createPool(page);
      await page.goto("/");
      await expect(page.getByRole("link", { name: "Log a test" })).toBeVisible();
      await expectNoViolations(page);
    });
  });
}
