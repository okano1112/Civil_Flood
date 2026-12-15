import { access } from "node:fs/promises";
import { resolve } from "node:path";
import { loadEnvFile } from "node:process";
import { APP_NAME } from "../src/config.js";
import { createAppServer, distDirectory } from "./app.js";

try {
  loadEnvFile(new URL("../.env.local", import.meta.url));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

try {
  await access(resolve(distDirectory, "index.html"));
} catch {
  console.error("Run npm run build before npm start.");
  process.exit(1);
}

const host = process.env.HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? 4173);
if (!process.env.SIMULATION_ORIGIN && ["127.0.0.1", "localhost"].includes(host)) {
  process.env.SIMULATION_ORIGIN = `http://${host}:${port}`;
}
const server = createAppServer();
server.listen(port, host, () => console.log(`${APP_NAME} listening at http://${host}:${port}`));

function shutdown() {
  const deadline = setTimeout(() => server.closeAllConnections(), 15_000);
  deadline.unref();
  server.close((error) => {
    clearTimeout(deadline);
    if (error) process.exitCode = 1;
  });
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
