import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { renameSync } from "node:fs";

/**
 * The demo build: the same app, compiled for a static host at a sub-path
 * (https://retsumdk.github.io/language-learning-demo/) where no Node process can answer /api/*.
 *
 * Two differences from `vite.config.ts`, both forced by hosting:
 *  - `base` puts every asset and route under /language-learning-demo/ so GitHub Pages serves them.
 *  - `node:crypto` is aliased to a 12-line browser stand-in, because the repository mints ids with
 *    randomUUID. Everything else — zod validation, bcrypt, scoring, progress maths — is the shipped code.
 */
export default defineConfig({
  base: "/language-learning-demo/",
  plugins: [
    react(),
    tailwindcss(),
    {
      // Vite names the emitted entry after its source file; a static host only ever serves index.html.
      name: "demo-entry-as-index",
      closeBundle() {
        const out = path.resolve(__dirname, "dist-demo");
        try {
          renameSync(path.join(out, "demo.html"), path.join(out, "index.html"));
        } catch {
          // already renamed on a rebuild that kept the file
        }
      }
    }
  ],
  resolve: {
    alias: { "node:crypto": path.resolve(__dirname, "src/demo/node-crypto.ts") }
  },
  build: {
    outDir: "dist-demo",
    emptyOutDir: true,
    sourcemap: false,
    // Named "index" so the emitted entry is dist-demo/index.html — the file a static host serves.
    rollupOptions: { input: { index: path.resolve(__dirname, "demo.html") } }
  }
});
