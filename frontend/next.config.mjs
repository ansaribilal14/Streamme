/** @type {import('next').NextConfig} */

// Backend URL for server-side proxy.
// In Docker/Coolify: http://backend:4000 (internal Docker network)
// In local dev: http://localhost:4000
const BACKEND_URL = process.env.BACKEND_URL || process.env.CS3_BRIDGE_URL || 'http://localhost:4000';

const nextConfig = {
  reactStrictMode: true,
  // Produce a self-contained .next/standalone folder — no need to copy
  // node_modules to the runner image. Saves ~500MB and starts faster.
  output: 'standalone',
  // Allow next/image to load TMDB and other image hosts
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'image.tmdb.org' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: '**' },
    ],
    unoptimized: true,
  },
  // Server-side proxy: browser hits /api/* on the frontend origin,
  // Next.js server forwards each request to the backend container.
  // This means we don't need nginx, and CORS is a non-issue (same origin).
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${BACKEND_URL}/api/:path*`,
      },
    ];
  },
  // Build without network access — don't try to fetch Google Fonts at build time.
  // (Handled via <link> in app/layout.tsx instead.)
  experimental: {
    esmExternals: false,
  },
  // Don't fail the build on TypeScript warnings
  typescript: {
    ignoreBuildErrors: false,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
