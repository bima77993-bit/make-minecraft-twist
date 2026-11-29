// Local play-test server for Skyflip Isles, Node's standard library only:
//   node serve.ts                -> http://localhost:8080
//   node serve.ts --port 8902
//
// It serves files from game/ and refuses anything outside it. This is a
// development helper: the game itself needs no server-side behaviour, no
// database and no network access.

import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME_ROOT = resolve(fileURLToPath(new URL('./game', import.meta.url)));

const MIME_TYPES = {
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
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

const args = process.argv.slice(2);
const portFlag = args.indexOf('--port');
const requested = portFlag >= 0 ? Number(args[portFlag + 1]) : 8080;
const port = Number.isInteger(requested) && requested > 0 && requested < 65536 ? requested : 8080;

// Map a URL path to a file inside game/, refusing anything that climbs out.
function resolveInsideGame(urlPath) {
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
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { allow: 'GET, HEAD' }).end('method not allowed');
    return;
  }

  const url = new URL(request.url ?? '/', 'http://localhost');
  const file = resolveInsideGame(url.pathname);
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

  // A HEAD request gets the same headers without the bytes, which is handy for
  // checking that the vendored three.js build is reachable before a play-test.
  if (request.method === 'HEAD') {
    response.writeHead(200, {
      'content-type': MIME_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'content-length': info.size,
      'cache-control': 'no-store',
    }).end();
    return;
  }

  response.writeHead(200, {
    'content-type': MIME_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'content-length': info.size,
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(response);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Skyflip Isles is served at http://localhost:${port}`);
});
