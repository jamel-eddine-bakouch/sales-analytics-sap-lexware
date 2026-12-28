import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" makes the build work on GitHub Pages (https://<user>.github.io/<repo>/) and any static host
export default defineConfig({
  base: "./",
  plugins: [react()],
  optimizeDeps: { exclude: ["@duckdb/duckdb-wasm"] },
  build: { chunkSizeWarningLimit: 3000, assetsInlineLimit: 0 },
});
