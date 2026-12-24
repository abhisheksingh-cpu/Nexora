/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Avoid spawning many build workers on free-tier / small-memory machines.
  experimental: { cpus: 1 },
  // StaticFiles(html=True) serves exported route folders through their index.html files.
  // Keep this enabled only for the Docker static-export build.
  ...(process.env.NEXT_EXPORT ? { output: "export", trailingSlash: true } : {}),
};

export default nextConfig;
