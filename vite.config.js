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
    plugins: mode === "cms" ? [{
      name: "gallery-loading-status",
      transformIndexHtml(html) {
        // The CMS fetch starts before the app module executes.
        return html.replace(
          'id="app-loader" role="status" aria-label="Loading"></div>',
          'id="app-loader" role="status"><span style="font:500 16px system-ui">Loading gallery…</span></div>',
        );
      },
    }] : [],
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
  });
});
