import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [react()],
  build: {
    outDir: "../dist/web",
    emptyOutDir: true,
    // The server's content security policy allows only same-origin files, not data: URLs.
    assetsInlineLimit: 0
  },
  server: {
    // `npm run dev:web` uses the API of a running `codesdlc serve`.
    proxy: { "/api": { target: "http://127.0.0.1:4317", changeOrigin: true } }
  }
});
