import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// Points the plugin at this project's file naming convention rather than the
// library default (`./src/i18n/request.ts`).
const withNextIntl = createNextIntlPlugin("./src/i18n/i18n.request.ts");

const nextConfig: NextConfig = {
  images: {
    domains: ['*'],
  },
  output: 'standalone',
};

export default withNextIntl(nextConfig);
