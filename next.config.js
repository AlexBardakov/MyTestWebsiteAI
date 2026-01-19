/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
async rewrites() {
    return [
      { source: '/uploads/:path*', destination: '/api/uploads/:path*' },
    ];
  },
env: {
    NEXT_PUBLIC_TELEGRAM_BOT: process.env.TELEGRAM_BOT_USERNAME,
  },
  async redirects() {
    return [
      {
        source: '/',
        destination: '/catalog', // ← поменяй путь, если каталог у тебя другой
        permanent: true,         // true = 308 Permanent Redirect
      },
    ];
  },
};

module.exports = nextConfig;
