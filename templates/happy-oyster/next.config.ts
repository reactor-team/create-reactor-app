import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // StrictMode mounts every provider twice in development. ReactorProvider
  // (checked on @reactor-team/js-sdk 3.5.0) disposes its Reactor on the first
  // unmount and then reuses it, which throws "This Reactor was disposed" and
  // leaves the tab unable to connect. Production mounts once and is not
  // affected. Remove this line once the SDK handles the second mount.
  reactStrictMode: false,
  outputFileTracingRoot: process.cwd(),
};

export default nextConfig;
