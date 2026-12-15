import path from "path";
import { fileURLToPath } from "url";
import { defineConfig, mergeConfig } from "vite";
import { attachCursors } from "./server/cursors.js";

function configureCursors(server) {
  if (server.httpServer) attachCursors(server.httpServer);
}

const repoName = "design.gallery";
const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const forGithubPages =
    mode === "production" && process.env.GITHUB_PAGES === "true";

  // Keep the relay plugin alongside any plugins provided by the CMS build.
  const relay = {
    plugins: [{
      name: "gallery-cursors",
      configureServer: configureCursors,
      configurePreviewServer: configureCursors,
    }],
    define: {
      "import.meta.env.CURSOR_ENDPOINT": JSON.stringify(process.env.VITE_CURSOR_URL || (forGithubPages ? "" : "/api/cursors")),
    },
  };

  return mergeConfig(relay, {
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
  });
});
