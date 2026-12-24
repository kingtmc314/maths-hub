import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: import.meta.dirname,
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "client/src") } },
  test: {
    environment: "node",
    include: ["api/**/*.test.ts", "client/src/**/*.test.ts"],
    maxWorkers: 2,
    minWorkers: 1,
  },
});
