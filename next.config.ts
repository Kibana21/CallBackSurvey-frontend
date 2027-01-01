import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // The dev-tools badge injects inline styles that our strict CSP blocks, so it rendered as
  // stray text ("Drag to move the badge…"). Errors still surface; only the idle badge is hidden.
  devIndicators: false,
  // Tailwind CSS v4 through Turbopack (Next 16 guidance). Compiled to a static stylesheet, so the
  // CSP `style-src 'self' 'nonce-…'` stays strict.
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"] },
    },
  },
  // API types are generated from the specs contract; no runtime rewrites to the backend.
};

export default nextConfig;
