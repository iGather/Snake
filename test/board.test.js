'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Board = require('../public/board.js');

const { END, COLS, DILEMMAS } = Board;
const { ladders, snakes } = Board.build();
const feet = Object.keys(ladders).map(Number).sort((a, b) => a - b);

test('the board is the same every time', () => {
  assert.deepEqual(Board.build(), { ladders, snakes });
});

test('every ladder has a snake on the very next square, and no other snakes exist', () => {
  for (const f of feet) assert.ok(f + 1 in snakes, `ladder ${f} has no snake at ${f + 1}`);
  for (const h of Object.keys(snakes).map(Number)) assert.ok(h - 1 in ladders, `snake ${h} has no ladder at ${h - 1}`);
  assert.equal(Object.keys(snakes).length, feet.length);
});

test('ladders go up, snakes go down, and all stay on the board', () => {
  for (const f of feet) {
    assert.ok(ladders[f] > f, `ladder ${f} does not go up`);
    assert.ok(ladders[f] <= END - 1, `ladder ${f} lands on or past the finish`);
  }
  for (const [h, t] of Object.entries(snakes)) {
    assert.ok(t < Number(h), `snake ${h} does not go down`);
    assert.ok(t >= 0, `snake ${h} falls off the start`);
  }
});

test('a ladder and its snake never sit on opposite sides of a row break', () => {
  for (const f of feet) assert.notEqual(f % COLS, COLS - 1, `ladder ${f} is in the last column`);
});

test('every ladder top and snake tail has its own square, away from any ladder or snake square', () => {
  const triggers = new Set([...feet, ...Object.keys(snakes).map(Number)]);
  const ends = [...Object.values(ladders), ...Object.values(snakes)];
  assert.equal(new Set(ends).size, ends.length, 'two ends share a square');
  for (const e of ends) assert.ok(!triggers.has(e), `an end lands on ladder or snake square ${e}`);
});

test('ladders are spread out: no clumps and no big blank patches', () => {
  const gaps = feet.slice(1).map((f, i) => f - feet[i]);
  assert.ok(Math.min(...gaps) >= 4, `two ladders only ${Math.min(...gaps)} squares apart`);
  assert.ok(Math.max(...gaps) <= 14, `${Math.max(...gaps)} squares without a ladder`);
  assert.ok(feet.length >= 60, `only ${feet.length} ladders`);
});

test('the hand-placed "take it now or wait" choices are on the board exactly as designed', () => {
  assert.equal(DILEMMAS.length, 5);
  for (const group of DILEMMAS) {
    for (const [f, top, tail] of group) {
      assert.equal(ladders[f], top, `ladder ${f} should reach ${top}`);
      assert.equal(snakes[f + 1], tail, `snake ${f + 1} should drop to ${tail}`);
    }
  }
});
