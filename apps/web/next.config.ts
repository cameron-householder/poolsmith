import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The engine is a workspace package that ships compiled ESM.
  transpilePackages: ["@poolsmith/chem"],
};

export default nextConfig;
