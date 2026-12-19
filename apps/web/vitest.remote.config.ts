import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import { fileURLToPath } from "node:url";

// The by-hand check against the real project (src/test/remote). Reads apps/web/.env.local.
export default defineConfig(({ mode }) => ({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["src/test/remote/*.remote.ts"],
    env: loadEnv(mode, process.cwd(), ""),
    testTimeout: 30_000,
  },
}));
