// CR-2: writeCsv against sections 1, 3 and 4 of SPEC.md. Characters outside ASCII are built from their code, so
// this file holds none of them.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv } from '../../src/parse.js';
import { writeCsv } from '../../src/write.js';

const MARK = String.fromCharCode(0xfeff);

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
