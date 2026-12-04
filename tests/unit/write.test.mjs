// CR-2: writeCsv against sections 1, 3 and 4 of SPEC.md. Characters outside ASCII are built from their code, so
// this file holds none of them.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv } from '../../src/parse.js';
import { writeCsv } from '../../src/write.js';

const MARK = String.fromCharCode(0xfeff);

/** W8 as SPEC.md words it: the field with a single quote in front when it starts with one of the six. */
const lifted = (field) => {
  return ['=', '+', '-', '@', '\t', '\r'].some((start) => field.startsWith(start)) ? `'${field}` : field;
};

/** W7 put into code a second time: whole-string tests, and no loop over the characters. */
function fieldText(field) {
  const quoted = [',', '"', '\r', '\n'].some((one) => field.includes(one)) || field.startsWith(MARK);
  return quoted ? `"${field.split('"').join('""')}"` : field;
}

/** W6 to W8 put into code a second time. */
function textOf(rows, guard = false) {
  return rows.map((row) => `${row.map((field) => fieldText(guard ? lifted(field) : field)).join(',')}\r\n`).join('');
}

/** A fixed run of whole numbers below `limit`: the same on every machine, with no clock and no random source. */
function run(count, limit, start = 12345) {
  const numbers = [];
  let state = start;
  for (let index = 0; index < count; index += 1) {
    state = (state * 48271) % 2147483647;
    numbers.push(state % limit);
  }
  return numbers;
}

/** What a call does: 'answer', or the kind of error it throws. */
function outcome(call) {
  try {
    call();
    return 'answer';
  } catch (error) {
    if (error instanceof TypeError && error.name === 'TypeError') return 'TypeError';
    if (error instanceof RangeError && error.name === 'RangeError') return 'RangeError';
    return `another error: ${String(error)}`;
  }
}

let conversions = 0;
const convert = () => {
  conversions += 1;
  return 'a';
};
/** A value that would turn into a string, a number or a boolean if anything asked it to. */
const sly = () => ({ valueOf: convert, toString: convert, [Symbol.toPrimitive]: convert });

test('the table of section 3', () => {
  const table = [
    [[], undefined, ''],
    [[['a', 'b'], ['c']], undefined, 'a,b\r\nc\r\n'],
    [[['']], undefined, '\r\n'],
    [[['', '']], undefined, ',\r\n'],
    [[[' x ', '\t']], undefined, ' x ,\t\r\n'],
    [[['a,b', 'say "hi"']], undefined, '"a,b","say ""hi"""\r\n'],
    [[['two\nlines']], undefined, '"two\nlines"\r\n'],
    [[[`${MARK}a`]], undefined, `"${MARK}a"\r\n`],
    [[['=1+2', '-5', '@a', 'a=b', '']], { guard: true }, "'=1+2,'-5,'@a,a=b,\r\n"],
    [[['=A1,B1']], { guard: true }, '"\'=A1,B1"\r\n'],
  ];
  for (const [rows, options, text] of table) {
    assert.equal(writeCsv(rows, options), text);
    if (options === undefined) {
      assert.equal(writeCsv(rows), text);
      assert.deepEqual(parseCsv(text), rows);
    }
  }
});

test('W6: each record ends with CR LF, the last one too, and the records follow one another', () => {
  assert.equal(writeCsv([[''], [''], ['']]), '\r\n\r\n\r\n');
  assert.equal(writeCsv([['a'], ['b', 'c', 'd'], [''], ['', '']]), 'a\r\nb,c,d\r\n\r\n,\r\n');
  assert.equal(writeCsv([['', '', '']]), ',,\r\n');
  // A line end inside a field is text between quotes; the one that ends the record follows it.
  assert.equal(writeCsv([['a\r\n'], ['\r\n']]), '"a\r\n"\r\n"\r\n"\r\n');
  assert.equal(writeCsv([['\n'], ['\r'], ['\n\r']]), '"\n"\r\n"\r"\r\n"\n\r"\r\n');
  assert.equal(writeCsv([['a', 'b\nc', 'd']]), 'a,"b\nc",d\r\n');
  // The text of a table is the texts of its rows, one after another.
  const rows = [['a', ''], [''], ['"', ',', '\r\n'], [' ', '\t', `${MARK}`], ['x'], ['=', "'", 'y,z']];
  for (const options of [undefined, { guard: true }]) {
    assert.equal(writeCsv(rows, options), rows.map((row) => writeCsv([row], options)).join(''));
    assert.equal(writeCsv([...rows, ...rows], options), writeCsv(rows, options).repeat(2));
  }
  assert.equal(writeCsv(rows), `a,\r\n\r\n"""",",","\r\n"\r\n ,\t,"${MARK}"\r\nx\r\n=,',"y,z"\r\n`);
});

test('W7: a field is quoted for a comma, a quote, a CR, an LF or a mark at its start, and for nothing else', () => {
  const quoted = [[',', '","'], ['"', '""""'], ['\r', '"\r"'], ['\n', '"\n"'], [MARK, `"${MARK}"`],
    ['a,b', '"a,b"'], ['a"', '"a"""'], ['"a', '"""a"'], ['""', '""""""'], ['a""b', '"a""""b"'],
    ['a\rb', '"a\rb"'], ['a\r\nb', '"a\r\nb"'], [`${MARK}${MARK}`, `"${MARK}${MARK}"`], [`${MARK}"`, `"${MARK}"""`],
    [', ', '", "'], [' "', '" """'], ['a\n', '"a\n"'], ['",\r\n', '""",\r\n"']];
  for (const [field, text] of quoted) {
    assert.equal(writeCsv([[field]]), `${text}\r\n`);
    assert.equal(writeCsv([['x', field, 'y']]), `x,${text},y\r\n`);
    assert.deepEqual(parseCsv(writeCsv([[field], ['x', field]])), [[field], ['x', field]]);
  }
  // Written as they are: spaces, tabs, a single quote, a semicolon, other line ends of Unicode, a NUL, a mark that
  // is not at the start, half an emoji, and the characters W8 names when there is no guard.
  const plain = ['', ' ', '  a  ', '\t', 'a\tb', "'", "it's", "'a'", ';', 'a;b', '\v', '\f', String.fromCharCode(0),
    String.fromCharCode(0x85), String.fromCharCode(0x2028), String.fromCharCode(0x2029), `a${MARK}`, ` ${MARK}`,
    String.fromCharCode(0xd83d), String.fromCharCode(0xde00), String.fromCodePoint(0x1f600), '=1+2', '+1', '-5', '@a',
    'null', 'undefined', '0', 'a b', '\\', '`', 'a'.repeat(1000)];
  for (const field of plain) {
    assert.equal(writeCsv([[field]]), `${field}\r\n`);
    assert.equal(writeCsv([[field, field]]), `${field},${field}\r\n`);
  }
});

test('W8: with the guard a field that starts with = + - @ tab or CR gets a single quote, and no other does', () => {
  const guard = { guard: true };
  const guarded = [['=1+2', "'=1+2"], ['+1', "'+1"], ['-5', "'-5"], ['@a', "'@a"], ['\ta', "'\ta"], ['=', "'="],
    ['+', "'+"], ['-', "'-"], ['@', "'@"], ['\t', "'\t"], ['\r', '"\'\r"'], ['\ra', '"\'\ra"'], ['\r\n', '"\'\r\n"'],
    ['=A1,B1', '"\'=A1,B1"'], ['="a"', '"\'=""a"""'], ['-\n', '"\'-\n"'], ['==', "'=="], ["='", "'='"],
    ['@SUM(1,2)', '"\'@SUM(1,2)"'], ['-1,5', '"\'-1,5"'], ['+"', '"\'+"""'], [`=${MARK}`, `'=${MARK}`]];
  for (const [field, text] of guarded) {
    assert.equal(writeCsv([[field]], guard), `${text}\r\n`);
    assert.equal(writeCsv([['x', field, field]], guard), `x,${text},${text}\r\n`);
    // T2: read back, the field has the single quote in front.
    assert.deepEqual(parseCsv(writeCsv([[field], ['x', field]], guard)), [[`'${field}`], ['x', `'${field}`]]);
    assert.equal(writeCsv([[field]], guard), writeCsv([[`'${field}`]]));
  }
  // Only the first character counts, and only those six: not a space before them, not a single quote, not an LF,
  // not a mark, not the empty field, and not the wide forms of = + - @.
  const wide = [0xff1d, 0xff0b, 0xff0d, 0xff20, 0x2212].map((code) => `${String.fromCharCode(code)}1`);
  const left = ['', 'a', 'a=b', ' =1', '1+2', '1-2', 'a@b', 'a\t', "'=1", '"=1"', '\n=1', '\n', `${MARK}=1`, ',=1',
    ' ', '0', '_', '*', '/', '%', '!', '|', '(', '<', '>', '~', '.5', 'e', ';=1', '\v=1', '\f', ...wide];
  for (const field of left) {
    assert.equal(writeCsv([[field]], guard), writeCsv([[field]]), JSON.stringify(field));
    assert.deepEqual(parseCsv(writeCsv([['x', field]], guard)), [['x', field]]);
  }
  // The guard is true or false, and false is no guard.
  assert.equal(writeCsv([['=1', '-5']], { guard: false }), '=1,-5\r\n');
  assert.equal(writeCsv([['=1', '-5']]), '=1,-5\r\n');
});

test('W7 and W8: every field of up to four characters out of thirteen, alone and beside others', () => {
  const alphabet = ['a', ' ', ',', '"', '\r', '\n', MARK, '=', '+', '-', '@', '\t', "'"];
  const guard = { guard: true };
  let fields = [''];
  let count = 0;
  for (let length = 0; length <= 4; length += 1) {
    for (const field of fields) {
      const name = JSON.stringify(field);
      const plain = fieldText(field);
      const raised = lifted(field);
      const guarded = fieldText(raised);
      if (writeCsv([[field]]) !== `${plain}\r\n`) assert.fail(`${name} alone`);
      if (writeCsv([[field]], guard) !== `${guarded}\r\n`) assert.fail(`${name} alone, with the guard`);
      const beside = writeCsv([['x', field, ''], [field]]);
      if (beside !== `x,${plain},\r\n${plain}\r\n`) assert.fail(`${name} beside others`);
      const besideGuarded = writeCsv([['x', field, ''], [field]], guard);
      if (besideGuarded !== `x,${guarded},\r\n${guarded}\r\n`) assert.fail(`${name} beside others, with the guard`);
      // T1 and T2: at the start of the text and further on.
      const alone = parseCsv(writeCsv([[field]]));
      if (alone.length !== 1 || alone[0].length !== 1 || alone[0][0] !== field) assert.fail(`${name} read back`);
      const back = parseCsv(beside);
      if (back.length !== 2 || back[0].length !== 3 || back[1].length !== 1) assert.fail(`${name}: the rows`);
      if (back[0][0] !== 'x' || back[0][1] !== field || back[0][2] !== '' || back[1][0] !== field) {
        assert.fail(`${name} read back beside others`);
      }
      const first = parseCsv(writeCsv([[field]], guard));
      if (first.length !== 1 || first[0].length !== 1 || first[0][0] !== raised) assert.fail(`${name}: T2`);
      const again = parseCsv(besideGuarded);
      if (again.length !== 2 || again[0].length !== 3 || again[0][1] !== raised || again[1][0] !== raised) {
        assert.fail(`${name}: T2 beside others`);
      }
      count += 1;
    }
    if (length < 4) fields = fields.flatMap((field) => alphabet.map((one) => field + one));
  }
  assert.equal(count, 1 + 13 + 169 + 2197 + 28561);
});

test('B3: each of the 65,536 code units is kept; five of them make a field quoted, six make it guarded', () => {
  const guard = { guard: true };
  const quoting = [];
  const guarding = [];
  const row = [];
  for (let code = 0; code <= 0xffff; code += 1) {
    const one = String.fromCharCode(code);
    const twice = one === '"' ? '""' : one;
    row.push(one);
    const plain = writeCsv([[one]]);
    if (plain === `"${twice}"\r\n`) quoting.push(code);
    else if (plain !== `${one}\r\n`) assert.fail(`code ${code} alone`);
    const guarded = writeCsv([[one]], guard);
    if (guarded === `'${one}\r\n` || guarded === `"'${twice}"\r\n`) guarding.push(code);
    else if (guarded !== plain) assert.fail(`code ${code} alone, with the guard`);
    // Behind another character only four of them matter, and the guard does nothing.
    const inner = [0x2c, 0x22, 0x0d, 0x0a].includes(code) ? `"a${twice}"\r\n` : `a${one}\r\n`;
    if (writeCsv([[`a${one}`]], guard) !== inner) assert.fail(`code ${code} behind an a`);
  }
  assert.deepEqual(quoting, [0x0a, 0x0d, 0x22, 0x2c, 0xfeff]);
  assert.deepEqual(guarding, [0x09, 0x0d, 0x2b, 0x2d, 0x3d, 0x40]);
  // All of them in one row and in one column are read back.
  assert.deepEqual(parseCsv(writeCsv([row])), [row]);
  assert.deepEqual(parseCsv(writeCsv(row.map((one) => [one, one]))), row.map((one) => [one, one]));
  assert.deepEqual(parseCsv(writeCsv([row], guard)), [row.map(lifted)]);
});

test('T1 and T2: tables of many rows and fields are read back, and every way to ask for no guard agrees', () => {
  const pieces = ['a', 'b', ' ', ',', '"', '\r', '\n', '\r\n', MARK, '=', '-', '+', '@', '\t', "'", '""', ',"',
    String.fromCharCode(0xe9), String.fromCodePoint(0x1f600), String.fromCharCode(0xd83d), '0', ';'];
  const picks = run(400000, 1000003, 99);
  let next = 0;
  const pick = (limit) => picks[next++] % limit;
  let quotes = 0;
  let guards = 0;
  for (let table = 0; table < 2000; table += 1) {
    const rows = [];
    for (let height = 1 + pick(6); height > 0; height -= 1) {
      const row = [];
      for (let width = 1 + pick(5); width > 0; width -= 1) {
        let field = '';
        for (let length = pick(7); length > 0; length -= 1) field += pieces[pick(pieces.length)];
        row.push(field);
      }
      rows.push(row);
    }
    const copy = rows.map((row) => [...row]);
    const text = writeCsv(rows);
    if (text !== textOf(rows)) assert.fail(`table ${table}: ${JSON.stringify(rows)}`);
    assert.deepEqual(parseCsv(text), copy, `table ${table}`);
    const bare = Object.create(null);
    bare.guard = false;
    for (const options of [undefined, {}, { guard: false }, { guard: undefined }, Object.create(null), bare]) {
      if (writeCsv(rows, options) !== text) assert.fail(`table ${table}: the ways to ask for no guard differ`);
    }
    const guarded = writeCsv(rows, { guard: true });
    if (guarded !== textOf(rows, true)) assert.fail(`table ${table}, with the guard: ${JSON.stringify(rows)}`);
    assert.deepEqual(parseCsv(guarded), copy.map((row) => row.map(lifted)), `table ${table}, with the guard`);
    assert.deepEqual(rows, copy);
    if (text.includes('"')) quotes += 1;
    if (guarded !== text) guards += 1;
  }
  assert.equal(next < picks.length, true);
  assert.equal(quotes > 1500, true);
  assert.equal(guards > 1000, true);
});

test('W1 to W3 and B1: what is refused among the rows, the kind of error, and which rule decides', () => {
  const holes = ['a', 'b', 'c'];
  delete holes[1];
  const notRows = [undefined, null, 'a,b', '', 0, 1, true, 1n, Symbol('a'), {}, { length: 1, 0: ['a'] },
    new Set([['a']]), new Map(), (function list() { return arguments; })(['a']), [['a']].values(), new Uint8Array(2),
    () => [['a']], sly()];
  for (const [index, rows] of notRows.entries()) {
    assert.equal(outcome(() => writeCsv(rows)), 'TypeError', `value ${index}`);
    assert.equal(outcome(() => writeCsv(rows, { guard: true })), 'TypeError', `value ${index}`);
  }
  assert.equal(outcome(() => writeCsv()), 'TypeError');
  // W2: rows that are not arrays, and fields that are not strings. A hole reads as undefined.
  const untyped = [null, undefined, 'ab', '', 5, {}, { length: 1, 0: 'a' }, new Set(['a']), ['a'].values(), sly(),
    () => ['a'], new Uint8Array(1), [1], [null], [undefined], [true], [1n], [Symbol('a')], [['a']], [{}], [sly()],
    [new String('a')], ['a', 1], [1, 'a'], ['a', 'b', null], new Array(1), new Array(3), holes, [NaN], [() => 'a']];
  for (const [index, bad] of untyped.entries()) {
    for (const rows of [[bad], [['a'], bad], [bad, ['a']], [['a'], ['b', 'c'], bad, ['d']], [bad, bad]]) {
      assert.equal(outcome(() => writeCsv(rows)), 'TypeError', `row ${index} of the untyped ones`);
    }
    // B1: W2 on any row decides before W3 on any other, whichever stands first.
    for (const rows of [[[], bad], [bad, []], [[], ['a'], bad], [[], [], bad, []]]) {
      assert.equal(outcome(() => writeCsv(rows)), 'TypeError', `row ${index} of the untyped ones beside []`);
    }
  }
  assert.equal(outcome(() => writeCsv(new Array(1))), 'TypeError');
  assert.equal(outcome(() => writeCsv(new Array(4294967295))), 'TypeError');
  assert.equal(outcome(() => writeCsv([new Array(4294967295)])), 'TypeError');
  // W3: a row with no fields, wherever it stands.
  for (const rows of [[[]], [['a'], []], [[], ['a']], [['a'], [], ['b']], [[], []], [[''], []]]) {
    assert.equal(outcome(() => writeCsv(rows)), 'RangeError');
  }
  // B1: the rules about the rows come before the rules about the options.
  const options = [null, 5, 'guard', [], new Map(), { quote: true }, { guard: 'yes' }, { guard: 1, quote: 2 }];
  for (const [index, bad] of options.entries()) {
    assert.equal(outcome(() => writeCsv([[]], bad)), 'RangeError', `options ${index}`);
    assert.equal(outcome(() => writeCsv([['a'], []], bad)), 'RangeError', `options ${index}`);
    assert.equal(outcome(() => writeCsv([[], [5]], bad)), 'TypeError', `options ${index}`);
    assert.equal(outcome(() => writeCsv('a', bad)), 'TypeError', `options ${index}`);
    assert.equal(outcome(() => writeCsv([['a']], bad)), 'TypeError', `options ${index}`);
    assert.equal(outcome(() => writeCsv([], bad)), 'TypeError', `options ${index}`);
  }
  assert.equal(conversions, 0);
});

test('W4: which options are read, which are refused, and which keys count', () => {
  const rows = [['=1', 'a']];
  const plain = '=1,a\r\n';
  const guarded = "'=1,a\r\n";
  class Options {
    constructor() {
      this.guard = true;
    }
  }
  const bare = Object.create(null);
  bare.guard = true;
  // No guard: nothing to read, or nothing that counts. A key that is not enumerable, or is a symbol, does not count.
  const defaults = [undefined, {}, Object.create(null), { guard: undefined }, { guard: false }, Object.freeze({}),
    new Proxy({}, {}), Object.defineProperty({}, 'quote', { value: true }), { [Symbol('quote')]: true },
    Object.defineProperty({}, 'guard', { value: true }), Object.defineProperty({}, 'guard', { value: 'yes' }),
    { [Symbol('guard')]: true }, Object.defineProperty({ guard: false }, 'other', { value: 1 })];
  for (const [index, options] of defaults.entries()) {
    assert.equal(writeCsv(rows, options), plain, `options ${index}`);
  }
  assert.equal(writeCsv(rows), plain);
  const asked = [{ guard: true }, bare, Object.freeze({ guard: true }), new Proxy({ guard: true }, {}),
    { get guard() { return true; } }, Object.assign(Object.create(null), { guard: true }),
    { guard: true, [Symbol('quote')]: 1 }, Object.defineProperty({ guard: true }, 'quote', { value: 1 })];
  for (const [index, options] of asked.entries()) {
    assert.equal(writeCsv(rows, options), guarded, `options ${index}`);
  }
  // Refused: what is not an object, and an object whose prototype is neither Object.prototype nor null.
  const refused = [null, 0, 1, NaN, '', 'guard', true, false, 1n, Symbol('guard'), [], [true], ['guard'],
    () => ({ guard: true }), function named() {}, class {}, new Map(), new Map([['guard', true]]), new Set(),
    new Date(0), new Options(), Object.create({}), Object.create({ guard: true }), Object.create(Object.create(null)),
    /guard/, new String('guard'), new Boolean(true), new Number(1), new Error('guard'), new Uint8Array(1),
    Promise.resolve(), new WeakMap(), sly.bind(null), new Proxy([], {}), new Proxy(new Options(), {}),
    // An array, a function, a Map and a Date stay what they are when their prototype is replaced.
    Object.setPrototypeOf([], Object.prototype), Object.setPrototypeOf([], null),
    Object.setPrototypeOf(() => true, Object.prototype), Object.setPrototypeOf(() => true, null),
    Object.setPrototypeOf(new Map(), Object.prototype), Object.setPrototypeOf(new Map([['guard', true]]), null),
    Object.setPrototypeOf(new Date(0), Object.prototype), Object.setPrototypeOf(new Date(NaN), null),
    Object.assign(Object.setPrototypeOf(new Map(), null), { guard: true }),
    Object.assign(Object.setPrototypeOf(new Date(0), Object.prototype), { guard: false })];
  for (const [index, options] of refused.entries()) {
    assert.equal(outcome(() => writeCsv(rows, options)), 'TypeError', `refused ${index}`);
    assert.equal(outcome(() => writeCsv([], options)), 'TypeError', `refused ${index}, no rows`);
  }
  // Any key but guard, whatever its value, beside a good guard too.
  const keyed = [{ quote: true }, { quote: undefined }, { guard: true, quote: undefined }, { Guard: true },
    { GUARD: true }, { 'guard ': true }, { ' guard': true }, { guards: true }, { 0: true }, { '': true },
    { guard: false, delimiter: ',' }, { toString: undefined }, Object.assign(Object.create(null), { quote: 1 }),
    { guard: true, guard2: true }, { length: 0 }];
  for (const [index, options] of keyed.entries()) {
    assert.equal(outcome(() => writeCsv(rows, options)), 'TypeError', `key ${index}`);
  }
  assert.equal(conversions, 0);
});

test('W4: a guard that is not an own key is not read, even when every object has one', () => {
  const rows = [['=1']];
  const results = [];
  try {
    // For as long as this block runs, every plain object has a guard and a quote that are not its own.
    Object.prototype.guard = true;
    Object.prototype.quote = true;
    results.push(writeCsv(rows), writeCsv(rows, {}), writeCsv(rows, { guard: false }), writeCsv(rows, { guard: true }),
      writeCsv(rows, { guard: undefined }), writeCsv(rows, Object.create(null)));
    Object.prototype.guard = 'yes';
    results.push(writeCsv(rows, {}), writeCsv(rows, { guard: undefined }));
  } finally {
    delete Object.prototype.guard;
    delete Object.prototype.quote;
  }
  assert.deepEqual(results, ['=1\r\n', '=1\r\n', '=1\r\n', "'=1\r\n", '=1\r\n', '=1\r\n', '=1\r\n', '=1\r\n']);
  assert.equal('guard' in {}, false);
  assert.equal('quote' in {}, false);
});

test('W5: guard is true or false; anything else is a TypeError, and nothing is converted', () => {
  const values = [null, 0, 1, -1, NaN, '', 'true', 'false', 'yes', [], [true], {}, { guard: true }, () => true, 1n,
    Symbol('true'), new Boolean(true), new Boolean(false), sly(), new Date(0)];
  for (const [index, guard] of values.entries()) {
    assert.equal(outcome(() => writeCsv([['a']], { guard })), 'TypeError', `value ${index}`);
    assert.equal(outcome(() => writeCsv([], { guard })), 'TypeError', `value ${index}, no rows`);
    const bare = Object.create(null);
    bare.guard = guard;
    assert.equal(outcome(() => writeCsv([['a']], bare)), 'TypeError', `value ${index}, no prototype`);
  }
  assert.equal(writeCsv([['-a']], { guard: true }), "'-a\r\n");
  assert.equal(writeCsv([['-a']], { guard: false }), '-a\r\n');
  assert.equal(writeCsv([], { guard: true }), '');
  assert.equal(conversions, 0);
});

test('B2: the arguments are left as they were, and each row and each field is read once', () => {
  const frozen = Object.freeze([Object.freeze(['a', '=b', 'c,d']), Object.freeze([''])]);
  assert.equal(writeCsv(frozen, Object.freeze({ guard: true })), 'a,\'=b,"c,d"\r\n\r\n');
  assert.deepEqual(frozen, [['a', '=b', 'c,d'], ['']]);
  // Every read of an index or of the length is written down.
  const reads = [[], [], []];
  const watched = (list, log) => new Proxy(list, {
    get(target, key, receiver) {
      if (typeof key === 'string') log.push(key);
      return Reflect.get(target, key, receiver);
    },
  });
  const rows = watched([watched(['a', '=b'], reads[1]), watched(['"'], reads[2])], reads[0]);
  assert.equal(writeCsv(rows, { guard: true }), "a,'=b\r\n\"\"\"\"\r\n");
  assert.deepEqual(reads.map((log) => log.toSorted()), [['0', '1', 'length'], ['0', '1', 'length'], ['0', 'length']]);
  // A field that is a string when it is checked and a number when it is read again: it is not read again.
  let asked = 0;
  const turning = new Proxy(['ok', 'b'], {
    get(target, key, receiver) {
      if (key !== '0') return Reflect.get(target, key, receiver);
      asked += 1;
      return asked === 1 ? 'ok' : 5;
    },
  });
  assert.equal(writeCsv([turning]), 'ok,b\r\n');
  assert.equal(asked, 1);
  // Options that change the rows while they are read: what is written is what was checked.
  const changing = [['=1', 'b']];
  let looks = 0;
  const options = {
    get guard() {
      looks += 1;
      changing[0][0] = 5;
      changing.push([]);
      return true;
    },
  };
  assert.equal(writeCsv(changing, options), "'=1,b\r\n");
  assert.equal(looks, 1);
  // The text does not hang on to the rows: the same rows changed give another text, the first one stays.
  const table = [['a']];
  const first = writeCsv(table);
  table[0][0] = 'b';
  table.push(['c']);
  assert.equal(first, 'a\r\n');
  assert.equal(writeCsv(table), 'b\r\nc\r\n');
});

test('B2: no clock, no random source and no locale is read, and nothing global is changed', () => {
  const rows = [['a', 'B', '=1', 'I', 'i', String.fromCharCode(0x130), String.fromCharCode(0xdf)], ['"', ',', '\r'],
    [MARK, '', ' ']];
  const guards = [[Date, 'now'], [Math, 'random'], [Date.prototype, 'getTime'], [Date.prototype, 'valueOf'],
    [Date.prototype, 'getTimezoneOffset'], [Date.prototype, 'toString'], [Map.prototype, 'has'],
    [Map.prototype, 'get'], [String.prototype, 'localeCompare'], [String.prototype, 'toLocaleLowerCase'],
    [String.prototype, 'toLocaleUpperCase'], [String.prototype, 'toLowerCase'], [String.prototype, 'toUpperCase'],
    [String.prototype, 'normalize'], [String.prototype, 'trim'], [Intl, 'Collator'], [Intl, 'DateTimeFormat']];
  const owners = [globalThis, Object, Object.prototype, Array, Array.prototype, String, String.prototype, Map.prototype,
    Date.prototype, Function.prototype, Reflect, Math, RegExp.prototype, Symbol, Error.prototype];
  /** Each owner's own keys with what stands behind them. */
  const state = () => owners.map((owner) => Reflect.ownKeys(owner).map((key) => {
    const { value, get, set, writable, enumerable, configurable } = Reflect.getOwnPropertyDescriptor(owner, key);
    return [key, value, get, set, writable, enumerable, configurable];
  }));
  const expected = [textOf(rows), textOf(rows, true)];
  // A first look that is thrown away: looking at the global object makes Node load parts of itself.
  state();
  const before = state();
  const kept = guards.map(([owner, name]) => owner[name]);
  let reads = 0;
  let failure = null;
  const texts = [];
  try {
    for (const [owner, name] of guards) {
      owner[name] = function guard() {
        reads += 1;
        throw new Error(`${name} was called`);
      };
    }
    try {
      texts.push(writeCsv(rows), writeCsv(rows, { guard: true }), writeCsv(rows, {}), writeCsv(rows, { guard: false }));
      for (const call of [() => writeCsv(null), () => writeCsv([[1]]), () => writeCsv([[]]), () => writeCsv([], null),
        () => writeCsv([], { quote: 1 }), () => writeCsv([], { guard: 1 }), () => writeCsv([], new Date(0)),
        () => writeCsv([], new Map())]) {
        texts.push(outcome(call));
      }
    } catch (error) {
      failure = error;
    }
  } finally {
    for (const [index, [owner, name]] of guards.entries()) owner[name] = kept[index];
  }
  const after = state();
  assert.equal(failure, null);
  assert.equal(reads, 0);
  assert.deepEqual(texts, [expected[0], expected[1], expected[0], expected[0], 'TypeError', 'TypeError', 'RangeError',
    'TypeError', 'TypeError', 'TypeError', 'TypeError', 'TypeError']);
  for (const [number, keys] of before.entries()) {
    assert.equal(after[number].length, keys.length, `owner ${number}`);
    for (const [index, one] of keys.entries()) {
      const other = after[number][index];
      if (!one.every((part, place) => Object.is(part, other[place]))) {
        assert.fail(`owner ${number}: ${String(one[0])} is not what it was`);
      }
    }
  }
  // The same arguments give the same text again.
  assert.equal(writeCsv(rows), expected[0]);
  assert.equal(writeCsv(rows, { guard: true }), expected[1]);
});

test('rows of any making: a subclass of Array, a proxy, and lists whose own methods are broken', () => {
  class Table extends Array {}
  const table = Table.from([Table.from(['a', 'b,c']), ['=d']]);
  assert.equal(writeCsv(table, { guard: true }), 'a,"b,c"\r\n\'=d\r\n');
  assert.equal(writeCsv(new Proxy([new Proxy(['a', '"'], {})], {})), 'a,""""\r\n');
  // The writer asks a list for its length and its fields, and for nothing else.
  const fail = () => {
    throw new Error('a method of the list was called');
  };
  const broken = (list) => Object.assign(list, { map: fail, join: fail, forEach: fail, push: fail, slice: fail,
    [Symbol.iterator]: fail, toString: fail, extra: 5 });
  const rows = broken([broken(['a', 'b']), broken(['', 'c\n'])]);
  assert.equal(writeCsv(rows), 'a,b\r\n,"c\n"\r\n');
  assert.equal(writeCsv(rows, { guard: true }), 'a,b\r\n,"c\n"\r\n');
  // A third argument is not looked at.
  assert.equal(writeCsv([['-1']], { guard: true }, { quote: true }), "'-1\r\n");
  assert.equal(writeCsv([['-1']], undefined, null), '-1\r\n');
});

test('long tables and long fields are written whole', () => {
  // A text of exactly 1,000,000 characters is read back (T1).
  const long = 'a'.repeat(999998);
  const text = writeCsv([[long]]);
  assert.equal(text.length, 1000000);
  assert.equal(parseCsv(text)[0][0], long);
  // 300,000 quotes: each written twice, between two more.
  const quotes = '"'.repeat(300000);
  const doubled = writeCsv([[quotes, 'x']]);
  assert.equal(doubled.length, 600000 + 2 + 2 + 2);
  assert.equal(doubled, `"${'"'.repeat(600000)}",x\r\n`);
  assert.deepEqual(parseCsv(doubled), [[quotes, 'x']]);
  // One row of 200,000 empty fields, and one column of 100,000 rows.
  const wide = writeCsv([new Array(200000).fill('')]);
  assert.equal(wide, `${','.repeat(199999)}\r\n`);
  const rows = Array.from({ length: 100000 }, (_, index) => [`=${index}`, 'b,c', '']);
  const tall = writeCsv(rows, { guard: true });
  assert.equal(tall, textOf(rows, true));
  // Each record is 11 characters and the digits of its number: 1,588,890 in all. The first half is read back.
  assert.equal(tall.length, 100000 * 11 + 488890);
  const back = parseCsv(tall.slice(0, textOf(rows.slice(0, 50000), true).length));
  assert.equal(back.length, 50000);
  assert.deepEqual(back[49999], ["'=49999", 'b,c', '']);
  // Past what the reader takes, the writer still writes.
  const past = writeCsv(Array.from({ length: 300000 }, () => ['abc']));
  assert.equal(past.length, 1500000);
  assert.equal(past.endsWith('abc\r\nabc\r\n'), true);
});
