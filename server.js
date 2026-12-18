import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractLink } from './lib/extract.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const HOST = process.env.HOST || '127.0.0.1';
const CANDIDATE_PORTS = [Number(process.env.PORT), 5173, 5174, 5175].filter(
  (p, i, arr) => Number.isInteger(p) && p > 0 && arr.indexOf(p) === i
);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8'
};

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

function readBody(req, limit = 20000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Request is too large.'));
        req.destroy();
      } else {
        chunks.push(chunk);
      }
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || HOST}`);

    if (url.pathname === '/api/extract') {
      if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      let link = '';
      try {
        const body = await readBody(req);
        link = String(JSON.parse(body || '{}').url || '').trim();
      } catch {
        return sendJson(res, 400, { ok: false, error: 'The request was not valid.' });
      }
      if (!link) return sendJson(res, 400, { ok: false, error: 'Add a link first.' });
      try {
        const data = await extractLink(link);
        return sendJson(res, 200, data);
      } catch (err) {
        return sendJson(res, 422, { ok: false, error: err && err.message ? err.message : 'The link could not be read.' });
      }
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
    }

    let rel = '/';
    try {
      rel = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Bad request');
    }
    if (rel === '/') rel = '/index.html';

    const file = path.normalize(path.join(PUBLIC_DIR, rel));
    if (file !== PUBLIC_DIR && !file.startsWith(PUBLIC_DIR + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Forbidden');
    }

    let data;
    try {
      data = await readFile(file);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }

    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch (err) {
    console.error('Server error:', err);
    if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'Something went wrong on the server.' });
    else res.end();
  }
});

function listen(attempt = 0) {
  const port = CANDIDATE_PORTS[attempt];
  if (!port) {
    console.error('No free port found to start the server.');
    process.exitCode = 1;
    return;
  }
  const onError = (err) => {
    server.off('listening', onListening);
    if (err && err.code === 'EADDRINUSE') {
      console.warn(`Port ${port} is in use. Trying the next port…`);
      listen(attempt + 1);
    } else {
      throw err;
    }
  };
  const onListening = () => {
    server.off('error', onError);
    console.log(`Food Notes is running at http://${HOST}:${port}`);
  };
  server.once('error', onError);
  server.once('listening', onListening);
  server.listen(port, HOST);
}

listen();
