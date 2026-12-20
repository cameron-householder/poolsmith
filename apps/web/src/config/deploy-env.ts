/**
 * A production deploy without the database's keys would not fail: the app falls back to keeping
 * each visitor's pool in their own browser, and nobody would notice until a pool went missing on
 * another phone. So the build refuses it. Previews and local builds may run without keys.
 */
export function missingProductionKeys(env: Record<string, string | undefined>): string[] {
  if (env.VERCEL_ENV !== "production") return [];
  return ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"].filter(
    (name) => !env[name]?.trim(),
  );
}

/** Security headers for every page. No script policy yet: Next.js inlines scripts it needs. */
export const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];
