import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
// Browser talks to Supabase directly for uploads, signed file URLs (img/video/audio/PDF iframe) and auth.
const supabase = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321").origin;
const https = supabase.startsWith("https:");

// Static CSP: nonces need fully dynamic rendering, which Cache Components / partial prerendering rule out
// (node_modules/next/dist/docs/app/guides/content-security-policy.md), so inline scripts stay allowed.
// shortcut: script-src keeps 'unsafe-inline'; move to experimental.sri or nonces if PPR is ever dropped.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' blob: data: ${supabase}`,
  `media-src 'self' blob: ${supabase}`,
  "font-src 'self'",
  `connect-src 'self' ${supabase}${isDev ? " ws: wss:" : ""}`,
  `frame-src ${supabase}`,
  "object-src 'none'",
  "base-uri 'self'",
  `form-action 'self' ${supabase} https://accounts.google.com`,
  "frame-ancestors 'none'",
  "worker-src 'self' blob:",
  ...(https ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(https ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
