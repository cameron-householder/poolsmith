import type { NextConfig } from "next";
import { SECURITY_HEADERS, missingProductionKeys } from "./src/config/deploy-env";

const missing = missingProductionKeys(process.env);
if (missing.length > 0) {
  throw new Error(
    `A production deploy needs ${missing.join(" and ")}. Add them in the host's environment variables (see docs/DEPLOY.md).`,
  );
}

const nextConfig: NextConfig = {
  // The engine is a workspace package that ships compiled ESM.
  transpilePackages: ["@poolsmith/chem"],
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;
