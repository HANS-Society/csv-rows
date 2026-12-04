// CR-V1: tables built from a small grammar. Each field is chosen as a pair: the way it is written, and what it
// holds. So the rows are known before anything is read or written, and no second reader or writer is asked what is
// right. The reader is checked first (C3 to C6), then both together on the same rows (T1, T2).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv } from '../../../src/parse.js';
import { writeCsv } from '../../../src/write.js';

const BOM = String.fromCharCode(0xfeff);
const ON = { guard: true };

// [written, held]: five plain fields, then nine quoted ones.
const FORMS = [
  ['', ''], ['a', 'a'], [' ', ' '], ['=', '='], [`a${BOM}`, `a${BOM}`],
  ['""', ''], ['"a"', 'a'], ['","', ','], ['""""', '"'], ['"\n"', '\n'], ['"\r"', '\r'], ['"\r\n"', '\r\n'],
  ['"=1"', '=1'], [`"${BOM}"`, BOM],
];

// Every row of one or two such fields: { line, row }.
const LINES = [];
for (const [written, held] of FORMS) {
  LINES.push({ line: written, row: [held] });
  for (const [written2, held2] of FORMS) LINES.push({ line: `${written},${written2}`, row: [held, held2] });
}

/** Every table of one or two such rows, each given to `visit` once as (lines, rows). */
function everyTable(visit) {
  for (const first of LINES) {
    visit([first.line], [first.row]);
    for (const second of LINES) visit([first.line, second.line], [first.row, second.row]);
  }
}

/** Whether `rows` holds the same fields as `asked`, row by row. */
function same(rows, asked) {
  if (!Array.isArray(rows) || rows.length !== asked.length) return false;
  return rows.every((row, r) => row.length === asked[r].length && row.every((field, f) => field === asked[r][f]));
}

/** W8, worked out here: a single quote in front of a field that starts with one of the six characters. */
function guarded(field) {
  return ['=', '+', '-', '@', '\t', '\r'].includes(field.slice(0, 1)) ? `'${field}` : field;
}

test('C3 to C6: every table of up to 2 rows of up to 2 fields out of 14 is read as the rows it was built from', () => {
  const differ = [];
  let count = 0;
  everyTable((lines, rows) => {
    // Each line end is LF or CR LF. The last line may go without one, unless it is empty: then it is no line (C4).
    for (const inner of ['\n', '\r\n']) {
      for (const last of ['', '\n', '\r\n']) {
        if (last === '' && lines[lines.length - 1] === '') continue;
        const text = lines.join(inner) + last;
        count += 2;
        if (!same(parseCsv(text), rows) && differ.length < 10) differ.push({ text });
        // C3: one byte order mark in front changes nothing.
        if (!same(parseCsv(BOM + text), rows) && differ.length < 10) differ.push({ text: BOM + text });
      }
    }
  });
  assert.equal(LINES.length, 210);
  assert.ok(count > 500000, `${count} texts`);
  assert.deepEqual(differ, []);
});

test('T1: each of those 44,310 tables is written, and read back as the rows it was', () => {
  const differ = [];
  let count = 0;
  everyTable((lines, rows) => {
    count += 1;
    const text = writeCsv(rows);
    if (!same(parseCsv(text), rows) && differ.length < 10) differ.push({ rows, text });
    // Every way to ask for no guard writes the same text.
    for (const options of [undefined, {}, { guard: false }, { guard: undefined }]) {
      if (writeCsv(rows, options) !== text && differ.length < 10) differ.push({ rows, options });
    }
  });
  assert.equal(count, 44310);
  assert.deepEqual(differ, []);
});

test('T2: with the guard each of those tables is read back with a single quote on exactly the fields of W8', () => {
  const differ = [];
  let marked = 0;
  everyTable((lines, rows) => {
    const asked = rows.map((row) => row.map(guarded));
    const text = writeCsv(rows, ON);
    if (!same(parseCsv(text), asked) && differ.length < 10) differ.push({ rows, text });
    // A table that W8 leaves alone is written the same with the guard as without.
    const changed = asked.some((row, r) => row.some((field, f) => field !== rows[r][f]));
    if (changed) marked += 1;
    else if (text !== writeCsv(rows) && differ.length < 10) differ.push({ rows, text });
  });
  assert.ok(marked > 10000, `${marked} tables hold a field that W8 names`);
  assert.deepEqual(differ, []);
});
