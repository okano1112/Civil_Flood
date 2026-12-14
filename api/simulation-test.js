import { handleHostedSimulationTest } from "../simulation-test/api.js";
import { ADMIN_PATH, createAdminApi } from "../server/admin/api.js";

const ADMIN_REWRITE = "__admin_route";
let adminApi;

export default function handleSimulationTools(request, response) {
  const url = new URL(request.url, "http://localhost");
  const marker = url.searchParams.getAll(ADMIN_REWRITE);
  const isAdmin = url.pathname === ADMIN_PATH
    || (url.pathname === "/api/simulation-test" && marker.length === 1 && marker[0] === "1");
  if (!isAdmin) return handleHostedSimulationTest(request, response);

  url.pathname = ADMIN_PATH;
  url.searchParams.delete(ADMIN_REWRITE);
  adminApi ??= createAdminApi();
  return adminApi(request, response, url);
}
