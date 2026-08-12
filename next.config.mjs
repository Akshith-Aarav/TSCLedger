/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Payment proof screenshots can be a few MB — allow larger server-action bodies
    serverActions: { bodySizeLimit: "12mb" },
  },
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
