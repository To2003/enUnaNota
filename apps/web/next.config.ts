import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@lasaco/shared'],
  reactStrictMode: true,
};

export default nextConfig;
