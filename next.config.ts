import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  serverExternalPackages: ['serialport', '@serialport/bindings-cpp', '@serialport/bindings-interface'],
};

export default nextConfig;
