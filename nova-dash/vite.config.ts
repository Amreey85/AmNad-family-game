import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// "single" makes one shareable HTML file; the normal build uses relative paths so it can run from any folder.
export default defineConfig(({ mode }) =>
  mode === "single"
    ? { base: "./", publicDir: false, plugins: [viteSingleFile()], build: { outDir: "single", emptyOutDir: true, assetsInlineLimit: 100_000_000 } }
    : { base: "./", build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 900 } },
);
