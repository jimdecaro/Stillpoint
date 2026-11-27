import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    viteSingleFile({ outputFileName: "stillpoint.html" }),
  ],
  publicDir: false,
  resolve: {
    alias: {
      "@": path.resolve(root, "src"),
    },
  },
  build: {
    outDir: path.resolve(root, "dist-standalone"),
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: path.resolve(root, "standalone/stillpoint.html"),
    },
  },
});
