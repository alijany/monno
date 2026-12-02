import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { clarityMisconfigured } from "./src/config/features.config";

// Points the plugin at this project's file naming convention rather than the
// library default (`./src/i18n/request.ts`).
const withNextIntl = createNextIntlPlugin("./src/i18n/i18n.request.ts");

// Analytics is optional, so a bad id must not fail the build, but it must not
// switch analytics off silently either.
if (clarityMisconfigured) {
  console.warn(
    "NEXT_PUBLIC_CLARITY_PROJECT_ID is not a Clarity project id; analytics is off. Set the real id, or leave it empty.",
  );
}

const nextConfig: NextConfig = {
  images: {
    domains: ['*'],
  },
  output: 'standalone',
  // The dev server only trusts `localhost` by default, so requests carrying an
  // `Origin: http://127.0.0.1...` header get a 403 and every `_next/static`
  // chunk fails to load — the page renders as server HTML with no JS. Browsers
  // send that header where curl does not, so a 200 from curl hides it. Both
  // documented devcontainer entrypoints (nginx on :80 and the direct :8000
  // port) are 127.0.0.1, so it has to be trusted explicitly. Dev-only setting.
  // `*.localhost` is the local partner-storefront host class
  // (`<slug>.localhost:8000` with STOREFRONT_PARENT_HOST=localhost:8000).
  allowedDevOrigins: ['127.0.0.1', '*.localhost'],
  // A storefront's "View and book" opens the attribution claim on the main
  // site's own host, which sets a cookie and answers a relative redirect. nginx
  // serves that path in production and the devcontainer; host development has
  // no proxy, so without this the link is a 404 there.
  async rewrites() {
    const api = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '');
    if (process.env.NODE_ENV === 'production' || !api?.startsWith('http')) {
      return [];
    }
    return [
      {
        source: '/api/v1/public/partner-attribution/:path*',
        destination: `${api}/public/partner-attribution/:path*`,
      },
    ];
  },
};

export default withNextIntl(nextConfig);
