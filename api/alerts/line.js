import { createLineAlertApi } from "../../server/line.js";

const lineApi = createLineAlertApi();

export default function handleLine(request, response) {
  return lineApi(request, response, () => response.writeHead(404).end());
}
