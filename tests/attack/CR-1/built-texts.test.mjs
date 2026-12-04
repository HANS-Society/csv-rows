// CR-A1: long texts. Rows are chosen first and written out here as CSV, so the answer is known before anything is
// read: parseCsv has to give the rows back. Then one character of such a text is dropped, added or changed, and
// parseCsv has to agree with the reader of reference.mjs on what is left: read, or refused.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv } from '../../../src/parse.js';
import { BOM, expected, outcome, run } from './reference.mjs';

// Fields that may be written plain, and fields that only a quoted field can hold.
const PLAIN = ['a', 'bc', ' ', ' x ', '\t', '', "'", ';', '0', '-5', '=1+2', `a${BOM}`, 'd e', '\\', '\\n'];
const QUOTED = [
  ',', '"', '""', '\n', '\r', '\r\n', 'a,b', 'say "hi"', '"x"', ',\n,', '\n\n', 'a\rb', '",\r\n"', ' "', BOM,
];

/** Rows chosen by `next`, and one way to write them as CSV: { rows, text }. */
function build(next, { mostRows, mostFields }) {
  const rows = [];
  let text = '';
  const count = 1 + next(mostRows);
  for (let r = 0; r < count; r += 1) {
    const row = [];
    const written = [];
    const fields = 1 + next(mostFields);
    for (let f = 0; f < fields; f += 1) {
      const mustQuote = next(3) === 0;
      const field = mustQuote ? QUOTED[next(QUOTED.length)] : PLAIN[next(PLAIN.length)];
      row.push(field);
      written.push(mustQuote || next(4) === 0 ? `"${field.replaceAll('"', '""')}"` : field);
    }
    rows.push(row);
    const line = written.join(',');
    const last = r === count - 1;
    // C4: a last line that is empty needs its line end, or it is no line at all.
    const lineEnd = !last || line === '' || next(2) === 0 ? ['\n', '\r\n'][next(2)] : '';
    text += line + lineEnd;
  }
  return { rows, text };
}

test('4,000 texts of up to 12 rows of up to 8 fields, written here, are read back as the rows they were', () => {
  const next = run(20261204);
  let longest = 0;
  for (let i = 0; i < 4000; i += 1) {
    const { rows, text } = build(next, { mostRows: 12, mostFields: 8 });
    longest = Math.max(longest, text.length);
    assert.deepEqual(parseCsv(text), rows, JSON.stringify(text));
    assert.deepEqual(expected(text), rows, `the reference, ${JSON.stringify(text)}`);
    // C3: the same text behind a byte order mark is the same rows.
    assert.deepEqual(parseCsv(BOM + text), rows, `behind a byte order mark, ${JSON.stringify(text)}`);
  }
  assert.ok(longest > 300, `the longest text was ${longest} characters`);
});

test('one character dropped, added or changed anywhere in 300 such texts: read or refused as C3 to C7 say', () => {
  const next = run(7);
  const marks = [',', '"', '\r', '\n', 'a', BOM];
  const differ = [];
  let count = 0;
  const check = (text) => {
    count += 1;
    const got = JSON.stringify(outcome(parseCsv, text));
    const asked = JSON.stringify(expected(text));
    if (got !== asked && differ.length < 10) differ.push({ text, got, asked });
  };
  for (let i = 0; i < 300; i += 1) {
    const { text } = build(next, { mostRows: 3, mostFields: 3 });
    for (let at = 0; at <= text.length; at += 1) {
      for (const mark of marks) check(text.slice(0, at) + mark + text.slice(at));
      if (at === text.length) continue;
      check(text.slice(0, at) + text.slice(at + 1));
      for (const mark of marks) check(text.slice(0, at) + mark + text.slice(at + 1));
    }
  }
  assert.ok(count > 50000, `${count} texts`);
  assert.deepEqual(differ, []);
});

test('C2 and B1: a fault in the last of 1,000,000 characters is a SyntaxError, one more a RangeError', () => {
  const body = 'ab,cd\r\n'.repeat(142857);
  assert.equal(body.length, 999999);
  for (const last of ['"', '\r']) {
    assert.equal(outcome(parseCsv, body + last), 'SyntaxError', JSON.stringify(last));
    assert.equal(outcome(parseCsv, `${body}${last}\n`), 'RangeError', `one more after ${JSON.stringify(last)}`);
    assert.equal(outcome(parseCsv, BOM + body + last), 'RangeError', 'a byte order mark counts');
  }
  // A quoted field of 1,000,000 characters: its closing quote is the last character, right after a doubled one.
  const open = `"${'a'.repeat(999996)}`;
  const closed = parseCsv(`${open}"""`);
  assert.ok(closed.length === 1 && closed[0].length === 1 && closed[0][0] === `${'a'.repeat(999996)}"`);
  // The same field when the last two quotes are a doubled one, so it is never closed; and one character too long.
  assert.equal(outcome(parseCsv, `${open}x""`), 'SyntaxError');
  assert.equal(outcome(parseCsv, `${open}"",`), 'SyntaxError');
  assert.equal(outcome(parseCsv, `${open}""""`), 'RangeError');
  // 499,999 doubled quotes in one field, in a text of exactly 1,000,000 characters.
  const doubled = parseCsv(`"${'""'.repeat(499999)}"`);
  assert.ok(doubled.length === 1 && doubled[0].length === 1 && doubled[0][0] === '"'.repeat(499999));
});
