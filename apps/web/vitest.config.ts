import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    // The in-memory Postgres (src/test/db) is WASM and memory-hungry. On a many-core machine the
    // default of one worker per core crashed its worker (exit 134) under load. Also on Windows:
    // starting tests the instant a `next build` ends can crash that worker (4 of 10 runs; 0 of 8
    // with a 20 s pause). Memory is still being returned. Not a test bug; CI is unaffected.
    maxWorkers: 4,
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
