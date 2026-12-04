import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { createPopnixRelay } from "./server/popnix.js";

const popnixRelay = {
  name: "popnix-relay",
  configureServer(server) {
    server.middlewares.use(createPopnixRelay());
  },
  configurePreviewServer(server) {
    server.middlewares.use(createPopnixRelay());
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), popnixRelay],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/zrender/")) return "chart-renderer";
        },
      },
    },
  },
});
