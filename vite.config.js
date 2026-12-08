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
      outDir: "dist",
    },
    server: {
      port: 5174,
      fs: {
        allow: [root, path.resolve(root, "../design.archive")],
      },
    },
  };
});
