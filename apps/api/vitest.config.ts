import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    swc.vite({
      module: { type: "es6" },
    }),
  ],
  test: {
    environment: "node",
    pool: "threads",
    fileParallelism: false,
    isolate: false,
    maxWorkers: 1,
    testTimeout: 30000,
    hookTimeout: 45000,
  },
});
