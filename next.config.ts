import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // API types are generated from the specs contract; no runtime rewrites to the backend.
};

export default nextConfig;
