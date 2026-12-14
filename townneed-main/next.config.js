/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // Next 15.5's development segment explorer can emit a broken client
    // manifest under Webpack after Fast Refresh. Keep the dev overlay, but
    // disable only the unstable explorer that causes this runtime crash.
    devtoolSegmentExplorer: false,
  },
  distDir: process.env.NEXT_DIST_DIR || ".next",
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
