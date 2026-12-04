// CR-A1: texts the public tests do not try, each with the answer sections 1 and 2 of SPEC.md give it, worked out by
// hand. The reader of reference.mjs is asked for the same answer, so a slip in either one shows.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv } from '../../../src/parse.js';
import { BOM, expected, outcome } from './reference.mjs';

const BAD = 'SyntaxError';

/** Each text of `table` is read as its answer says, by parseCsv and by the reference. */
function reads(table) {
  for (const [text, answer] of table) {
    assert.deepEqual(outcome(parseCsv, text), answer, `parseCsv(${JSON.stringify(text)})`);
    assert.deepEqual(expected(text), answer, `the reference, ${JSON.stringify(text)}`);
  }
}

test('C6: fields made of quotes alone, and a doubled quote at either end of a field', () => {
  reads([
    ['""""', [['"']]], ['""""""', [['""']]], ['"""', BAD], ['"""""', BAD], ['"""""""', BAD],
    ['"",""', [['', '']]], ['"",', [['', '']]], [',""', [['', '']]], ['""\n""', [[''], ['']]],
    ['""""\n', [['"']]], ['"""",""""', [['"', '"']]], ['"a"""', [['a"']]], ['"""a"', [['"a']]],
    ['"a""",b', [['a"', 'b']]], ['"a""b"', [['a"b']]], ['"a"""b', BAD], ['"a"" "', [['a" ']]],
    ['"" ', BAD], ['""a', BAD], ['"""" ""', BAD], ['"","', BAD], ['""""",', BAD],
  ]);
});

test('C4 and C6: a comma, a CR and an LF are text inside a quoted field, and are not right after it', () => {
  reads([
    ['"\r"', [['\r']]], ['"a\rb"', [['a\rb']]], ['"\r\n"', [['\r\n']]], ['"\n"\n', [['\n']]],
    ['"\n"\r\n"\r"', [['\n'], ['\r']]], ['"a\r"\r\n', [['a\r']]], ['"a"\r\n', [['a']]],
    ['"a"\n"b"', [['a'], ['b']]], ['"a",\n', [['a', '']]], ['","', [[',']]], ['",",","', [[',', ',']]],
    ['"\n\n"', [['\n\n']]], ['"a\n,b"\n', [['a\n,b']]], ['"\r\r"\r\n', [['\r\r']]],
    ['"a"\r"b"', BAD], ['"a"\n\r', BAD], ['"a\n', BAD], ['"a\r\n', BAD], ['"a,', BAD], ['"a"\r', BAD],
  ]);
});

test('C4 and C5: empty lines and empty fields at the start and at the end of a text', () => {
  reads([
    [',\n', [['', '']]], [',\n,', [['', ''], ['', '']]], ['\n\n', [[''], ['']]], ['\r\n\n', [[''], ['']]],
    ['\n\r\n', [[''], ['']]], ['a\n\r\n', [['a'], ['']]], ['\n,', [[''], ['', '']]], ['a,\n', [['a', '']]],
    ['a,', [['a', '']]], [',a', [['', 'a']]], [',,', [['', '', '']]], ['\na', [[''], ['a']]],
    ['\r\n', [['']]], ['\r\na', [[''], ['a']]], ['a\r\n\r\n', [['a'], ['']]], ['a\n\n\n', [['a'], [''], ['']]],
    ['\n\r', BAD], ['\r\r\n', BAD], ['\r', BAD], ['a,\r', BAD], [',\r,', BAD], ['a\n\rb', BAD],
  ]);
});

test('C3: a byte order mark at the edges: alone, doubled, before a quote, after a line end', () => {
  reads([
    [BOM, []], [`${BOM}\n`, [['']]], [BOM + BOM, [[BOM]]], [`${BOM}"a"`, [['a']]], [`${BOM},`, [['', '']]],
    [`a${BOM}`, [[`a${BOM}`]]], [`"${BOM}"`, [[BOM]]], [`\n${BOM}`, [[''], [BOM]]],
    [`${BOM}\r\n${BOM}`, [[''], [BOM]]], [`,${BOM}`, [['', BOM]]], [`${BOM} `, [[' ']]], [`${BOM}""`, [['']]],
    [`${BOM}"${BOM}",${BOM}`, [[BOM, BOM]]], [`${BOM}"`, BAD], [`${BOM}a"`, BAD], [`${BOM}\r`, BAD],
    [`${BOM}${BOM}"a"`, BAD], [`${BOM}"a"${BOM}`, BAD],
  ]);
});

test('B3: a character that only looks like a comma, a quote or a line end is text', () => {
  // The line and paragraph separators, NEL, VT, FF, NUL, the record separator, a no-break space, a wide comma, a
  // wide quote and the two curly quotes.
  const codes = [0x2028, 0x2029, 0x85, 0x0b, 0x0c, 0x00, 0x1e, 0xa0, 0xff0c, 0xff02, 0x201c, 0x201d];
  for (const c of codes.map((code) => String.fromCharCode(code))) {
    reads([
      [`a${c}b,${c}`, [[`a${c}b`, c]]], [`${c}\n${c}`, [[c], [c]]], [`"${c}"`, [[c]]], [`${c}"`, BAD],
      [`"a"${c}`, BAD],
    ]);
  }
  // Neither a semicolon nor a tab cuts a field, a single quote does not quote, and a backslash does not escape.
  reads([
    ['a;b\tc', [['a;b\tc']]], ["'a,b'", [["'a", "b'"]]], ['a\\,b', [['a\\', 'b']]], ['"a\\"', [['a\\']]],
    ['"a\\",b', [['a\\', 'b']]], ['"a\\"b"', BAD], ['\\"a', BAD], ['"a\\""', BAD],
  ]);
});

test('B3: a surrogate is kept as it is, in a pair or alone, plain or quoted', () => {
  const high = String.fromCharCode(0xd83d);
  const low = String.fromCharCode(0xde00);
  const rows = parseCsv(`${high}${low},${high},${low}\n"${low}${high}"\n${low}`);
  assert.deepEqual(rows.map((row) => row.map((field) => field.length)), [[2, 1, 1], [2], [1]]);
  assert.ok(rows[0][0] === high + low && rows[0][1] === high && rows[0][2] === low);
  assert.ok(rows[1][0] === low + high && rows[2][0] === low);
  reads([[`${high}"`, BAD], [`"${high}`, BAD], [`"${low}"${high}`, BAD], [`${high}\r${low}`, BAD]]);
});

test('C1 before C2: a value that is like a long string is a TypeError, and is never asked for its text', () => {
  const asked = [];
  const quiet = (name) => () => {
    asked.push(name);
    return 'a,b';
  };
  const values = [
    new String('a,b'), ['a,b'], ['a', 'b'], { length: 2_000_000 }, new Array(1_000_001), Object('"'),
    { toString: quiet('toString'), valueOf: quiet('valueOf'), [Symbol.toPrimitive]: quiet('toPrimitive') },
    0, 1n, true, null, undefined, Symbol('a,b'), () => 'a,b',
  ];
  for (const value of values) assert.equal(outcome(parseCsv, value), 'TypeError', typeof value);
  assert.equal(outcome(parseCsv), 'TypeError', 'no argument');
  assert.deepEqual(asked, []);
});

test('section 2: the answer is a new array of new arrays of strings on every call', () => {
  const text = 'a,b\n"c"\n';
  const first = parseCsv(text);
  const second = parseCsv(text);
  assert.deepEqual(first, [['a', 'b'], ['c']]);
  assert.ok(Array.isArray(first) && first.every((row) => Array.isArray(row)));
  assert.ok(first.every((row) => row.every((field) => typeof field === 'string')));
  assert.notEqual(first, second);
  for (let i = 0; i < first.length; i += 1) assert.notEqual(first[i], second[i]);
  // Changing one answer changes no later one.
  first[0].push('x');
  first.length = 0;
  second[1][0] = 'y';
  assert.deepEqual(parseCsv(text), [['a', 'b'], ['c']]);
});
