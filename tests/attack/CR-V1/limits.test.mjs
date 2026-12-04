// CR-V1: section 4 at the limit of C2, and on long tables of any character. T1 and T2 speak of a text of at most
// 1,000,000 characters: at exactly that length the rows are read back, and one character more is refused by C2,
// with the guard counted in.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv } from '../../../src/parse.js';
import { writeCsv } from '../../../src/write.js';

const BOM = String.fromCharCode(0xfeff);
const ON = { guard: true };

/** What `call` gives: its answer, or the name of the kind of error it throws. */
function outcome(call) {
  try {
    return call();
  } catch (error) {
    return error instanceof Error ? error.constructor.name : 'not an Error';
  }
}

/** Whether `rows` holds the same fields as `asked`, row by row. */
function same(rows, asked) {
  if (!Array.isArray(rows) || rows.length !== asked.length) return false;
  return rows.every((row, r) => row.length === asked[r].length && row.every((field, f) => field === asked[r][f]));
}

test('T1 at the limit: a text of exactly 1,000,000 characters is read back, one more is refused by C2', () => {
  // One field: its record is the field and CR LF.
  const full = [['a'.repeat(999998)]];
  assert.equal(writeCsv(full).length, 1000000);
  assert.ok(same(parseCsv(writeCsv(full)), full));
  const over = [['a'.repeat(999999)]];
  assert.equal(writeCsv(over).length, 1000001);
  assert.equal(outcome(() => parseCsv(writeCsv(over))), 'RangeError');
  // 250,000 rows of a letter and an empty field: four characters each.
  const many = Array.from({ length: 250000 }, () => ['a', '']);
  assert.equal(writeCsv(many).length, 1000000);
  assert.ok(same(parseCsv(writeCsv(many)), many));
  // One field of 499,998 quotes: each is written twice, between two more.
  const quotes = [['"'.repeat(499998)]];
  assert.equal(writeCsv(quotes).length, 1000000);
  assert.ok(same(parseCsv(writeCsv(quotes)), quotes));
  // 499,998 rows of one empty field, two characters each, and one row of two fields: four more.
  const empty = Array.from({ length: 499998 }, () => ['']);
  empty.push(['', 'a']);
  assert.equal(writeCsv(empty).length, 1000000);
  assert.ok(same(parseCsv(writeCsv(empty)), empty));
});

test('T2 at the limit: the single quotes of the guard count in the 1,000,000 characters', () => {
  // Plain, the text is 1,000,000 characters and is read back. Guarded, it is one more, and C2 refuses it.
  const rows = [[`=${'a'.repeat(999997)}`]];
  assert.equal(writeCsv(rows).length, 1000000);
  assert.ok(same(parseCsv(writeCsv(rows)), rows));
  assert.equal(writeCsv(rows, ON).length, 1000001);
  assert.equal(outcome(() => parseCsv(writeCsv(rows, ON))), 'RangeError');
  // One character shorter, the guarded text is 1,000,000 characters and is read back with its single quote.
  const fits = [[`=${'a'.repeat(999996)}`]];
  assert.equal(writeCsv(fits, ON).length, 1000000);
  assert.ok(same(parseCsv(writeCsv(fits, ON)), [[`'${fits[0][0]}`]]));
  // 200,000 guarded fields of one character: `'=` and CR LF, four characters each, and one row to fill up.
  const many = Array.from({ length: 200000 }, () => ['=']);
  many.push(['a'.repeat(199998)]);
  assert.equal(writeCsv(many, ON).length, 1000000);
  const back = parseCsv(writeCsv(many, ON));
  assert.ok(back.length === 200001 && back.every((row, r) => row.length === 1 && (r === 200000 || row[0] === "'=")));
});

test('T1 and T2: 400 tables of fields of up to 300 characters, drawn from all 65,536 code units', () => {
  let state = 2026;
  const next = (n) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * n);
  };
  const marks = ['=', '+', '-', '@', '\t', '\r', '\n', ',', '"', BOM, "'", ' '];
  const guarded = (field) => (marks.slice(0, 6).includes(field.slice(0, 1)) ? `'${field}` : field);
  let longest = 0;
  for (let i = 0; i < 400; i += 1) {
    const rows = [];
    const count = 1 + next(20);
    for (let r = 0; r < count; r += 1) {
      const row = [];
      const width = 1 + next(6);
      for (let f = 0; f < width; f += 1) {
        let field = '';
        const length = next(4) === 0 ? next(300) : next(8);
        // One character in three is one that has a meaning; the others are any code unit at all.
        for (let p = 0; p < length; p += 1) {
          field += next(3) === 0 ? marks[next(marks.length)] : String.fromCharCode(next(0x10000));
        }
        row.push(field);
      }
      rows.push(row);
    }
    const plain = writeCsv(rows);
    longest = Math.max(longest, plain.length);
    assert.ok(same(parseCsv(plain), rows), `T1, table ${i}`);
    assert.ok(same(parseCsv(writeCsv(rows, ON)), rows.map((row) => row.map(guarded))), `T2, table ${i}`);
    // W6: every record ends with CR LF, the last one too.
    assert.ok(plain.endsWith('\r\n'));
  }
  assert.ok(longest > 2000, `the longest text was ${longest} characters`);
});
