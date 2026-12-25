import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // A running preview must not overwrite the E2E server's dependency graph.
  cacheDir: `node_modules/.vite/${mode}`,
  server: {
    proxy: {
      "/api": {
        target: "http://localhost:8787",
        changeOrigin: true,
        ws: true,
        rewrite: (path) => path.replace(/^\/api/, "/v1"),
      },
    },
  },
}));
