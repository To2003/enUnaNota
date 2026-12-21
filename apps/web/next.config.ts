import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@lasaco/shared'],
  reactStrictMode: true,
  // The repo already has CLAUDE.md and skills; don't generate AGENTS.md on dev.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
