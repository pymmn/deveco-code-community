import path from "node:path"
import { defineConfig } from "vite"
import desktopPlugin from "./vite"

const outDir = path.resolve(import.meta.dirname, "../../../app/ui")

export default defineConfig({
  plugins: [desktopPlugin] as any,
  resolve: {
    alias: {
      "@opencode-ai/ui/logo": path.resolve(import.meta.dirname, "src/brand/logo.tsx"),
    },
  },
  build: {
    target: "esnext",
    sourcemap: false,
    outDir,
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: path.resolve(import.meta.dirname, "index.desktop.html"),
      },
    },
  },
})
