'use strict';
/*
 * Board tool. No dependencies.
 *
 *   npm run board          print the board as a picture, plus a pair list
 *   npm run board:check    only validate (non-zero exit code if the file is broken)
 *
 * It reads public/board.txt (the same file the game loads), so what you see here
 * is exactly what the game plays.
 */
const fs = require('node:fs');
const path = require('node:path');
const Board = require('../public/board.js');

const FILE = path.join(__dirname, '..', 'public', 'board.txt');
const { COLS, ROWS, END } = Board;

function load() {
  let text;
  try {
    text = fs.readFileSync(FILE, 'utf8');
  } catch {
    console.error(`Cannot read ${path.relative(process.cwd(), FILE)} - does it exist?`);
    process.exit(1);
  }
  let layout;
  try {
    layout = Board.parse(text);
  } catch (err) {
    console.error(`board.txt has a problem:\n  ${err.message}`);
    process.exit(1);
  }
  return layout;
}

function picture(ladders, snakes) {
  const ladderEnds = new Set(Object.values(ladders));
  const snakeEnds = new Set(Object.values(snakes));
  const cell = (n) => {
    if (n in ladders) return 'L'; // press here to climb
    if (n in snakes) return 'S'; // land here and you slide
    if (ladderEnds.has(n)) return '+'; // where a ladder drops you
    if (snakeEnds.has(n)) return 'x'; // where a snake drops you
    return '.';
  };
  const lines = [];
  // Print the row the finish is on first, so the picture matches the board on screen
  // (square 1 bottom-left, finish top).
  for (let r = ROWS - 1; r >= 0; r--) {
    const first = r * COLS + 1, last = first + COLS - 1;
    const even = r % 2 === 0;
    const range = (even ? `${first}-${last}` : `${last}-${first}`).padStart(7);
    const order = even
      ? Array.from({ length: COLS }, (_, c) => r * COLS + c)
      : Array.from({ length: COLS }, (_, c) => r * COLS + (COLS - 1 - c));
    lines.push(`${range} ${even ? '->' : '<-'} ${order.map((n) => cell(n)).join(' ')}`);
  }
  return lines.join('\n');
}

function pairs(obj) {
  return Object.keys(obj)
    .map(Number)
    .sort((a, b) => a - b)
    .map((f) => `${f + 1}>${obj[f] + 1}`);
}

function wrap(words, width = 96) {
  const out = [];
  let line = '';
  for (const w of words) {
    if (line && line.length + 1 + w.length > width) { out.push(line); line = ''; }
    line += (line ? ' ' : '') + w;
  }
  if (line) out.push(line);
  return out.map((l) => `  ${l}`).join('\n');
}

const layout = load();
const { ladders, snakes, version } = layout;
const { errors, warnings } = Board.validate(layout);
const checkOnly = process.argv[2] === 'check';

console.log(`board.txt  (version ${version})  -  ${Object.keys(ladders).length} ladders, ${Object.keys(snakes).length} snakes`);
for (const w of warnings) console.log(`  warning: ${w}`);
if (errors.length) {
  console.error(`\n${errors.length} problem(s):`);
  for (const e of errors) console.error(`  - ${e}`);
} else {
  console.log('  the board is valid');
}

if (!checkOnly) {
  console.log(`\nLegend:  L ladder start (press to climb)   + where it lands`);
  console.log(`         S snake start  (auto slide down)  x where it lands   . plain square\n`);
  console.log(picture(ladders, snakes));
  console.log(`\nLadders:\n${wrap(pairs(ladders))}`);
  console.log(`\nSnakes:\n${wrap(pairs(snakes))}`);
}

process.exit(errors.length ? 1 : 0);
