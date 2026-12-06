import { createSceneRainApi } from "../../server/sceneRain.js";

const sceneRain = createSceneRainApi();

export default function handler(request, response) {
  return sceneRain(request, response, () => {
    response.writeHead(404, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    }).end(JSON.stringify({ error: "Unknown rain endpoint" }));
  });
}
