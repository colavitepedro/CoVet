/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  compiler:
    process.env.NODE_ENV === "production"
      ? {
          removeConsole: {
            exclude: ["error"]
          }
        }
      : undefined,
  experimental: {
    optimizePackageImports: ["lucide-react"]
  }
};

export default nextConfig;
