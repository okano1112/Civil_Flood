import { createPopnixRelay } from "../server/popnix.js";
import { POPNIX_RELAY_PATH } from "../src/data-sources.js";

const relay = createPopnixRelay();

export default function handler(request, response) {
  const url = new URL(request.url, "http://localhost");
  const endpoints = url.searchParams.getAll("__popnix");
  url.searchParams.delete("__popnix");

  // Handle the rewritten URL as well as the original path if preserved by the runtime.
  if (url.pathname === "/api/water-data" && endpoints.length === 1 && /^[a-z]+$/.test(endpoints[0])) {
    url.pathname = POPNIX_RELAY_PATH + "/" + endpoints[0];
  }

  return relay({ url: url.pathname + url.search, method: request.method }, response, () => {
    response.writeHead(404, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    }).end(JSON.stringify({ error: "Unknown POPNIX endpoint" }));
  });
}
