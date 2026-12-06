import { createSceneRainApi } from "../../server/sceneRain.js";

const rainApi = createSceneRainApi();

export default function handleRain(request, response) {
  return rainApi(request, response, () => response.writeHead(404).end());
}
