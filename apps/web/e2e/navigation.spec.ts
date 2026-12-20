import { expect, test } from "@playwright/test";
import { createPool, logTest, ROUTINE } from "./helpers";

// One header on every page: the name goes home, and Pool and Guides go to their sections.

test.describe("navigation", () => {
  test("every page has the header, and the way back home and to the guides", async ({ page }) => {
    await createPool(page);
    await logTest(page, ROUTINE);

    for (const path of [
      "/",
      "/pool",
      "/pool/test",
      "/pool/plan",
      "/pool/history",
      "/guides",
      "/guides/opening",
    ]) {
      await page.goto(path);
      const nav = page.getByRole("navigation", { name: "Main" });
      await expect(nav, path).toBeVisible();
      await expect(nav.getByRole("link", { name: "Poolsmith" }), path).toHaveAttribute("href", "/");
      await expect(nav.getByRole("link", { name: "Pool", exact: true }), path).toBeVisible();
      await expect(nav.getByRole("link", { name: "Guides", exact: true }), path).toBeVisible();
    }
  });

  test("from deep in the pool, the header leads to the guides and back home", async ({ page }) => {
    await createPool(page);
    await page.goto("/pool/history");
    const nav = page.getByRole("navigation", { name: "Main" });

    await nav.getByRole("link", { name: "Guides", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Season guides" })).toBeVisible();

    await nav.getByRole("link", { name: "Poolsmith" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Poolsmith" })).toBeVisible();

    await nav.getByRole("link", { name: "Pool", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Backyard pool" })).toBeVisible();
  });

  test("marks the current place, including the pages inside it", async ({ page }) => {
    await createPool(page);
    const nav = page.getByRole("navigation", { name: "Main" });
    const pool = nav.getByRole("link", { name: "Pool", exact: true });
    const guides = nav.getByRole("link", { name: "Guides", exact: true });

    await page.goto("/pool/history");
    await expect(pool).toHaveAttribute("aria-current", "page");
    await expect(guides).not.toHaveAttribute("aria-current", "page");

    await page.goto("/guides/summer");
    await expect(guides).toHaveAttribute("aria-current", "page");
    await expect(pool).not.toHaveAttribute("aria-current", "page");

    await page.goto("/");
    await expect(nav.getByRole("link", { name: "Poolsmith" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(pool).not.toHaveAttribute("aria-current", "page");
  });

  test("the header's links are comfortable to tap", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main" });
    for (const link of await nav.getByRole("link").all()) {
      const box = await link.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
  });

  test("home asks a new visitor to set up a pool, and takes someone with one to it", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Set up your pool" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Log a test" })).toHaveCount(0);

    await createPool(page);
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Your pool" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Set up your pool" })).toHaveCount(0);
    await page.getByRole("link", { name: "Log a test" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Log a test" })).toBeVisible();
  });
});
