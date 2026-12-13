import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { createApiRouter } from "./server/api-router.js";
import { createSimulationTestApi } from "./simulation-test/api.js";

function registerApiMiddleware(server, includeSimulation = false) {
  const env = { ...loadEnv(server.config.mode, server.config.envDir, ""), ...process.env };
  if (includeSimulation) server.middlewares.use(createSimulationTestApi({ env }));
  server.middlewares.use(createApiRouter({ env }));
}

const apiMiddleware = {
  name: "civil-flood-api",
  configureServer(server) {
    registerApiMiddleware(server, true);
  },
  configurePreviewServer(server) {
    registerApiMiddleware(server);
  },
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
