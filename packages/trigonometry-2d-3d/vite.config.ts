import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { vitePluginManusRuntime } from "vite-plugin-manus-runtime";
export default defineConfig({
  base: process.env.VITE_BASE_URL || "/",
  define: { "import.meta.env.VITE_STATIC_MODE": JSON.stringify(process.env.VITE_STATIC_MODE === "true" || Boolean(process.env.VITE_BASE_URL && process.env.VITE_BASE_URL !== "/")) },
  plugins: [react(), tailwindcss(), ...(process.env.VITE_PUBLIC_EXPORT === "true" ? [] : [vitePluginManusRuntime()])],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./client/src"),
      "@shared": path.resolve(import.meta.dirname, "./shared"),
    },
  },
  root: path.resolve(import.meta.dirname, "client"),
  publicDir: path.resolve(import.meta.dirname, "client", "public"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ["three"],
          katex: ["katex"],
          react: ["react", "react-dom"],
        },
      },
    },
  },
  server: {
    port: 3000,
    host: true,
    // The cloud preview hostname changes per session; this affects development
    // only and permits automated as well as browser-based interaction checks.
    allowedHosts: true,
  },
});
