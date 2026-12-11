/* Board editor: see the whole board and click to place ladders and snakes.
 * It reads and writes the same public/board.txt the game uses (via /api/board).
 * Numbers on screen are the ones shown in the game (1..500); internally 0-based. */
'use strict';
const COLS = Board.COLS, ROWS = Board.ROWS, END = Board.END;
const CELL_W = 52, CELL_H = 26; // must match --cw / --ch in board-editor.css

const grid = document.getElementById('grid');
const links = document.getElementById('links');
const statusEl = document.getElementById('status');
const countsEl = document.getElementById('counts');
const versionEl = document.getElementById('version');
const saveBtn = document.getElementById('save');
const downloadBtn = document.getElementById('download');
const reloadBtn = document.getElementById('reload');
const undoBtn = document.getElementById('undo');
const clearBtn = document.getElementById('clear');

let jumps = new Map();   // startSquare (0-based) -> endSquare
let version = 1;
let pending = null;      // a start square waiting for its destination
let history = [];

// Build the board once: finish row first, boustrophedon, exactly like the game.
const cells = {};
for (let r = ROWS - 1; r >= 0; r--) {
  for (let c = 0; c < COLS; c++) {
    const n = r % 2 === 0 ? r * COLS + c : r * COLS + (COLS - 1 - c);
    const el = document.createElement('div');
    el.className = 'cell' + ((r + c) % 2 ? ' alt' : '') + (n === END ? ' finish' : '');
    el.dataset.n = n;
    el.textContent = String(n + 1);
    grid.appendChild(el);
    cells[n] = el;
  }
}

// Centre of a square in board pixels (square 1 bottom-left, finish top).
function centre(n) {
  const r = Math.floor(n / COLS), off = n % COLS;
  const col = r % 2 === 0 ? off : COLS - 1 - off;
  return { x: col * CELL_W + CELL_W / 2, y: (ROWS - 1 - r) * CELL_H + CELL_H / 2 };
}

const laddersOf = (m) => { const o = {}; for (const [f, t] of m) if (t > f) o[f] = t; return o; };
const snakesOf = (m) => { const o = {}; for (const [f, t] of m) if (t < f) o[f] = t; return o; };
const isEnd = (n) => { for (const t of jumps.values()) if (t === n) return true; return false; };
const setStatus = (msg, ok) => { statusEl.textContent = msg; statusEl.className = 'status ' + (ok ? 'good' : 'bad'); };

function render() {
  for (const n in cells) cells[n].classList.remove('ladderstart', 'ladderend', 'snakestart', 'snakeend', 'sel');
  for (const [f, t] of jumps) {
    cells[f].classList.add(t > f ? 'ladderstart' : 'snakestart');
    cells[t].classList.add(t > f ? 'ladderend' : 'snakeend');
  }
  if (pending !== null) cells[pending].classList.add('sel');

  const SVG = 'http://www.w3.org/2000/svg';
  while (links.firstChild) links.removeChild(links.firstChild);
  // Arrow heads show which way a jump goes: green points up to a ladder, red points down to a snake.
  const defs = document.createElementNS(SVG, 'defs');
  for (const [id, colour] of [['head-ladder', '#1f9d55'], ['head-snake', '#d92b2b']]) {
    const marker = document.createElementNS(SVG, 'marker');
    marker.setAttribute('id', id);
    marker.setAttribute('viewBox', '0 0 10 10');
    marker.setAttribute('refX', '7'); marker.setAttribute('refY', '5');
    marker.setAttribute('markerWidth', '5'); marker.setAttribute('markerHeight', '5');
    marker.setAttribute('orient', 'auto');
    const head = document.createElementNS(SVG, 'path');
    head.setAttribute('d', 'M0,0 L10,5 L0,10 z');
    head.setAttribute('fill', colour);
    marker.appendChild(head);
    defs.appendChild(marker);
  }
  links.appendChild(defs);
  for (const [f, t] of jumps) {
    const a = centre(f), b = centre(t), up = t > f;
    const line = document.createElementNS(SVG, 'line');
    line.setAttribute('x1', a.x); line.setAttribute('y1', a.y);
    line.setAttribute('x2', b.x); line.setAttribute('y2', b.y);
    line.setAttribute('stroke', up ? '#1f9d55' : '#d92b2b');
    line.setAttribute('stroke-width', '3');
    line.setAttribute('stroke-linecap', 'round');
    line.setAttribute('marker-end', up ? 'url(#head-ladder)' : 'url(#head-snake)');
    links.appendChild(line);
  }

  versionEl.value = version;
  const L = laddersOf(jumps), Ssn = snakesOf(jumps);
  const { errors, warnings } = Board.validate({ ladders: L, snakes: Ssn, version });
  if (!jumps.size) setStatus('Empty board. Click a square, then click where it should send you.', true);
  else if (errors.length) setStatus(errors.length + ' problem(s): ' + errors[0], false);
  else if (pending !== null) setStatus('Now click where square ' + (pending + 1) + ' sends you.', true);
  else setStatus(warnings[0] || 'Board is valid', true);
  countsEl.textContent = Object.keys(L).length + ' ladders, ' + Object.keys(Ssn).length + ' snakes';
  saveBtn.disabled = errors.length > 0;
}

function snapshot() { history.push({ j: [...jumps], v: version }); if (history.length > 200) history.shift(); }

grid.addEventListener('click', (e) => {
  const cell = e.target.closest('.cell');
  if (!cell) return;
  const n = Number(cell.dataset.n);

  if (jumps.has(n)) { snapshot(); jumps.delete(n); pending = null; render(); return; } // delete this jump
  if (pending === null) {
    if (isEnd(n)) { setStatus('Square ' + (n + 1) + ' is where a jump lands - pick a plain square to start from.', false); return; }
    pending = n; render(); return;
  }
  if (pending === n) { pending = null; render(); return; }

  const candidate = new Map(jumps);
  candidate.set(pending, n);
  const { errors } = Board.validate({ ladders: laddersOf(candidate), snakes: snakesOf(candidate), version });
  if (errors.length) { setStatus(errors[0], false); return; }
  snapshot(); jumps = candidate; pending = null; render();
});

function toText() {
  const L = [], S = [];
  for (const [f, t] of jumps) (t > f ? L : S).push([f, t]);
  L.sort((a, b) => a[0] - b[0]); S.sort((a, b) => a[0] - b[0]);
  return [
    '# board.txt - board layout for "Snakes and Ladders Dash"',
    '#',
    '# One jump per line.  Squares are the numbers shown in the game (1-500).',
    '#   L <from> <to>   ladder: you climb up   (to is higher than from)',
    '#   S <from> <to>   snake : you slide down (to is lower  than from)',
    '# Blank lines and lines starting with # are ignored.',
    'version: ' + version,
    '',
    '# ladders (press the action key on these squares to climb)',
    ...L.map(([f, t]) => 'L ' + (f + 1) + ' ' + (t + 1)),
    '',
    '# snakes (landing here slides you down automatically)',
    ...S.map(([f, t]) => 'S ' + (f + 1) + ' ' + (t + 1)),
    '',
  ].join('\n');
}

async function load() {
  try {
    const res = await fetch('board.txt', { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const layout = Board.parse(await res.text());
    jumps = new Map();
    for (const [f, t] of Object.entries(layout.ladders)) jumps.set(Number(f), t);
    for (const [f, t] of Object.entries(layout.snakes)) jumps.set(Number(f), t);
    version = layout.version; pending = null; history = [];
    render();
  } catch (err) {
    setStatus('Could not load board.txt: ' + err.message, false);
  }
}

saveBtn.addEventListener('click', async () => {
  statusEl.textContent = 'Saving...'; statusEl.className = 'status';
  saveBtn.disabled = true;
  try {
    const res = await fetch('/api/board', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: toText() });
    if (!res.ok) throw new Error((await res.text()) || res.statusText);
    setStatus('Saved. Reload the game to play it.', true);
  } catch (err) {
    setStatus('Save failed: ' + err.message, false);
  } finally { saveBtn.disabled = false; }
});

downloadBtn.addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([toText()], { type: 'text/plain' }));
  const a = document.createElement('a');
  a.href = url; a.download = 'board.txt'; a.click();
  URL.revokeObjectURL(url);
});

undoBtn.addEventListener('click', () => {
  const s = history.pop();
  if (!s) return;
  jumps = new Map(s.j); version = s.v; pending = null; render();
});

clearBtn.addEventListener('click', () => {
  if (!jumps.size) return;
  if (!confirm('Remove every ladder and snake and start again? (Undo will bring them back)')) return;
  snapshot(); jumps = new Map(); pending = null; render();
});

versionEl.addEventListener('change', () => {
  const v = Math.max(1, Math.floor(Number(versionEl.value) || 1));
  if (v === version) { versionEl.value = version; return; }
  snapshot(); version = v; render();
});

reloadBtn.addEventListener('click', load);
load();

