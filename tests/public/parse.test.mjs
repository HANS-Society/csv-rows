import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv } from '../../src/parse.js';

test('rows and fields, nothing trimmed', () => {
  assert.deepEqual(parseCsv('a,b\nc'), [['a', 'b'], ['c']]);
  assert.deepEqual(parseCsv('a,b\r\nc,d\r\n'), [['a', 'b'], ['c', 'd']]);
  assert.deepEqual(parseCsv(','), [['', '']]);
  assert.deepEqual(parseCsv(' a ,b'), [[' a ', 'b']]);
});

test('one line end at the very end makes no row; any other does', () => {
  assert.deepEqual(parseCsv(''), []);
  assert.deepEqual(parseCsv('a\n'), [['a']]);
  assert.deepEqual(parseCsv('a\n\n'), [['a'], ['']]);
  assert.deepEqual(parseCsv('\n'), [['']]);
});

test('quoted fields hold commas, quotes and line ends', () => {
  assert.deepEqual(parseCsv('"a,b",c'), [['a,b', 'c']]);
  assert.deepEqual(parseCsv('"say ""hi"""'), [['say "hi"']]);
  assert.deepEqual(parseCsv('"two\r\nlines",x'), [['two\r\nlines', 'x']]);
  assert.deepEqual(parseCsv('""'), [['']]);
});

test('a byte order mark at the start is dropped', () => {
  assert.deepEqual(parseCsv('\uFEFFa,b'), [['a', 'b']]);
});

test('malformed text', () => {
  for (const text of ['a"b', '"a"b', '"abc', 'a\rb']) {
    assert.throws(() => parseCsv(text), SyntaxError, JSON.stringify(text));
  }
});

test('the wrong kind of argument', () => {
  assert.throws(() => parseCsv(5), TypeError);
  assert.throws(() => parseCsv('a'.repeat(1000001)), RangeError);
});
