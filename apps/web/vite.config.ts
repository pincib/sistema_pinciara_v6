import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const portaApi = process.env.DEV_PORTA_API ?? "3001";
const proxyApi = {
  "/api": {
    target: `http://localhost:${portaApi}`,
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [react()],
  server: {
    port: Number.parseInt(process.env.DEV_PORTA_WEB ?? "5173", 10),
    proxy: proxyApi,
  },
  preview: {
    port: 4173,
    proxy: proxyApi,
  },
  build: {
    outDir: "dist",
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes("node_modules/react") ||
            id.includes("node_modules/react-dom") ||
            id.includes("node_modules/react-router")
          ) {
            return "vendor-react";
          }
          if (id.includes("node_modules/zod")) {
            return "vendor-zod";
          }
          if (id.includes("node_modules/lucide-react")) {
            return "vendor-icons";
          }
          if (id.includes("node_modules/@tiptap") || id.includes("node_modules/prosemirror")) {
            return "vendor-tiptap";
          }
          if (
            id.includes("node_modules/recharts") ||
            id.includes("node_modules/d3-") ||
            id.includes("node_modules/victory-vendor")
          ) {
            return "vendor-recharts";
          }
          return undefined;
        },
      },
    },
  },
});
