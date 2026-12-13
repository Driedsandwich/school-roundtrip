import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = fileURLToPath(new URL('../site/', import.meta.url));
export const PROJECT_PATH = '/school-roundtrip/';
const MIME = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8', svg: 'image/svg+xml', woff2: 'font/woff2',
};

export function siteServer({ projectOnly = false } = {}) {
  const notFound = resolve(site, '404.html');
  function sendNotFound(request, response) {
    response.writeHead(404, { 'Content-Type': MIME.html, 'X-Content-Type-Options': 'nosniff' });
    if (request.method === 'HEAD') response.end();
    else createReadStream(notFound).pipe(response);
  }
  return createServer(async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    try {
      const url = new URL(request.url, 'http://localhost');
      const pathname = decodeURIComponent(url.pathname);
      if (pathname === PROJECT_PATH.slice(0, -1)) {
        response.writeHead(302, { Location: PROJECT_PATH }).end();
        return;
      }
      const inProject = pathname.startsWith(PROJECT_PATH);
      if (projectOnly && !inProject) {
        sendNotFound(request, response);
        return;
      }
      const part = inProject ? pathname.slice(PROJECT_PATH.length) : pathname.slice(1);
      const file = resolve(site, part || 'index.html');
      if (!file.startsWith(site.endsWith(sep) ? site : site + sep)) {
        sendNotFound(request, response);
        return;
      }
      const info = await stat(file);
      if (!info.isFile()) throw new Error('File not found');
      response.writeHead(200, { 'Content-Type': MIME[file.split('.').at(-1)] ?? 'application/octet-stream',
        'Content-Length': info.size, 'X-Content-Type-Options': 'nosniff' });
      if (request.method === 'HEAD') response.end();
      else createReadStream(file).pipe(response);
    } catch {
      sendNotFound(request, response);
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] ?? 8080);
  const server = siteServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`http://127.0.0.1:${server.address().port}${PROJECT_PATH}`);
  });
}
