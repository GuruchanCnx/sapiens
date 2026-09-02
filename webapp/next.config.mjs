/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // node:sqlite is a Node builtin exposed behind the `node:` prefix; keep it out of the
  // bundler and load it from the Node runtime of route handlers / server components.
  serverExternalPackages: ['node:sqlite'],
  experimental: {
    serverActions: {
      bodySizeLimit: '12mb',
    },
  },
};

export default nextConfig;
