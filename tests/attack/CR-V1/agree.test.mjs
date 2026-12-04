// CR-V1: the two functions against each other. What the reader gives, the writer takes; what the writer gives, the
// reader takes, and gives the rows back (T1), with the guard as W8 changes them (T2). Tried on every short text, on
// every code unit and on rows of empty fields, where a line too many or too few would show.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv } from '../../../src/parse.js';
import { writeCsv } from '../../../src/write.js';

const BOM = String.fromCharCode(0xfeff);
const ON = { guard: true };
const RUN = ['=', '+', '-', '@', '\t', '\r'];

/** W8, worked out here: a single quote in front of a field that starts with one of the six characters. */
function guarded(field) {
  return RUN.includes(field.slice(0, 1)) ? `'${field}` : field;
}

/** Whether `rows` holds the same fields as `asked`, row by row. */
function same(rows, asked) {
  if (!Array.isArray(rows) || rows.length !== asked.length) return false;
  return rows.every((row, r) => row.length === asked[r].length && row.every((field, f) => field === asked[r][f]));
}

/** Every text of 0 to `longest` characters over `alphabet`, each given to `visit` once. */
function everyText(alphabet, longest, visit, text = '') {
  visit(text);
  if (text.length < longest) for (const c of alphabet) everyText(alphabet, longest, visit, text + c);
}

/** What goes wrong for `rows` between the two functions, or '' when T1, T2 and the two below hold. */
function fault(rows) {
  const plain = writeCsv(rows);
  if (!same(parseCsv(plain), rows)) return 'T1';
  // What the writer writes is one fixed text for its rows: read and written again, it is the same text.
  if (writeCsv(parseCsv(plain)) !== plain) return 'the text is not the same when read and written again';
  const safe = writeCsv(rows, ON);
  const asked = rows.map((row) => row.map(guarded));
  if (!same(parseCsv(safe), asked)) return 'T2';
  // The guard does not stack: a guarded field starts with a single quote, which is none of the six.
  if (writeCsv(asked, ON) !== safe) return 'the guard changed a field that was guarded already';
  return '';
}

test('every text of up to 6 characters over 7 that parseCsv reads gives rows that writeCsv writes back', () => {
  const differ = [];
  let texts = 0;
  let read = 0;
  everyText(['a', ',', '"', '\r', '\n', '=', BOM], 6, (text) => {
    texts += 1;
    let rows;
    try {
      rows = parseCsv(text);
    } catch (error) {
      if (!(error instanceof SyntaxError) && differ.length < 10) differ.push({ text, error: String(error) });
      return;
    }
    read += 1;
    let wrong;
    try {
      wrong = fault(rows);
    } catch (error) {
      wrong = `thrown: ${String(error)}`;
    }
    if (wrong !== '' && differ.length < 10) differ.push({ text, wrong });
  });
  assert.equal(texts, 137257);
  assert.ok(read > 20000 && read < texts, `${read} of the texts are read`);
  assert.deepEqual(differ, []);
});

test('each of the 65,536 code units is read back at the start, in the middle and at the end of a field', () => {
  const differ = [];
  const named = [];
  for (let code = 0; code < 0x10000; code += 1) {
    const u = String.fromCharCode(code);
    const rows = [[u, `${u}=`, `=${u}`, `"${u}`, `${u},`], [`${BOM}${u}`, `${u}${BOM}`, u + u, `a${u}b`]];
    let wrong;
    try {
      wrong = fault(rows);
    } catch (error) {
      wrong = `thrown: ${String(error)}`;
    }
    if (wrong !== '' && differ.length < 10) differ.push({ code, wrong });
    // T2: exactly the fields W8 names get the single quote. Read back, which code units did?
    if (parseCsv(writeCsv([[`${u}x`]], ON))[0][0] !== `${u}x`) named.push(code);
  }
  assert.deepEqual(differ, []);
  assert.deepEqual(named, [0x09, 0x0d, 0x2b, 0x2d, 0x3d, 0x40]);
});

test('every table of up to 4 rows of up to 3 fields over the empty field and a letter: no row lost or added', () => {
  const kinds = [];
  for (const a of ['', 'a']) {
    kinds.push([a]);
    for (const b of ['', 'a']) {
      kinds.push([a, b]);
      for (const c of ['', 'a']) kinds.push([a, b, c]);
    }
  }
  assert.equal(kinds.length, 14);
  const differ = [];
  let count = 0;
  const grow = (rows) => {
    count += 1;
    const wrong = fault(rows);
    if (wrong !== '' && differ.length < 10) differ.push({ rows, wrong });
    if (rows.length < 4) for (const kind of kinds) grow([...rows, kind]);
  };
  grow([]);
  assert.equal(count, 41371);
  assert.deepEqual(differ, []);
});

test('the tables of sections 2 and 3 agree: each text of one is the rows of the other', () => {
  // Section 3, without the guard: [rows, text]. The text is read back as the rows.
  const written = [
    [[], ''], [[['a', 'b'], ['c']], 'a,b\r\nc\r\n'], [[['']], '\r\n'], [[['', '']], ',\r\n'],
    [[[' x ', '\t']], ' x ,\t\r\n'], [[['a,b', 'say "hi"']], '"a,b","say ""hi"""\r\n'],
    [[['two\nlines']], '"two\nlines"\r\n'], [[[`${BOM}a`]], `"${BOM}a"\r\n`],
  ];
  for (const [rows, text] of written) {
    assert.equal(writeCsv(rows), text);
    assert.deepEqual(parseCsv(text), rows, JSON.stringify(text));
  }
  // Section 3, with the guard: the text is read back as the rows with the single quotes of W8.
  assert.deepEqual(parseCsv("'=1+2,'-5,'@a,a=b,\r\n"), [["'=1+2", "'-5", "'@a", 'a=b', '']]);
  assert.deepEqual(parseCsv('"\'=A1,B1"\r\n'), [["'=A1,B1"]]);
  // Section 2: [text, answer]. The answer is written and read back as itself.
  const readTable = [
    ['', []], ['a', [['a']]], ['a\n', [['a']]], ['a\r\n', [['a']]], ['a\n\n', [['a'], ['']]], ['\n', [['']]],
    ['a,b\nc', [['a', 'b'], ['c']]], [',', [['', '']]], [' a ,b', [[' a ', 'b']]], ['"a,b",c', [['a,b', 'c']]],
    ['"say ""hi"""', [['say "hi"']]], ['"two\nlines"', [['two\nlines']]], ['""', [['']]], [`${BOM}a`, [['a']]],
  ];
  for (const [text, answer] of readTable) {
    assert.deepEqual(parseCsv(text), answer, JSON.stringify(text));
    assert.equal(fault(answer), '', JSON.stringify(text));
  }
});
