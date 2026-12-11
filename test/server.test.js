'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Point the board editor's save target at a temp file so tests never touch public/board.txt.
const TEST_BOARD = path.join(os.tmpdir(), `snake-board-test-${process.pid}.txt`);
process.env.BOARD_FILE = TEST_BOARD;

const { createServer } = require('../server.js');

let server;
let base;

test.before(async () => {
  server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => {
  try { fs.unlinkSync(TEST_BOARD); } catch {}
  return new Promise((resolve) => server.close(resolve));
});

// fetch() would tidy up odd paths such as /../, so use a raw request for those
function rawGet(path) {
  return new Promise((resolve, reject) => {
    const { port } = server.address();
    http.get({ host: '127.0.0.1', port, path }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    }).on('error', reject);
  });
}

test('/ serves the game page', async () => {
  const res = await fetch(base + '/');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
  const html = await res.text();
  assert.match(html, /Snakes and Ladders Dash/);
  assert.match(html, /game\.js/);
});

test('scripts and styles are served with the right type', async () => {
  for (const [file, type] of [['/game.js', /javascript/], ['/board.js', /javascript/], ['/style.css', /text\/css/], ['/favicon.svg', /image\/svg/]]) {
    const res = await fetch(base + file);
    assert.equal(res.status, 200, file);
    assert.match(res.headers.get('content-type'), type, file);
  }
});

test('assets are revalidated so an edit or deploy is never served stale', async () => {
  for (const file of ['/', '/game.js', '/board.js', '/style.css']) {
    const res = await fetch(base + file);
    assert.equal(res.headers.get('cache-control'), 'no-cache', `${file} cache-control`);
  }
});

test('the hand-editable board layout is served', async () => {
  const res = await fetch(base + '/board.txt');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/plain/);
  assert.match(await res.text(), /version:\s*\d+/);
});

test('POST /api/board rejects a broken board with a message', async () => {
  const res = await fetch(base + '/api/board', { method: 'POST', body: 'L 5' });
  assert.equal(res.status, 400);
  assert.match(await res.text(), /line 1/);
});

test('POST /api/board saves a valid board', async () => {
  const body = 'version: 7\nL 5 24\nL 100 250\nS 6 1\n';
  const res = await fetch(base + '/api/board', { method: 'POST', body });
  assert.equal(res.status, 200);
  assert.equal(fs.readFileSync(TEST_BOARD, 'utf8'), body);
  assert.equal((await res.json()).version, 7);
});

test('GET on /api/board is not allowed', async () => {
  assert.equal((await fetch(base + '/api/board')).status, 405);
});

test('/healthz is healthy', async () => {
  const res = await fetch(base + '/healthz');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'ok' });
});

test('unknown paths are 404', async () => {
  assert.equal((await fetch(base + '/nope')).status, 404);
});

test('files outside public/ cannot be read', async () => {
  for (const p of ['/../server.js', '/..%2fserver.js', '/%2e%2e/package.json', '/..\\server.js']) {
    const status = await rawGet(p);
    assert.ok(status === 400 || status === 404, `${p} gave ${status}`);
  }
});

test('only GET and HEAD are allowed on static paths; POST is allowed on /api/scores', async () => {
  assert.equal((await fetch(base + '/', { method: 'POST' })).status, 405);
  assert.equal((await fetch(base + '/', { method: 'HEAD' })).status, 200);
  // POST to /api/scores with invalid body returns 400 (not 405), proving the route exists
  const res = await fetch(base + '/api/scores', { method: 'POST', body: 'not json' });
  assert.equal(res.status, 400);
});

test('security headers are set', async () => {
  const res = await fetch(base + '/');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
});
