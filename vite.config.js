import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { createLineAlertApi } from "./server/line.js";
import { createPopnixRelay } from "./server/popnix.js";
import { createSceneRainApi } from "./server/sceneRain.js";

function registerApiMiddleware(server) {
  const env = loadEnv(server.config.mode, server.config.envDir, "LINE_");
  server.middlewares.use(createPopnixRelay());
  server.middlewares.use(createSceneRainApi());
  server.middlewares.use(createLineAlertApi(env));
}

const apiMiddleware = {
  name: "civil-flood-api",
  configureServer: registerApiMiddleware,
  configurePreviewServer: registerApiMiddleware,
};

export default defineConfig({
  plugins: [react(), tailwindcss(), apiMiddleware],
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
