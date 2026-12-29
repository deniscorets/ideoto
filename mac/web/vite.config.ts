import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// The same interface as on the site, built as plain files that the apps for Mac, Windows and Linux carry inside.
export default defineConfig({
  root: at("."),
  plugins: [tailwindcss()],
  resolve: { alias: [{ find: "next/dynamic", replacement: at("./dynamic.tsx") }, { find: /^@\//, replacement: at("../../") }] },
  define: { "process.env.NODE_ENV": '"production"' },
  build: { outDir: process.env.WEB_OUT ?? at("../build/web"), emptyOutDir: true, target: "safari17", chunkSizeWarningLimit: 2000 },
  oxc: { jsx: { runtime: "automatic" } },
});
