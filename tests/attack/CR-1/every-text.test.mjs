// CR-A1: parseCsv against the reader of reference.mjs on every short text over the characters that have a meaning,
// one step past what tests/unit tries: a character longer, and a byte order mark together with CR.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv } from '../../../src/parse.js';
import { BOM, everyText, expected, outcome } from './reference.mjs';

/** How many texts `visitAll` gives, and the first ten on which parseCsv and the reference differ. */
function compare(visitAll) {
  const differ = [];
  let count = 0;
  visitAll((text) => {
    count += 1;
    const got = JSON.stringify(outcome(parseCsv, text));
    const asked = JSON.stringify(expected(text));
    if (got !== asked && differ.length < 10) differ.push({ text, got, asked });
  });
  return { count, differ };
}

test('every text of up to 8 characters over a letter, the comma, the quote, CR and LF', () => {
  const { count, differ } = compare((visit) => everyText(['a', ',', '"', '\r', '\n'], 8, visit));
  assert.equal(count, 488281);
  assert.deepEqual(differ, []);
});

test('every text of up to 7 characters over a byte order mark, a letter, the comma, the quote, CR and LF', () => {
  const { count, differ } = compare((visit) => everyText([BOM, 'a', ',', '"', '\r', '\n'], 7, visit));
  assert.equal(count, 335923);
  assert.deepEqual(differ, []);
});

test('every text of up to 9 characters over the quote, the comma and LF: quotes in every pattern', () => {
  const { count, differ } = compare((visit) => everyText(['"', ',', '\n'], 9, visit));
  assert.equal(count, 29524);
  assert.deepEqual(differ, []);
});

test('every text of up to 12 characters over the quote and a letter: where a quoted field ends', () => {
  const { count, differ } = compare((visit) => everyText(['"', 'a'], 12, visit));
  assert.equal(count, 8191);
  assert.deepEqual(differ, []);
});

test('every text of up to 10 characters over CR, LF and the comma: which line ends make a row', () => {
  const { count, differ } = compare((visit) => everyText(['\r', '\n', ','], 10, visit));
  assert.equal(count, 88573);
  assert.deepEqual(differ, []);
});
