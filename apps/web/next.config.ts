import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // api-client is a source-export workspace package; Next transpiles it.
  transpilePackages: ['@goodspeed/api-client'],
  typescript: { ignoreBuildErrors: false },
};

export default nextConfig;
