import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createPopnixRelay } from "./popnix.js";

const root = fileURLToPath(new URL("../dist", import.meta.url));
const indexPath = resolve(root, "index.html");
const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};
const relay = createPopnixRelay();

let indexExists = false;
try {
  await readFile(indexPath);
  indexExists = true;
} catch {
  console.error("Run npm run build before npm start.");
  process.exitCode = 1;
}

async function serveApp(request, response) {
  const { method } = request;
  if (method !== "GET" && method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  } catch {
    response.writeHead(400).end();
    return;
  }
  const staticPath = resolve(root, "." + pathname);
  if ((staticPath !== root && !staticPath.startsWith(root + sep)) || pathname.startsWith("/api/")) {
    response.writeHead(404).end();
    return;
  }

  const hasExtension = Boolean(extname(pathname));
  const path = hasExtension ? staticPath : indexPath;
  try {
    const body = await readFile(path);
    response.writeHead(200, {
      "Content-Type": contentTypes[extname(path)] ?? "application/octet-stream",
      "Content-Length": body.length,
      "Cache-Control": pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
      "X-Content-Type-Options": "nosniff",
    }).end(method === "HEAD" ? undefined : body);
  } catch (error) {
    response.writeHead(error.code === "ENOENT" ? 404 : 500).end();
  }
}

if (indexExists) {
  const host = process.env.HOST ?? "127.0.0.1";
  const port = Number(process.env.PORT ?? 4173);
  createServer((request, response) => {
    return relay(request, response, () => serveApp(request, response)).catch(() => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  }).listen(port, host, () => console.log(`Civil - EmerFlood listening at http://${host}:${port}`));
}
