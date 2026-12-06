import { createPopnixRelay } from "./popnix.js";

const relay = createPopnixRelay();

export default function handlePopnix(request, response) {
  return relay(request, response, () => response.writeHead(404).end());
}
