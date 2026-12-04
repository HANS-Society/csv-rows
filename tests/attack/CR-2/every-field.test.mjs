// CR-A2: writeCsv against the writer of reference.mjs on every short field over the characters that have a meaning,
// and against parseCsv: what is written has to be read back (T1), with the guard as W8 changes it (T2).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv } from '../../../src/parse.js';
import { writeCsv } from '../../../src/write.js';
import { BOM, everyText, expectedText, guarded, run } from './reference.mjs';

const ON = { guard: true };
// The six characters of W8, the four of W7 that are not among them, a single quote and a letter.
const MARKS = ['=', '+', '-', '@', '\t', '\r', '\n', ',', '"', BOM, "'", 'a'];

test('every field of up to 5 characters over the twelve that matter, with and without the guard', () => {
  const differ = [];
  let count = 0;
  everyText(MARKS, 5, (field) => {
    count += 1;
    for (const guard of [false, true]) {
      const got = writeCsv([[field]], guard ? ON : undefined);
      if (got !== expectedText([[field]], guard) && differ.length < 10) differ.push({ field, guard, got });
    }
  });
  assert.equal(count, 271453);
  assert.deepEqual(differ, []);
});

test('T1 and T2: every field of up to 4 such characters is read back, alone and twice in a row', () => {
  const differ = [];
  let count = 0;
  const same = (rows, asked) => {
    if (rows.length !== asked.length) return false;
    return rows.every((row, r) => row.length === asked[r].length && row.every((field, f) => field === asked[r][f]));
  };
  everyText(MARKS, 4, (field) => {
    count += 1;
    const changed = guarded(field);
    const tries = [
      [[[field]], undefined, [[field]]], [[[field, field]], undefined, [[field, field]]],
      [[[field]], ON, [[changed]]], [[[field, field], [field]], ON, [[changed, changed], [changed]]],
    ];
    for (const [rows, options, asked] of tries) {
      if (!same(parseCsv(writeCsv(rows, options)), asked) && differ.length < 10) differ.push({ rows, options });
    }
  });
  assert.equal(count, 22621);
  assert.deepEqual(differ, []);
});

test('T1 and T2: every pair of fields of up to 2 such characters, side by side and one above the other', () => {
  const fields = [];
  everyText(MARKS, 2, (field) => fields.push(field));
  assert.equal(fields.length, 157);
  const differ = [];
  for (const left of fields) {
    for (const right of fields) {
      for (const guard of [false, true]) {
        const options = guard ? ON : undefined;
        const [l, r] = guard ? [guarded(left), guarded(right)] : [left, right];
        const beside = parseCsv(writeCsv([[left, right]], options));
        const above = parseCsv(writeCsv([[left], [right]], options));
        const held = beside.length === 1 && beside[0].length === 2 && beside[0][0] === l && beside[0][1] === r
          && above.length === 2 && above[0].length === 1 && above[1].length === 1
          && above[0][0] === l && above[1][0] === r;
        if (!held && differ.length < 10) differ.push({ left, right, guard });
      }
    }
  }
  assert.deepEqual(differ, []);
});

test('2,000 tables of up to 30 rows of up to 9 fields: the text of W6 to W8, and read back by T1 and T2', () => {
  const next = run(42);
  const pieces = [...MARKS, ' ', 'bc', '0', '""', '\r\n', ',,', '=1+2', "'-", String.fromCharCode(0xd83d), ''];
  for (let i = 0; i < 2000; i += 1) {
    const rows = [];
    const count = next(31);
    for (let r = 0; r < count; r += 1) {
      const row = [];
      const width = 1 + next(9);
      for (let f = 0; f < width; f += 1) {
        let field = '';
        const length = next(5);
        for (let p = 0; p < length; p += 1) field += pieces[next(pieces.length)];
        row.push(field);
      }
      rows.push(row);
    }
    const plain = writeCsv(rows);
    const safe = writeCsv(rows, ON);
    assert.equal(plain, expectedText(rows, false), JSON.stringify(rows));
    assert.equal(safe, expectedText(rows, true), JSON.stringify(rows));
    assert.deepEqual(parseCsv(plain), rows);
    assert.deepEqual(parseCsv(safe), rows.map((row) => row.map(guarded)));
    // W6: one CR LF for each row outside the quoted fields, so as many rows are read as were written.
    assert.equal(parseCsv(safe).length, rows.length);
  }
});

test('B2: the rows and the options are left as they were, frozen or not, and the answer is the same again', () => {
  const rows = [['=1', 'a,b', '"'], [''], [BOM, '\r']];
  const copy = JSON.parse(JSON.stringify(rows));
  const options = { guard: true };
  const first = writeCsv(rows, options);
  assert.equal(typeof first, 'string');
  assert.equal(writeCsv(rows, options), first);
  assert.deepEqual(rows, copy);
  assert.deepEqual(options, { guard: true });
  const frozen = Object.freeze(rows.map((row) => Object.freeze([...row])));
  assert.equal(writeCsv(frozen, Object.freeze({ guard: true })), first);
  // Nothing is written to the rows, to a row or to the options: every trap that changes an object stays quiet.
  const changed = [];
  const quiet = {};
  for (const trap of ['set', 'defineProperty', 'deleteProperty', 'setPrototypeOf', 'preventExtensions']) {
    quiet[trap] = () => {
      changed.push(trap);
      return true;
    };
  }
  const watched = new Proxy(rows.map((row) => new Proxy(row, quiet)), quiet);
  assert.equal(writeCsv(watched, new Proxy({ guard: true }, quiet)), first);
  assert.deepEqual(changed, []);
});
