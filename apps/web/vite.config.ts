import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const portaApi = process.env.DEV_PORTA_API ?? "3001";

export default defineConfig({
  plugins: [react()],
  server: {
    port: Number.parseInt(process.env.DEV_PORTA_WEB ?? "5173", 10),
    proxy: {
      "/api": {
        target: `http://localhost:${portaApi}`,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
  },
});
