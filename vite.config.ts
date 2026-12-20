import { defineConfig } from "vite";

// base "./" so the built site works from any folder or a GitHub Pages subpath
export default defineConfig({
  base: "./",
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
  server: { open: true },
});
