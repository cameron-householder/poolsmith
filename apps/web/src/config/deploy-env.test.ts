import { describe, expect, it } from "vitest";
import { SECURITY_HEADERS, missingProductionKeys } from "./deploy-env";

const keys = {
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_example",
};

describe("missingProductionKeys", () => {
  it("names each key a production deploy lacks", () => {
    expect(missingProductionKeys({ VERCEL_ENV: "production" })).toEqual([
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    ]);
    expect(
      missingProductionKeys({ VERCEL_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "https://x" }),
    ).toEqual(["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]);
  });

  it("treats a blank key as missing", () => {
    expect(
      missingProductionKeys({ VERCEL_ENV: "production", ...keys, NEXT_PUBLIC_SUPABASE_URL: "  " }),
    ).toEqual(["NEXT_PUBLIC_SUPABASE_URL"]);
  });

  it("passes a production deploy that has both", () => {
    expect(missingProductionKeys({ VERCEL_ENV: "production", ...keys })).toEqual([]);
  });

  it("lets previews and local builds run without keys", () => {
    expect(missingProductionKeys({ VERCEL_ENV: "preview" })).toEqual([]);
    expect(missingProductionKeys({})).toEqual([]);
  });
});

describe("SECURITY_HEADERS", () => {
  it("stops sniffing and framing, trims the referrer and turns off the sensors", () => {
    const byKey = Object.fromEntries(SECURITY_HEADERS.map((h) => [h.key, h.value]));
    expect(byKey["X-Content-Type-Options"]).toBe("nosniff");
    expect(byKey["X-Frame-Options"]).toBe("DENY");
    expect(byKey["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(byKey["Permissions-Policy"]).toContain("camera=()");
  });
});
