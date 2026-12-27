import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    const backend = process.env.TWIGGY_SERVER_URL;
    if (!backend || process.env.NEXT_PUBLIC_SERVER_URL !== '/commerce') return [];
    return [{ source: '/commerce/api/:path*', destination: backend + '/api/:path*' }];
  },
  turbopack: {
    root: __dirname,
  },
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
