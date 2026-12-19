/** @type {import('next').NextConfig} */
const nextConfig = {
  // Excalidraw (used by the /exc app) ships untranspiled ESM in places; let
  // Next transpile it so the marketing site + /exc build together.
  transpilePackages: ["@excalidraw/excalidraw"],
  // NEXT_DIST_DIR lets a verification build run alongside `next dev`
  // without overwriting the dev server's .next folder.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  // The homepage's pictures never change under one version folder.
  async headers() {
    if (process.env.NODE_ENV !== "production") return [];
    return [{ source: "/story/v1/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }];
  },
  // Old resume URLs keep working.
  async redirects() {
    return [
      { source: "/resume.pdf", destination: "/Jay_Pokharna_Resume.pdf", permanent: false },
      { source: "/data/:file*", destination: "/Jay_Pokharna_Resume.pdf", permanent: false },
    ];
  },
};

export default nextConfig;
