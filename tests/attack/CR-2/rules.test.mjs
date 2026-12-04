// CR-A2: which rule decides (B1), and which options are read (W4, W5). Every pair of faults is tried: a fault among
// the rows together with a fault in the options, and two faults among the rows in either order.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { writeCsv } from '../../../src/write.js';
import { outcome } from './reference.mjs';

class Options {
  guard = true;
}

// W1: not an array.
const NOT_ROWS = [null, undefined, 'a,b', 5, { length: 1, 0: ['a'] }, new Set([['a']]), () => [['a']]];
// W2: a row that is not an array or a field that is not a string, also behind a row with no fields (W3).
const BAD_FIELDS = [
  [['a'], 'b'], [['a', 1]], [[null]], [[undefined]], [[], ['a', 5]], [[], null], [[new String('a')]],
  [[['a']]], [, ['a']], [['a', , 'b']], [[], [], [Symbol.iterator]], [['a'], { length: 1, 0: 'a' }], [[], [1n]],
];
// W3: a row with no fields, and no fault of W2 anywhere.
const NO_FIELDS = [[[]], [['a'], []], [[], ['a']], [[''], [], ['']]];
// W4 and W5: every one is a TypeError when the rows are good.
const BAD_OPTIONS = [
  null, [], () => {}, new Map(), new Date(0), new Options(), 5, 'guard', true, 1n, Symbol('guard'),
  { guard: true, other: 1 }, { Guard: true }, { other: undefined }, Object.create({ guard: true }),
  { guard: 1 }, { guard: 'true' }, { guard: null }, { guard: 0 }, { guard: new Boolean(true) }, { guard: [] },
];

test('B1: a fault among the rows decides before any fault in the options, whatever the options are', () => {
  for (const options of [undefined, { guard: true }, ...BAD_OPTIONS]) {
    for (const rows of NOT_ROWS) assert.equal(outcome(() => writeCsv(rows, options)), 'TypeError');
    for (const rows of BAD_FIELDS) assert.equal(outcome(() => writeCsv(rows, options)), 'TypeError');
    for (const rows of NO_FIELDS) assert.equal(outcome(() => writeCsv(rows, options)), 'RangeError');
  }
  for (const options of BAD_OPTIONS) {
    assert.equal(outcome(() => writeCsv([['a']], options)), 'TypeError');
    assert.equal(outcome(() => writeCsv([], options)), 'TypeError', 'no rows, and the options are still checked');
  }
});

test('B1: W2 is checked for every row and every field before W3 is checked for any row', () => {
  // A row with no fields at every place among five rows, and one fault of W2 at every other place.
  for (let empty = 0; empty < 5; empty += 1) {
    for (let bad = 0; bad < 5; bad += 1) {
      if (bad === empty) continue;
      for (const fault of [5, null, ['a', 5], [undefined], 'ab']) {
        const rows = [['a'], ['b'], ['c'], ['d'], ['e']];
        rows[empty] = [];
        rows[bad] = fault;
        assert.equal(outcome(() => writeCsv(rows)), 'TypeError', `empty at ${empty}, fault at ${bad}`);
      }
    }
    const rows = [['a'], ['b'], ['c'], ['d'], ['e']];
    rows[empty] = [];
    assert.equal(outcome(() => writeCsv(rows)), 'RangeError', `empty at ${empty} alone`);
  }
});

test('B1: when the rows are refused the options are never looked at', () => {
  const touched = [];
  const watch = new Proxy({}, {
    get(target, name) {
      touched.push(name);
      return undefined;
    },
  });
  const options = new Proxy({ guard: true }, watch);
  for (const rows of [...NOT_ROWS, ...BAD_FIELDS]) assert.equal(outcome(() => writeCsv(rows, options)), 'TypeError');
  for (const rows of NO_FIELDS) assert.equal(outcome(() => writeCsv(rows, options)), 'RangeError');
  assert.deepEqual(touched, []);
  // With good rows the same options are read, and the guard is on.
  assert.equal(writeCsv([['=1']], options), "'=1\r\n");
  assert.ok(touched.length > 0);
});

test('W4: which values are read as options, and the guard each one asks for', () => {
  const on = (options) => writeCsv([['=1']], options) === "'=1\r\n";
  const off = (options) => writeCsv([['=1']], options) === '=1\r\n';
  const bare = Object.assign(Object.create(null), { guard: true });
  let reads = 0;
  const once = {
    get guard() {
      reads += 1;
      return true;
    },
  };
  assert.ok(on({ guard: true }) && on(bare) && on(Object.freeze({ guard: true })) && on(once));
  assert.equal(reads, 1, 'the guard is read once');
  assert.ok(on(new Proxy({ guard: true }, {})) && on(new Proxy(bare, {})));
  assert.ok(on({ guard: true, [Symbol('other')]: 1 }), 'a symbol key does not count');
  assert.ok(on(Object.defineProperty({ guard: true }, 'other', { value: 1 })), 'a hidden key does not count');
  assert.ok(off({}) && off(Object.create(null)) && off({ guard: false }) && off({ guard: undefined }));
  assert.ok(off(Object.defineProperty({}, 'guard', { value: true })), 'a hidden guard is not an option');
  assert.ok(off(new Proxy({}, {})) && off(Object.freeze({})));
});

test('W4: a Map, a Date, an array and a function are refused whatever their prototype is now', () => {
  const made = [
    () => new Map(), () => new Map([['guard', true]]), () => Object.assign(new Map(), { guard: true }),
    () => new Date(0), () => new Date(NaN), () => Object.assign(new Date(0), { guard: true }),
    () => [], () => Object.assign([], { guard: true }), () => () => {}, () => function guard() {},
    () => new Proxy([], {}), () => new Proxy(() => {}, {}),
  ];
  for (const make of made) {
    for (const prototype of [undefined, null, Object.prototype]) {
      const options = make();
      if (prototype !== undefined) Object.setPrototypeOf(options, prototype);
      assert.equal(outcome(() => writeCsv([['a']], options)), 'TypeError');
    }
  }
});

test('W5: only true and false are a guard: nothing is converted', () => {
  const values = [1, 0, -0, NaN, 'true', 'false', '', null, [], {}, new Boolean(false), 1n, Symbol('true'), () => true];
  for (const guard of values) assert.equal(outcome(() => writeCsv([['=1']], { guard })), 'TypeError');
  assert.equal(writeCsv([['=1']], { guard: false }), '=1\r\n');
  assert.equal(writeCsv([['=1']], { guard: true }), "'=1\r\n");
});
