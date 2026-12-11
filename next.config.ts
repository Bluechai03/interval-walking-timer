import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";

// Headers for every page and route. Strut uses no camera, microphone or location and is never shown
// inside another site's frame, so those are switched off for the browser. A Content-Security-Policy
// is not here yet: it needs the page's own inline scripts allowed with a nonce, and is its own change.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default withWorkflow(nextConfig);
