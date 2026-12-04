// CR-1: parseCsv against sections 1 and 2 of SPEC.md. Besides the cases written out one by one, parseCsv is compared
// with C3 to C7 put into code a second time (`read` below), which takes one character at a time and never looks
// ahead, on every short text over the characters that matter.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv } from '../../src/parse.js';

// The byte order mark, U+FEFF, built from its code so that this file holds no character one cannot see.
const BOM = String.fromCharCode(0xfeff);

/** What a call does: the rows, or the kind of error it throws. */
function outcome(text) {
  try {
    return parseCsv(text);
  } catch (error) {
    for (const [kind, name] of [[TypeError, 'TypeError'], [RangeError, 'RangeError'], [SyntaxError, 'SyntaxError']]) {
      if (error instanceof kind && error.name === name) return name;
    }
    return `another error: ${String(error)}`;
  }
}

/** C3 to C7, one character at a time: the rows, or 'SyntaxError'. */
function read(text) {
  const rows = [];
  let row = [];
  let field = '';
  // start: at the start of a field. plain: in a plain field. quoted: in a quoted field. quote: right after a quote
  // in a quoted field, which closes it unless another quote follows. cr: right after a CR outside a quoted field.
  let state = 'start';
  let pending = false;
  const closeField = () => {
    row.push(field);
    field = '';
    state = 'start';
  };
  const closeRow = () => {
    closeField();
    rows.push(row);
    row = [];
    pending = false;
  };
  for (let index = text.startsWith(BOM) ? 1 : 0; index < text.length; index += 1) {
    const char = text[index];
    if (state === 'quoted') {
      if (char === '"') state = 'quote';
      else field += char;
    } else if (state === 'quote' && char === '"') {
      field += '"';
      state = 'quoted';
    } else if (state === 'cr') {
      if (char !== '\n') return 'SyntaxError';
      closeRow();
    } else {
      pending = true;
      if (char === ',') {
        closeField();
      } else if (char === '\n') {
        closeRow();
      } else if (char === '\r') {
        state = 'cr';
      } else if (char === '"') {
        if (state !== 'start') return 'SyntaxError';
        state = 'quoted';
      } else {
        if (state === 'quote') return 'SyntaxError';
        field += char;
        state = 'plain';
      }
    }
  }
  if (state === 'quoted' || state === 'cr') return 'SyntaxError';
  if (pending) closeRow();
  return rows;
}

/** Every text made of 0 to `longest` of the `parts`, shortest first. */
function* everyText(parts, longest) {
  let texts = [''];
  yield '';
  for (let length = 1; length <= longest; length += 1) {
    const next = [];
    for (const text of texts) {
      for (const part of parts) next.push(text + part);
    }
    yield* next;
    texts = next;
  }
}

/** Whether two answers are the same rows, or the same kind of error. */
function same(actual, expected) {
  if (typeof actual === 'string' || typeof expected === 'string') return actual === expected;
  if (actual.length !== expected.length) return false;
  return actual.every((row, index) => {
    return row.length === expected[index].length && row.every((field, place) => field === expected[index][place]);
  });
}

/** Rows as CSV text, as W6 and W7 of SPEC.md write them, or with every field quoted, with the line end given. */
function written(rows, { quoteAll = false, lineEnd = '\r\n' } = {}) {
  const one = (field) => {
    const quoted = quoteAll || /[",\r\n]/.test(field) || field.startsWith(BOM);
    return quoted ? `"${field.replaceAll('"', '""')}"` : field;
  };
  return rows.map((row) => `${row.map(one).join(',')}${lineEnd}`).join('');
}

/** A fixed run of whole numbers below `limit`: the same on every machine. */
function run(count, limit, start) {
  const numbers = [];
  let state = start;
  for (let index = 0; index < count; index += 1) {
    state = (state * 48271) % 2147483647;
    numbers.push(state % limit);
  }
  return numbers;
}

test('the table of section 2', () => {
  const table = [
    ['', []], ['a', [['a']]], ['a\n', [['a']]], ['a\r\n', [['a']]], ['a\n\n', [['a'], ['']]], ['\n', [['']]],
    ['a,b\nc', [['a', 'b'], ['c']]], [',', [['', '']]], [' a ,b', [[' a ', 'b']]], ['"a,b",c', [['a,b', 'c']]],
    ['"say ""hi"""', [['say "hi"']]], ['"two\nlines"', [['two\nlines']]], ['""', [['']]], [`${BOM}a`, [['a']]],
  ];
  for (const [text, rows] of table) {
    assert.deepEqual(parseCsv(text), rows, JSON.stringify(text));
    assert.deepEqual(read(text), rows, JSON.stringify(text));
  }
});

test('C1: a text that is not a string is a TypeError, and nothing turns it into one', () => {
  let conversions = 0;
  const convert = () => {
    conversions += 1;
    return 'a,b';
  };
  const values = [undefined, null, 0, 5, NaN, 5n, true, false, Symbol('a'), {}, [], ['a,b'], [['a', 'b']],
    new String('a,b'), { toString: convert, valueOf: convert }, { [Symbol.toPrimitive]: convert }, convert,
    new Uint8Array([97, 44, 98]), { length: 3 }, { length: 2000000 }];
  for (const value of values) assert.equal(outcome(value), 'TypeError', typeof value);
  assert.throws(() => parseCsv(), TypeError);
  assert.equal(conversions, 0);
});

test('C2: 1,000,000 characters are read, one more is a RangeError, a byte order mark included', () => {
  const most = 'a'.repeat(1000000);
  assert.deepEqual(parseCsv(most), [[most]]);
  assert.equal(outcome(`${most}a`), 'RangeError');
  assert.equal(outcome(`${most}\n`), 'RangeError');
  assert.equal(outcome(`${BOM}${most}`), 'RangeError');
  assert.deepEqual(parseCsv(`${BOM}${most.slice(1)}`), [[most.slice(1)]]);
  assert.equal(outcome('a,b\r\n'.repeat(200001)), 'RangeError');
  assert.equal(outcome(' '.repeat(5000000)), 'RangeError');
});

test('B1: C1 comes before C2, and C2 before C7', () => {
  // Too long and malformed in each of the four ways: the length decides.
  for (const text of ['"'.repeat(1000001), `a"${'b'.repeat(1000000)}`, `"a"b${','.repeat(1000000)}`,
    `${'a'.repeat(1000000)}\r`, `"${'a'.repeat(1000000)}`]) {
    assert.equal(outcome(text), 'RangeError');
  }
  // The same texts cut to the longest length are read, and are malformed.
  for (const text of ['"'.repeat(999999), `a"${'b'.repeat(999998)}`, `"a"b${','.repeat(999996)}`,
    `${'a'.repeat(999999)}\r`, `"${'a'.repeat(999999)}`]) {
    assert.equal(text.length <= 1000000, true);
    assert.equal(outcome(text), 'SyntaxError');
  }
  // What is not a string has no length to check: a list of 2,000,000 characters is a TypeError.
  assert.equal(outcome(Array.from({ length: 2000000 }, () => 'a')), 'TypeError');
});

test('C3: one byte order mark is dropped, and only as the first character', () => {
  assert.deepEqual(parseCsv(BOM), []);
  assert.deepEqual(parseCsv(`${BOM}\n`), [['']]);
  assert.deepEqual(parseCsv(`${BOM}a,b\r\nc`), [['a', 'b'], ['c']]);
  assert.deepEqual(parseCsv(`${BOM}${BOM}`), [[BOM]]);
  assert.deepEqual(parseCsv(`${BOM}${BOM}a`), [[`${BOM}a`]]);
  assert.deepEqual(parseCsv(`a${BOM}`), [[`a${BOM}`]]);
  assert.deepEqual(parseCsv(`a,${BOM}b\n${BOM}c`), [['a', `${BOM}b`], [`${BOM}c`]]);
  assert.deepEqual(parseCsv(` ${BOM}a`), [[` ${BOM}a`]]);
  // After the mark the text starts anew: a quote there opens a quoted field, a comma closes an empty one.
  assert.deepEqual(parseCsv(`${BOM}"a,b"`), [['a,b']]);
  assert.deepEqual(parseCsv(`${BOM}"${BOM}"`), [[BOM]]);
  assert.deepEqual(parseCsv(`${BOM},`), [['', '']]);
  assert.deepEqual(parseCsv(`"${BOM}a"`), [[`${BOM}a`]]);
  assert.equal(outcome(`${BOM}a"`), 'SyntaxError');
  assert.equal(outcome(`${BOM}"a`), 'SyntaxError');
  assert.equal(outcome(`${BOM}\r`), 'SyntaxError');
});

test('C4: a line ends at CR LF or at LF; one line end at the very end makes no row, any other does', () => {
  const table = [
    ['a\nb', [['a'], ['b']]], ['a\r\nb', [['a'], ['b']]], ['a\r\nb\nc\r\n', [['a'], ['b'], ['c']]],
    ['\n\n', [[''], ['']]], ['\r\n', [['']]], ['\r\n\r\n', [[''], ['']]], ['\n\r\n', [[''], ['']]],
    ['\n\n\n', [[''], [''], ['']]], ['a\n\nb', [['a'], [''], ['b']]], ['\na', [[''], ['a']]],
    ['\r\na\r\n', [[''], ['a']]], ['a,b\n', [['a', 'b']]], ['a,\n', [['a', '']]], [',\n,', [['', ''], ['', '']]],
    [',\r\n', [['', '']]], ['a\n ', [['a'], [' ']]], ['a\n,', [['a'], ['', '']]], [' \n', [[' ']]],
    ['a\n""', [['a'], ['']]], ['a\n""\n', [['a'], ['']]], ['""\n', [['']]], ['""\r\n""', [[''], ['']]],
  ];
  for (const [text, rows] of table) assert.deepEqual(parseCsv(text), rows, JSON.stringify(text));
});

test('C5: n commas outside quoted fields make n + 1 fields, and rows may differ in length', () => {
  assert.deepEqual(parseCsv(',,'), [['', '', '']]);
  assert.deepEqual(parseCsv('a,,b'), [['a', '', 'b']]);
  assert.deepEqual(parseCsv(',a,'), [['', 'a', '']]);
  assert.deepEqual(parseCsv('a,b,c\nd\ne,f'), [['a', 'b', 'c'], ['d'], ['e', 'f']]);
  assert.deepEqual(parseCsv('",",","'), [[',', ',']]);
  assert.deepEqual(parseCsv('"",'), [['', '']]);
  assert.deepEqual(parseCsv(',""'), [['', '']]);
  assert.deepEqual(parseCsv('"",""\r\n'), [['', '']]);
  for (const count of [0, 1, 2, 9, 100, 4096]) {
    const [row] = parseCsv(`x${','.repeat(count)}`);
    assert.equal(row.length, count + 1);
    assert.equal(row[0] === 'x' && row.slice(1).every((field) => field === ''), true);
  }
});

test('C6: a quoted field holds commas, line ends and doubled quotes, and ends at the first single quote', () => {
  const table = [
    ['"a"', [['a']]], ['"a",b', [['a', 'b']]], ['a,"b"', [['a', 'b']]], ['"a","b"', [['a', 'b']]],
    ['"a\r\nb"', [['a\r\nb']]], ['"a\rb"', [['a\rb']]], ['"\r"', [['\r']]], ['"\n"', [['\n']]], ['","', [[',']]],
    ['"a"\n"b"', [['a'], ['b']]], ['"a"\r\n"b"\r\n', [['a'], ['b']]], ['"a\n",b\nc', [['a\n', 'b'], ['c']]],
    ['""""', [['"']]], ['""""""', [['""']]], ['"a"""', [['a"']]], ['"""a"', [['"a']]], ['"a""b"', [['a"b']]],
    ['"""",""""', [['"', '"']]], ['" a "', [[' a ']]], ['"a,""b"",c"', [['a,"b",c']]], ['"\n\n"', [['\n\n']]],
    ['"line 1\nline 2",x\r\ny,"z\r\n"\r\n', [['line 1\nline 2', 'x'], ['y', 'z\r\n']]], ['"",', [['', '']]],
  ];
  for (const [text, rows] of table) assert.deepEqual(parseCsv(text), rows, JSON.stringify(text));
});

test('C7: each of the four ways to be malformed is a SyntaxError', () => {
  const malformed = [
    // a quote inside a plain field
    'a"b', 'a"', ' "a"', 'a""', 'a"b"', 'a,b"', 'a,b"c', 'a\nb"', ' "', 'a ""', '\t"a"', 'x,y, "z"', `a${BOM}"`,
    // after the closing quote, anything but a comma, a line end or the end of the text
    '"a"b', '"a" ', '""a', '"" ', '"a""b"c', '"a"\t', '"a" ,b', '"a"b,c', `"a"${String.fromCharCode(0)}`, `""${BOM}`,
    '"a"\'', '"a"a"', '""x""', '"a"b\n', '"a" \r\n',
    // a quoted field that is never closed
    '"abc', 'a,"b\n', '"a""', '"', '"""', '",', '"a,b\r\n', 'a\n"', '"a""b', 'a,b,"', '"\n', '"""""', '""" ', '","",',
    // a CR outside a quoted field that is not followed by LF
    'a\rb', 'a\r', '"a"\r', '\r', '\r\r\n', 'a\r\r\n', 'a,\r', '"a"\rb', '\n\r', 'a\r\nb\r', '\r,', 'a\r"b"',
  ];
  for (const text of malformed) {
    assert.equal(outcome(text), 'SyntaxError', JSON.stringify(text));
    assert.equal(read(text), 'SyntaxError', JSON.stringify(text));
  }
  // The error is a SyntaxError itself, with a message.
  assert.throws(() => parseCsv('a"b'), (error) => {
    return Object.getPrototypeOf(error) === SyntaxError.prototype && typeof error.message === 'string';
  });
});

test('every text of up to 7 characters over a letter, a space, the comma, the quote, CR and LF', () => {
  const seen = { rows: 0, SyntaxError: 0 };
  for (const text of everyText(['a', ' ', ',', '"', '\r', '\n'], 7)) {
    const actual = outcome(text);
    if (!same(actual, read(text))) assert.fail(`${JSON.stringify(text)} gives ${JSON.stringify(actual)}`);
    seen[typeof actual === 'string' ? actual : 'rows'] += 1;
  }
  assert.equal(seen.rows + seen.SyntaxError, (6 ** 8 - 1) / 5);
  assert.equal(seen.rows > 10000 && seen.SyntaxError > 100000, true, JSON.stringify(seen));
});

test('every text of up to 6 characters over a byte order mark, a letter, the comma, the quote and LF', () => {
  let count = 0;
  for (const text of everyText([BOM, 'a', ',', '"', '\n'], 6)) {
    const actual = outcome(text);
    if (!same(actual, read(text))) assert.fail(`${JSON.stringify(text)} gives ${JSON.stringify(actual)}`);
    count += 1;
  }
  assert.equal(count, (5 ** 7 - 1) / 4);
});

test('30,000 mixed texts of 8 to 60 characters are read as C3 to C7 say, or refused as they say', () => {
  // Quotes, commas and line ends come up often, so that many texts are well formed and many are not.
  const parts = ['a', 'b', ' ', ',', ',', '"', '"', '""', '\r\n', '\n', '\r', '"a"', '"x,y"', '"\n"', BOM, '\t'];
  const picks = run(1200000, 1000003, 77);
  const seen = { rows: 0, SyntaxError: 0 };
  let next = 0;
  for (let round = 0; round < 30000; round += 1) {
    let text = '';
    const size = 8 + (picks[next++] % 30);
    for (let index = 0; index < size && text.length < 60; index += 1) text += parts[picks[next++] % parts.length];
    const actual = outcome(text);
    if (!same(actual, read(text))) assert.fail(`${JSON.stringify(text)} gives ${JSON.stringify(actual)}`);
    seen[typeof actual === 'string' ? actual : 'rows'] += 1;
    if (typeof actual !== 'string') {
      assert.equal(actual.every((row) => Array.isArray(row) && row.every((field) => typeof field === 'string')), true);
    }
  }
  assert.equal(seen.rows + seen.SyntaxError, 30000);
  assert.equal(seen.rows > 300 && seen.SyntaxError > 300, true, JSON.stringify(seen));
  assert.equal(next < picks.length, true);
});

test('B3: every character but the comma, the quote, CR and LF is text, kept as it is, plain or quoted', () => {
  let count = 0;
  for (let code = 0; code <= 0xffff; code += 1) {
    if (code === 0x2c || code === 0x22 || code === 0x0d || code === 0x0a) continue;
    const char = String.fromCharCode(code);
    const rows = parseCsv(`x${char}y,${char}\n${char}${char},"${char}",z${char}`);
    const first = code === 0xfeff ? char : `${char}${char}`;
    if (rows.length !== 2 || rows[0].length !== 2 || rows[1].length !== 3 || rows[0][0] !== `x${char}y`
      || rows[0][1] !== char || rows[1][0] !== `${char}${char}` || rows[1][1] !== char || rows[1][2] !== `z${char}`) {
      assert.fail(`U+${code.toString(16)}`);
    }
    const alone = outcome(`${char}${char}`);
    if (!same(alone, [[first]])) assert.fail(`U+${code.toString(16)} at the start`);
    count += 1;
  }
  assert.equal(count, 65532);
  // Nothing is trimmed and nothing is read as anything but text.
  assert.deepEqual(parseCsv(' a , b\t,\t\n  \n'), [[' a ', ' b\t', '\t'], ['  ']]);
  const cells = ['1', '-2.50', '=A1+B1', 'true', 'null', '\\n', '\'x\'', '0x10', '1e3'];
  assert.deepEqual(parseCsv(cells.join(',')), [cells]);
  assert.deepEqual(parseCsv('a;b\tc|d e'), [['a;b\tc|d e']]);
});

test('what W6 and W7 write is read back, with CR LF or LF, with and without the last line end', () => {
  const pool = ['', ' ', 'a', 'bc', 'a,b', 'say "hi"', '"', '""', ',', '\n', '\r', '\r\n', 'two\nlines', 'cr\rin it',
    `${BOM}a`, `a${BOM}`, BOM, '\t', ' x ', '=1+2', '-5', '"a"', 'a"', ',,', '\n\n', 'x\r\ny\r\n', '\'', 'a\'b'];
  const picks = run(40000, 1000003, 2024);
  let next = 0;
  let count = 0;
  for (let round = 0; round < 1500; round += 1) {
    const rows = [];
    const height = 1 + (picks[next++] % 6);
    for (let line = 0; line < height; line += 1) {
      const width = 1 + (picks[next++] % 5);
      rows.push(Array.from({ length: width }, () => pool[picks[next++] % pool.length]));
    }
    for (const lineEnd of ['\r\n', '\n']) {
      for (const quoteAll of [false, true]) {
        const text = written(rows, { quoteAll, lineEnd });
        if (!same(outcome(text), rows)) assert.fail(`round ${round}: ${JSON.stringify(text)}`);
        // Without the last line end the same rows are read, unless the last line is then empty.
        const cut = text.slice(0, -lineEnd.length);
        const last = rows.at(-1);
        const expected = !quoteAll && last.length === 1 && last[0] === '' ? rows.slice(0, -1) : rows;
        if (!same(outcome(cut), expected)) assert.fail(`round ${round}, cut: ${JSON.stringify(cut)}`);
        count += 2;
      }
    }
  }
  assert.equal(count, 1500 * 8);
  assert.equal(next < picks.length, true);
});

test('the longest texts are read in one pass: a million fields, lines, quotes or letters', () => {
  const commas = parseCsv(','.repeat(1000000));
  assert.equal(commas.length, 1);
  assert.equal(commas[0].length, 1000001);
  assert.equal(commas[0].every((field) => field === ''), true);

  const lines = parseCsv('\n'.repeat(300000));
  assert.equal(lines.length, 300000);
  assert.equal(lines.every((row) => row.length === 1 && row[0] === ''), true);

  const records = parseCsv('ab,"c,d"\r\n'.repeat(100000));
  assert.equal(records.length, 100000);
  assert.equal(records.every((row) => row.length === 2 && row[0] === 'ab' && row[1] === 'c,d'), true);

  const quotes = parseCsv(`"${'""'.repeat(499999)}"`);
  assert.deepEqual([quotes.length, quotes[0].length], [1, 1]);
  assert.equal(quotes[0][0], '"'.repeat(499999));

  const letters = 'a\r\nb,c'.repeat(100000);
  assert.deepEqual(parseCsv(`"${letters}"`), [[letters]]);
  assert.equal(outcome(`"${'""'.repeat(499999)}`), 'SyntaxError');
  assert.equal(outcome(`${'a,'.repeat(499999)}"`), 'SyntaxError');
  assert.equal(outcome(`${'a,'.repeat(499999)}a"`), 'SyntaxError');
});

test('B2: new arrays every time, the same answer every time, and nothing asked of the clock or the locale', () => {
  const text = `${BOM}a,"b ""c""",\r\n\n"d\ne",f`;
  const expected = [['a', 'b "c"', ''], [''], ['d\ne', 'f']];
  const first = parseCsv(text);
  const second = parseCsv(text);
  assert.deepEqual(first, expected);
  assert.notEqual(first, second);
  assert.equal(first.every((row, index) => row !== second[index] && Array.isArray(row)), true);
  assert.equal(Object.getPrototypeOf(first) === Array.prototype, true);
  first[0][0] = 'changed';
  first[1].push('more');
  first.reverse();
  first.length = 1;
  assert.deepEqual(second, expected);
  assert.deepEqual(parseCsv(text), expected);
  assert.notEqual(parseCsv(''), parseCsv(''));

  const consulted = [];
  const owners = [[Date, 'now'], [Math, 'random'], [String.prototype, 'localeCompare'],
    [String.prototype, 'toLocaleLowerCase'], [String.prototype, 'toLocaleUpperCase'], [String.prototype, 'normalize'],
    [String.prototype, 'trim'], [String.prototype, 'trimStart'], [String.prototype, 'trimEnd']];
  if (typeof Intl === 'object') owners.push([Intl, 'Collator'], [Intl, 'Segmenter'], [Intl, 'DateTimeFormat']);
  const saved = owners.map(([owner, name]) => [owner, name, Object.getOwnPropertyDescriptor(owner, name)]);
  // The last text holds a dotted capital I and a dotless i, which a Turkish locale would change.
  const turkish = `"I,i",${String.fromCharCode(0x130, 0x131)}\n`;
  const texts = [text, '', 'a', ' a ,b\r\n', 'a"b', '"a"b', '"abc', 'a\rb', turkish];
  const before = texts.map((one) => outcome(one));
  let during;
  try {
    for (const [owner, name] of saved) {
      const value = () => {
        consulted.push(name);
        throw new Error(`${name} was called`);
      };
      Object.defineProperty(owner, name, { value, configurable: true, writable: true });
    }
    during = texts.map((one) => outcome(one));
  } finally {
    for (const [owner, name, descriptor] of saved) Object.defineProperty(owner, name, descriptor);
  }
  assert.deepEqual(consulted, []);
  assert.deepEqual(during, before);
  for (let round = 0; round < 20; round += 1) {
    assert.deepEqual(texts.toReversed().map((one) => outcome(one)).reverse(), before);
  }
});
