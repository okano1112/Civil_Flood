import assert from "node:assert/strict";
import { createServer, get } from "node:http";
import { once } from "node:events";
import test from "node:test";

test("Vercel handlers return data from both sources and keep errors as errors", async (t) => {
  const upstreamCalls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    upstreamCalls.push([url.href, options.method ?? "GET"]);
    if (url.hostname === "flood.pop.in.th") {
      if (url.searchParams.get("id") === "99") return new Response("<html>Temporarily unavailable</html>");
      return Response.json({ id: 22, points: [{ wl: -0.6 }] });
    }
    assert.equal(url.hostname, "weather.bangkok.go.th");
    const time = Date.now() - 60_000;
    return Response.json([{ rain_code: "RF.BKA.02", adjust: 1, status: 1, site_timestamp: "/Date(" + time + ")/", rf5min: 0 }]);
  });

  const { default: water } = await import("../api/water-data.js");
  const { default: rain } = await import("../api/weather/rain.js");
  const server = createServer((req, res) => (req.url.startsWith("/api/weather/") ? rain : water)(req, res));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const call = (path) => new Promise((resolve, reject) => {
    get({ host: "127.0.0.1", port: server.address().port, path }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (part) => { body += part; });
      res.on("error", reject);
      res.on("end", () => {
        try {
          assert.match(res.headers["content-type"], /^application\/json/);
          resolve([res.statusCode, JSON.parse(body)]);
        } catch (error) {
          reject(error);
        }
      });
    }).on("error", reject);
  });

  assert.deepEqual(await call("/api/water-data?__popnix=history&id=22&h=24"), [200, { id: 22, points: [{ wl: -0.6 }] }]);
  assert.equal((await call("/api/popnix/history?id=22&h=24"))[0], 200);
  assert.equal((await call("/api/water-data?__popnix=history&id=99"))[0], 502);
  assert.equal((await call("/api/water-data?__popnix=bad"))[0], 404);
  assert.equal((await call("/api/water-data?__popnix=history&id=22&id=23"))[0], 400);
  const [status, { observation }] = await call("/api/weather/rain?site=canal");
  assert.equal(status, 200);
  assert.equal(observation.mm, 0);
  assert.equal((await call("/api/weather/rain?site=bad"))[0], 400);
  assert.deepEqual(upstreamCalls[0], ["https://flood.pop.in.th/api_history.php?id=22&h=24", "GET"]);
  assert.deepEqual(upstreamCalls.at(-1), ["https://weather.bangkok.go.th/rain/PageMap/GetDataForUpdate", "POST"]);
});
