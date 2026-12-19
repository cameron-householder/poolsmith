import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

/**
 * End-to-end tests run against the production build. Phone first: every flow runs on a phone
 * screen, then again on a desktop. CI builds before it tests, so it only starts the server.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  // Each worker runs a browser and an accessibility scan; Playwright's default (half the cores)
  // ran a many-core machine out of memory.
  workers: 4,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: process.env.CI
      ? `npx next start -p ${PORT}`
      : `npm run build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    // Tests use the browser-storage backend, never the real database, even when .env.local has
    // the project keys: an empty value here wins over the file.
    env: { NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "" },
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
