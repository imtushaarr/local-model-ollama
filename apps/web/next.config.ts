import path from "node:path";
import type { NextConfig } from "next";

// Set when building the container image.
const standalone = process.env.NEXT_OUTPUT === "standalone";
// Read while building: the rewrite below is fixed into the build.
if (standalone && !process.env.API_URL) {
  throw new Error("API_URL must be set when building for deployment");
}
const apiUrl = process.env.API_URL ?? "http://127.0.0.1:4000";

const dev = process.env.NODE_ENV === "development";
// Inline scripts are Next's own and the theme script; nonces would give up prerendering.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  ...(standalone && {
    output: "standalone" as const,
    outputFileTracingRoot: path.join(__dirname, "../../"),
  }),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Not for /api, which sets its own.
  async headers() {
    return [{ source: "/((?!api/).*)", headers: securityHeaders }];
  },
  async redirects() {
    return [{ source: "/", destination: "/dashboard", permanent: false }];
  },
  // The browser calls /api on the web origin; Next forwards it to NestJS.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
