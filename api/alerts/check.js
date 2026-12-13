import { createAlertCheckApi } from "../../server/alerts/check-api.js";

// Vercel instances do not share durable alert state. An authorized scheduler can target the Oracle backend.
const checkApi = createAlertCheckApi(process.env, { persistentHost: false });

export default function handleAlertCheck(request, response) {
  return checkApi(request, response, () => response.writeHead(404).end());
}
