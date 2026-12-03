import test from 'node:test';
import assert from 'node:assert/strict';
import { writeCsv } from '../../src/write.js';

test('fields as they are, every record ended with CR LF', () => {
  assert.equal(writeCsv([['a', 'b'], ['c']]), 'a,b\r\nc\r\n');
  assert.equal(writeCsv([]), '');
  assert.equal(writeCsv([[' x ', '\t', '']]), ' x ,\t,\r\n');
});

test('quoted only when a field must be', () => {
  assert.equal(writeCsv([['a,b', 'say "hi"']]), '"a,b","say ""hi"""\r\n');
  assert.equal(writeCsv([['two\nlines', 'cr\r']]), '"two\nlines","cr\r"\r\n');
  assert.equal(writeCsv([['\uFEFFa']]), '"\uFEFFa"\r\n');
});

test('a row that is one empty field is an empty line', () => {
  assert.equal(writeCsv([['']]), '\r\n');
  assert.equal(writeCsv([['a'], [''], ['b']]), 'a\r\n\r\nb\r\n');
});

test('guard: a cell a spreadsheet would run gets a quote in front', () => {
  assert.equal(writeCsv([['=1+2', '+1', '-5', '@a', 'a=b', '']], { guard: true }), "'=1+2,'+1,'-5,'@a,a=b,\r\n");
  assert.equal(writeCsv([['=A1,B1']], { guard: true }), '"\'=A1,B1"\r\n');
  assert.equal(writeCsv([['=1+2']], { guard: false }), '=1+2\r\n');
});

test('the arguments are left as they were; options may have no prototype', () => {
  const rows = Object.freeze([Object.freeze(['a', '=b'])]);
  assert.equal(writeCsv(rows, Object.freeze({ guard: true })), "a,'=b\r\n");
  const bare = Object.create(null);
  bare.guard = false;
  assert.equal(writeCsv(rows, bare), 'a,=b\r\n');
});

test('the wrong kind of argument', () => {
  assert.throws(() => writeCsv('a,b'), TypeError);
  assert.throws(() => writeCsv([['a', 1]]), TypeError);
  assert.throws(() => writeCsv([[]]), RangeError);
  assert.throws(() => writeCsv([['a']], { quote: true }), TypeError);
  assert.throws(() => writeCsv([['a']], { guard: 'yes' }), TypeError);
});
