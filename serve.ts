// Local play-test server for the game, using only Node's standard library:
//   node serve.ts                 -> http://localhost:8080
//   node serve.ts --port 8902
//
// It serves files from game/ and nothing above it. This is a development helper,
// not a production server; the game needs no server-side behaviour at all.

import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME_ROOT = resolve(fileURLToPath(new URL('./game', import.meta.url)));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

const argv = process.argv.slice(2);
const flag = argv.indexOf('--port');
const candidate = flag >= 0 ? Number(argv[flag + 1]) : 8080;
const port = Number.isInteger(candidate) && candidate > 0 && candidate < 65536 ? candidate : 8080;

// Map a URL path to a file inside game/, refusing anything that climbs out.
function resolveFile(urlPath) {
  let pathname;
  try {
    pathname = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = resolve(join(GAME_ROOT, normalize(pathname)));
  if (file !== GAME_ROOT && !file.startsWith(GAME_ROOT + sep)) return null;
  return file;
}

const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  const file = resolveFile(url.pathname);
  if (!file) {
    response.writeHead(403).end('forbidden');
    return;
  }

  let info;
  try {
    info = statSync(file);
    if (!info.isFile()) throw new Error('not a file');
  } catch {
    response.writeHead(404).end('not found');
    return;
  }

  response.writeHead(200, {
    'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'content-length': info.size,
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(response);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Skyflip Isles is served at http://localhost:${port}`);
});
