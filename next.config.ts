import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // One self-contained server bundle, so the Docker image stays small.
  output: "standalone",
  // The local database is data, not code: never copy it into the bundle.
  outputFileTracingExcludes: { "*": ["./data/**"] },
};

export default nextConfig;
