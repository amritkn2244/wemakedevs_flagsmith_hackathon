/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    optimizePackageImports: ['@flagsmith/flagsmith'],
  },
};

module.exports = nextConfig;