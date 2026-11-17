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
    fileParallelism: false,
    testTimeout: 15000,
    hookTimeout: 20000,
  },
});
