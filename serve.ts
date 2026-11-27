// A tiny static server for playing the game while it is built:
//   node serve.ts
// then open http://localhost:8080 in a desktop browser. It serves game/
// only, with the right content types for the module scripts.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, 'game');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

const server = createServer(async (request, response) => {
  const raw = request.url.split('?')[0];
  const path = raw === '/' || raw === '' ? '/index.html' : raw;
  try {
    const body = await readFile(join(root, path));
    response.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' });
    response.end(body);
  } catch (error) {
    response.writeHead(404, { 'content-type': 'text/plain' });
    response.end('Not found: ' + path);
  }
});

server.listen(8080, () => {
  console.log('Sky Courier is served at http://localhost:8080');
});
