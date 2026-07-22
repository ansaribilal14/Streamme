/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Allow next/image to load TMDB and other image hosts
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'image.tmdb.org' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: '**' },
    ],
    unoptimized: true,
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
