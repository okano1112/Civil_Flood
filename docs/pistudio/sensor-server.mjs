// Local-only input for the HMI demo. The simulation is discarded on restart.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const host = '127.0.0.1';
const port = 4188;
const origin = 'http://' + host + ':' + port;
const clients = new Set();
const state = { buildings: {}, canalCm: 210, revision: 0 };
const contentTypes = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  png: 'image/png',
};

function sendJson(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

function validCm(value, max) {
  return Number.isInteger(value) && value >= 0 && value <= max;
}

async function receiveReading(request, response) {
  if (request.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    return sendJson(response, 415, { error: 'Use application/json' });
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 1024) return sendJson(response, 413, { error: 'Reading exceeds 1024 bytes' });
    chunks.push(chunk);
  }
  let reading;
  try {
    reading = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return sendJson(response, 400, { error: 'Invalid JSON' });
  }
  const keys = Object.keys(reading ?? {}).sort().join(',');
  if (keys === 'building,depthCm' && Number.isInteger(reading.building) &&
      reading.building >= 1 && reading.building <= 12 && validCm(reading.depthCm, 100)) {
    state.buildings[reading.building] = reading.depthCm;
  } else if (keys === 'canalCm' && validCm(reading.canalCm, 300)) {
    state.canalCm = reading.canalCm;
  } else {
    return sendJson(response, 400, { error: 'Expected integer building 1–12 and depthCm 0–100, or canalCm 0–300' });
  }
  state.revision++;
  for (const client of clients) client.write('data: ' + JSON.stringify(state) + '\n\n');
  return sendJson(response, 200, state);
}

async function serve(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  if (request.headers.host !== host + ':' + port || (request.headers.origin && request.headers.origin !== origin)) {
    return sendJson(response, 403, { error: 'Local preview only' });
  }
  const { pathname } = new URL(request.url, origin);
  if (pathname === '/api/sensor' && request.method === 'POST') return receiveReading(request, response);
  if (request.method !== 'GET') return sendJson(response, 405, { error: 'Method not allowed' });
  if (pathname === '/api/sensor') return sendJson(response, 200, state);
  if (pathname === '/api/sensor/events') {
    response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    clients.add(response);
    response.on('close', () => clients.delete(response));
    response.write('data: ' + JSON.stringify(state) + '\n\n');
    return;
  }
  const file = pathname === '/' ? 'flood-hmi-preview.html' : pathname.slice(1);
  if (!/^(flood-hmi-preview\.html|spu-buildings\.js|flood-sensor\.(js|css)|spu-[a-z0-9-]+\.png)$/.test(file)) {
    return sendJson(response, 404, { error: 'Unknown file' });
  }
  const data = await readFile(new URL(file, import.meta.url));
  response.setHeader('Content-Type', contentTypes[file.split('.').at(-1)]);
  if (file.endsWith('.html')) {
    response.end(data.toString().replace('<head>', '<head><meta name="sensor-api" content="/api/sensor">'));
  } else {
    response.end(data);
  }
}

createServer((request, response) => {
  serve(request, response).catch(error => {
    if (!response.headersSent) sendJson(response, error.code === 'ENOENT' ? 404 : 500, { error: 'Request failed' });
    else response.end();
  });
}).listen(port, host, () => console.log('HMI simulation ' + origin));
