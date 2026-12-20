import type { NextConfig } from "next";

// Login is required unless DISABLE_AUTH=true is set for a demo.
const authDisabled = process.env.DISABLE_AUTH === "true";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["*.ngrok-free.app", "*.ngrok.io", "*.ngrok.app"],
  serverExternalPackages: ["unpdf"],
  env: {
    DISABLE_AUTH: authDisabled ? "true" : "false",
    NEXT_PUBLIC_DISABLE_AUTH: authDisabled ? "true" : "false",
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
