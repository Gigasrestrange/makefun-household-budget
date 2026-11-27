// Local preview only: `node serve.ts [port]` serves app/ on http://127.0.0.1:8080 so the site can be
// opened and screenshotted. Not part of the site and not used by main.ts.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = resolve(fileURLToPath(new URL('./app', import.meta.url)));
const port = Number(process.argv[2]) || 8080;
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url || '/', 'http://x').pathname);
  const file = resolve(appDir, '.' + (path.endsWith('/') ? path + 'index.html' : path));
  if (file !== appDir && !file.startsWith(appDir + sep)) {
    res.writeHead(403).end('Outside app/');
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`Larder preview: http://127.0.0.1:${port}/`));
