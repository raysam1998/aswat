import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

// Vite config for the React renderer (frontend).
// - root: points Vite at src/renderer/ where index.html lives
// - base: "./" so built assets use relative paths (needed for Electron file:// loading)
// - build.outDir: outputs to dist/ at project root
export default defineConfig({
  root: path.resolve(__dirname, "src/renderer"),
  base: "./",
  plugins: [react()],
  server: {
    port: 5173,
  },
  build: {
    outDir: path.resolve(__dirname, "dist"),
    emptyOutDir: true,
  },
});
