import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createApiRouter } from "./api-router.js";

export const distDirectory = fileURLToPath(new URL("../dist", import.meta.url));
const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
};

export function createAppServer({ directory = distDirectory, ...options } = {}) {
  const root = resolve(directory);
  const indexPath = resolve(root, "index.html");
  const api = createApiRouter(options);

  async function serveApp(request, response) {
    const { method } = request;
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    } catch {
      response.writeHead(400, { "Cache-Control": "no-store" }).end();
      return;
    }
    const staticPath = resolve(root, "." + pathname);
    if ((staticPath !== root && !staticPath.startsWith(root + sep)) || pathname === "/api" || pathname.startsWith("/api/")) {
      response.writeHead(404, { "Cache-Control": "no-store" }).end();
      return;
    }
    if (method !== "GET" && method !== "HEAD") {
      response.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }

    const path = extname(pathname) || pathname.startsWith("/assets/") ? staticPath : indexPath;
    try {
      const body = await readFile(path);
      response.writeHead(200, {
        "Content-Type": contentTypes[extname(path)] ?? "application/octet-stream",
        "Content-Length": body.length,
        "Cache-Control": pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "strict-origin-when-cross-origin",
      }).end(method === "HEAD" ? undefined : body);
    } catch (error) {
      const status = error.code === "ENOENT" || error.code === "EISDIR" ? 404 : 500;
      response.writeHead(status, { "Cache-Control": "no-store" }).end();
    }
  }

  return createServer({ requestTimeout: 15_000, headersTimeout: 10_000 },
    (request, response) => api(request, response, () => serveApp(request, response)));
}
