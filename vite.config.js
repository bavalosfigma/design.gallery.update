import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";

const repoName = "design.gallery";
const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const forGithubPages =
    mode === "production" && process.env.GITHUB_PAGES === "true";

  return {
    root: ".",
    publicDir: "public",
    base: forGithubPages ? `/${repoName}/` : "/",
    build: {
      ...(mode === "cms" && { target: "es2022" }),
      outDir: "dist",
    },
    server: {
      port: 5174,
      watch: { ignored: ["**/cms/**"] },
      proxy: mode === "cms" ? { "/api/": "http://127.0.0.1:3100" } : undefined,
      fs: {
        // The CMS has its own server. Keep its database, build and credentials private.
        deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/cms/**"],
        allow: [root, path.resolve(root, "../design.archive")],
      },
    },
  };
});
