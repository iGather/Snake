'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Board = require('../public/board.js');

const { END } = Board;
const BOARD_FILE = path.join(__dirname, '..', 'public', 'board.txt');
const text = fs.readFileSync(BOARD_FILE, 'utf8');
const shipped = Board.parse(text);

// --------------------------- the parser ---------------------------

test('parse() reads ladders, snakes, comments and a version', () => {
  const layout = Board.parse('# a comment\n\nversion: 3\nL 5 24\nS 6 1\n');
  assert.deepEqual(layout, { ladders: { 4: 23 }, snakes: { 5: 0 }, version: 3 });
});

test('parse() uses the numbers shown in the game (1-500), stored 0-based', () => {
  const layout = Board.parse('L 1 500');
  assert.deepEqual(layout.ladders, { 0: 499 }); // square "1" -> index 0, square "500" -> 499
});

test('parse() defaults to version 1 when none is given', () => {
  assert.equal(Board.parse('L 5 24').version, 1);
});

test('parse() rejects a malformed line with a readable message', () => {
  assert.throws(() => Board.parse('L 5'), /line 1/);
  assert.throws(() => Board.parse('X 5 24'), /expected/);
});

test('parse() rejects a square used as a jump start twice', () => {
  assert.throws(() => Board.parse('L 5 24\nS 5 1'), /more than once/);
});

test('parsing the same text twice gives the same board', () => {
  assert.deepEqual(Board.parse(text), Board.parse(text));
});

// -------------------------- the validator --------------------------

const layoutOf = (body) => Board.parse(`version: 1\n${body}`);

test('validate() passes a good board', () => {
  const { errors } = Board.validate(layoutOf('L 5 24\nL 100 250\nS 6 1\nS 101 50'));
  assert.deepEqual(errors, []);
});

test('validate() catches a ladder that does not go up', () => {
  assert.match(Board.validate(layoutOf('L 24 5')).errors.join('\n'), /must go up/);
});

test('validate() catches a snake that does not go down', () => {
  assert.match(Board.validate(layoutOf('L 5 24\nS 1 5')).errors.join('\n'), /must go down/);
});

test('validate() catches a jump that runs off the board', () => {
  assert.match(Board.validate(layoutOf('L 5 999')).errors.join('\n'), /off the board/);
});

test('validate() catches two jumps that end on the same square', () => {
  assert.match(Board.validate(layoutOf('L 5 24\nL 9 24')).errors.join('\n'), /end of both/);
});

test('validate() catches a square that is both a start and an end', () => {
  assert.match(Board.validate(layoutOf('L 5 24\nS 24 1')).errors.join('\n'), /both a jump start and a jump end/);
});

test('validate() catches a board with no ladders', () => {
  assert.match(Board.validate({ ladders: {}, snakes: { 5: 0 }, version: 1 }).errors.join('\n'), /no ladders/);
});

// ---------------------- the board the game ships ----------------------

test('public/board.txt parses and passes validation', () => {
  const { errors } = Board.validate(shipped);
  assert.deepEqual(errors, [], errors.join('\n'));
});

test('the shipped board has a version and a sensible number of ladders', () => {
  assert.ok(Number.isInteger(shipped.version) && shipped.version >= 1, 'version');
  assert.ok(Object.keys(shipped.ladders).length >= 10, 'fewer than 10 ladders');
});

test('every shipped jump stays on the board and goes the right way', () => {
  for (const [f, t] of Object.entries(shipped.ladders)) {
    assert.ok(t > Number(f), `ladder ${f} does not go up`);
    assert.ok(t <= END - 1, `ladder ${f} lands on or past the finish`);
  }
  for (const [h, t] of Object.entries(shipped.snakes)) {
    assert.ok(t < Number(h), `snake ${h} does not go down`);
    assert.ok(t >= 0, `snake ${h} falls off the start`);
  }
});
