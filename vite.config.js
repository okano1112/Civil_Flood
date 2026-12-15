import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { createApiRouter } from "./server/api-router.js";

function registerApiMiddleware(server, localSimulation = false) {
  const env = { ...loadEnv(server.config.mode, server.config.envDir, ""), ...process.env };
  if (!localSimulation && !env.SIMULATION_ORIGIN) {
    const { host = "localhost", port = 4173 } = server.config.preview;
    if (["localhost", "127.0.0.1"].includes(host)) env.SIMULATION_ORIGIN = `http://${host}:${port}`;
  }
  server.middlewares.use(createApiRouter({ env, localSimulation }));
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
