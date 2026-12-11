'use strict';
/*
 * Tiny static file server for Snakes and Ladders Dash. No npm dependencies.
 *
 *   npm start           run on http://localhost:3000
 *   PORT=8080 npm start use another port (Railway sets PORT for you)
 *
 * It serves the files in ./public, answers /healthz for Railway's health check,
 * and adds basic security and caching headers.
 */
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const zlib = require('node:zlib');

const PUBLIC_DIR = path.join(__dirname, 'public');
const SCORES_FILE = path.join(__dirname, 'scores.json');
// Where the board editor writes. BOARD_FILE lets the tests point somewhere safe.
const BOARD_FILE = process.env.BOARD_FILE || path.join(PUBLIC_DIR, 'board.txt');
const Board = require('./public/board.js');
// POST is only allowed on these routes.
const POST_PATHS = new Set(['/api/scores', '/api/board']);

async function readScores() {
  try {
    const data = await fs.readFile(SCORES_FILE, 'utf8');
    return JSON.parse(data);
  } catch {
    return {};
  }
}

async function writeScores(scores) {
  await fs.writeFile(SCORES_FILE, JSON.stringify(scores, null, 2));
}

// Scores are grouped by mode, difficulty and board version, so editing the board
// (and bumping "version:" in public/board.txt) does not mix old and new times.
function scoreKey(mode, diff, version) {
  const v = Number.isInteger(version) && version > 0 ? version : 1;
  return `${mode}-${diff}-v${v}`;
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};
const COMPRESSIBLE = new Set(['.html', '.css', '.js', '.json', '.svg', '.txt', '.webmanifest']);

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'SAMEORIGIN',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
};

function send(res, status, headers, body) {
  res.writeHead(status, { ...SECURITY_HEADERS, ...headers });
  res.end(body);
}

function sendText(res, status, text, req) {
  send(res, status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }, req && req.method === 'HEAD' ? undefined : text);
}

// Turn a request URL into a file inside ./public, or null if it is not allowed.
function resolvePublicPath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  if (decoded.endsWith('/')) decoded += 'index.html';
  const file = path.resolve(PUBLIC_DIR, '.' + path.posix.normalize('/' + decoded));
  if (file !== PUBLIC_DIR && !file.startsWith(PUBLIC_DIR + path.sep)) return null;
  return file;
}

async function handle(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, HEAD, POST');
    return sendText(res, 405, 'Method not allowed', req);
  }

  const { pathname } = new URL(req.url, 'http://localhost');

  if (req.method === 'POST' && !POST_PATHS.has(pathname)) {
    res.setHeader('Allow', 'GET, HEAD, POST');
    return sendText(res, 405, 'Method not allowed', req);
  }

  if (pathname === '/api/scores') {
    if (req.method === 'GET') {
      const searchParams = new URL(req.url, 'http://localhost').searchParams;
      const mode = searchParams.get('mode');
      const diff = searchParams.get('diff');
      const key = scoreKey(mode, diff, Number.parseInt(searchParams.get('version'), 10));
      const scores = await readScores();
      return send(res, 200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
        JSON.stringify(scores[key] || []));
    }
    if (req.method === 'POST') {
      let body = '';
      for await (const chunk of req) body += chunk;
      let data;
      try { data = JSON.parse(body); } catch { return sendText(res, 400, 'Invalid JSON', req); }
      const { name, mode, diff, time, version } = data;
      if (typeof name !== 'string' || !name.trim() || !['1', '2'].includes(String(mode)) ||
          !['easy', 'medium', 'hard', 'extreme'].includes(diff) || typeof time !== 'number') {
        return sendText(res, 400, 'Invalid score', req);
      }
      const scores = await readScores();
      const key = scoreKey(mode, diff, version);
      const list = scores[key] || [];
      list.push({ name: name.trim().slice(0, 20), mode: Number(mode), diff, time, at: Date.now() });
      list.sort((a, b) => a.time - b.time);
      scores[key] = list.slice(0, 10);
      await writeScores(scores);
      return send(res, 200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
        JSON.stringify({ ok: true, top10: scores[key] }));
    }
    return sendText(res, 405, 'Method not allowed', req);
  }

  // The board editor saves the hand-editable board here. It is validated before being written.
  if (pathname === '/api/board') {
    if (req.method !== 'POST') return sendText(res, 405, 'Method not allowed', req);
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 200000) return sendText(res, 413, 'Board file too large', req);
    }
    let layout;
    try { layout = Board.parse(body); } catch (err) { return sendText(res, 400, err.message, req); }
    const { errors } = Board.validate(layout);
    if (errors.length) return sendText(res, 400, errors.join('; '), req);
    await fs.writeFile(BOARD_FILE, body);
    return send(res, 200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      JSON.stringify({ ok: true, version: layout.version, ladders: Object.keys(layout.ladders).length, snakes: Object.keys(layout.snakes).length }));
  }

  if (pathname === '/healthz') {
    return send(res, 200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      req.method === 'HEAD' ? undefined : JSON.stringify({ status: 'ok' }));
  }

  const file = resolvePublicPath(pathname);
  if (!file) return sendText(res, 400, 'Bad request', req);

  let stat;
  try {
    stat = await fs.stat(file);
    if (!stat.isFile()) throw new Error('not a file');
  } catch {
    return sendText(res, 404, 'Not found', req);
  }

  const ext = path.extname(file).toLowerCase();
  const type = TYPES[ext] || 'application/octet-stream';
  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const headers = {
    'Content-Type': type,
    ETag: etag,
    // Always revalidate before reuse. An unchanged file answers 304 (cheap); a changed
    // file is picked up straight away. Without this, an edited or redeployed JS/CSS file
    // keeps being served from the browser cache for up to an hour (max-age).
    'Cache-Control': 'no-cache',
    Vary: 'Accept-Encoding',
  };

  if (req.headers['if-none-match'] === etag) return send(res, 304, headers);

  let body = await fs.readFile(file);
  if (COMPRESSIBLE.has(ext) && body.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    body = zlib.gzipSync(body);
    headers['Content-Encoding'] = 'gzip';
  }
  headers['Content-Length'] = body.length;
  send(res, 200, headers, req.method === 'HEAD' ? undefined : body);
}

function createServer() {
  return http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      console.error(err);
      if (!res.headersSent) sendText(res, 500, 'Server error');
      else res.destroy();
    });
  });
}

module.exports = { createServer };

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '0.0.0.0'; // Railway needs 0.0.0.0, not localhost
  const server = createServer();
  server.listen(port, host, () => console.log(`Snakes and Ladders Dash running on http://localhost:${port} (listening on ${host}:${port})`));

  // Railway sends SIGTERM when it replaces a deployment: finish open requests, then exit.
  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
