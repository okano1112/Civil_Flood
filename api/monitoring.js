import handleMonitoring from "../server/monitoring-api.js";

const ENTRYPOINT = "/api/monitoring";
const ROUTE_PARAM = "__monitoring_path";

export default function handleVercelMonitoring(request, response) {
  const url = new URL(request.url ?? ENTRYPOINT, "http://localhost");
  const paths = url.searchParams.getAll(ROUTE_PARAM);
  const [path] = paths;
  // Vercel can expose the rewritten URL or the public URL to the Node handler.
  if (paths.length !== 1 || !/^\/api\/[a-z-]+(?:\/[a-z-]+)?$/.test(path)
    || (url.pathname !== ENTRYPOINT && url.pathname !== path)) {
    return handleMonitoring(request, response);
  }

  url.searchParams.delete(ROUTE_PARAM);
  return handleMonitoring({
    url: path + url.search,
    method: request.method,
    headers: request.headers,
  }, response);
}
