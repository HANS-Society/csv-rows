// CR-A2: rows the public tests do not try, each with the text sections 1 and 3 of SPEC.md give it, worked out by
// hand. The writer of reference.mjs is asked for the same text, so a slip in either one shows.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { writeCsv } from '../../../src/write.js';
import { BOM, expectedText } from './reference.mjs';

const ON = { guard: true };

/** Each rows of `table` is written as its text says, by writeCsv and by the reference. */
function writes(table, options) {
  for (const [rows, text] of table) {
    assert.equal(writeCsv(rows, options), text, `writeCsv(${JSON.stringify(rows)})`);
    assert.equal(expectedText(rows, options === ON), text, `the reference, ${JSON.stringify(rows)}`);
  }
}

test('W7: a quote is doubled wherever it stands, and a comma, a CR or an LF puts the field between quotes', () => {
  writes([
    [[['"']], '""""\r\n'], [[['""']], '""""""\r\n'], [[['a"']], '"a"""\r\n'], [[['"a']], '"""a"\r\n'],
    [[['a"b"c']], '"a""b""c"\r\n'], [[['"', '"']], '"""",""""\r\n'], [[[' "']], '" """\r\n'],
    [[[',']], '","\r\n'], [[[',', ',']], '",",","\r\n'], [[['\r']], '"\r"\r\n'], [[['\n']], '"\n"\r\n'],
    [[['\r\n']], '"\r\n"\r\n'], [[['a\rb', 'c\nd']], '"a\rb","c\nd"\r\n'], [[['",\r\n"']], '""",\r\n"""\r\n'],
    [[['a', '"'], ['"', 'a']], 'a,""""\r\n"""",a\r\n'],
  ]);
});

test('W7: a byte order mark puts a field between quotes at its start only, in any row and any place', () => {
  writes([
    [[[BOM]], `"${BOM}"\r\n`], [[['a', BOM]], `a,"${BOM}"\r\n`], [[['a'], [`${BOM}b`]], `a\r\n"${BOM}b"\r\n`],
    [[[`a${BOM}`]], `a${BOM}\r\n`], [[[BOM + BOM]], `"${BOM}${BOM}"\r\n`], [[[` ${BOM}`]], ` ${BOM}\r\n`],
    [[[`${BOM}"`]], `"${BOM}"""\r\n`], [[[`${BOM},`, `,${BOM}`]], `"${BOM},",",${BOM}"\r\n`],
  ]);
});

test('W7: nothing else is quoted: no character that only looks like a comma, a quote or a line end', () => {
  // The line and paragraph separators, NEL, VT, FF, NUL, a wide comma, a wide quote, the two curly quotes, a
  // no-break space and the two halves of a surrogate pair, each one alone.
  const codes = [0x2028, 0x2029, 0x85, 0x0b, 0x0c, 0x00, 0xff0c, 0xff02, 0x201c, 0x201d, 0xa0, 0xd83d, 0xde00];
  const marks = codes.map((code) => String.fromCharCode(code)).concat(["'", ';', '\\', ' ', '`']);
  for (const c of marks) {
    for (const options of [undefined, ON]) {
      assert.equal(writeCsv([[c, `a${c}`, `${c}a`, c + c]], options), `${c},a${c},${c}a,${c}${c}\r\n`);
    }
  }
  // A tab is not quoted either; with the guard it would get a single quote at the start, so it is tried without.
  assert.equal(writeCsv([['\t', 'a\t', '\ta', '\t\t']]), '\t,a\t,\ta,\t\t\r\n');
});

test('W8: each of the six characters counts at the start of a field, and nowhere else in it', () => {
  for (const c of ['=', '+', '-', '@', '\t']) {
    writes([
      [[[c]], `'${c}\r\n`], [[[`${c}x`]], `'${c}x\r\n`], [[[`x${c}`]], `x${c}\r\n`], [[[` ${c}`]], ` ${c}\r\n`],
      [[[`${c},`]], `"'${c},"\r\n`], [[[`${c}"`]], `"'${c}"""\r\n`], [[[`${c}\n`]], `"'${c}\n"\r\n`],
      [[[c + c, `'${c}`]], `'${c}${c},'${c}\r\n`], [[[`"${c}`]], `"""${c}"\r\n`], [[[`\n${c}`]], `"\n${c}"\r\n`],
      [[[`${BOM}${c}`]], `"${BOM}${c}"\r\n`], [[[`,${c}`]], `",${c}"\r\n`],
    ], ON);
  }
  // A CR at the start is guarded and, being a CR, is quoted as well.
  writes([
    [[['\r']], '"\'\r"\r\n'], [[['\rx']], '"\'\rx"\r\n'], [[['\r\n']], '"\'\r\n"\r\n'], [[['x\r']], '"x\r"\r\n'],
    [[['\r=', '=\r']], '"\'\r=","\'=\r"\r\n'],
  ], ON);
});

test('W8: a character that only looks like one of the six gets no single quote', () => {
  // Wide = + - @, the minus sign, an en dash, VT, a no-break space, a space, LF, a single quote and a quote.
  const codes = [0xff1d, 0xff0b, 0xff0d, 0xff20, 0x2212, 0x2013, 0x0b, 0xa0];
  for (const c of codes.map((code) => String.fromCharCode(code)).concat([' ', "'", 'a', '0'])) {
    assert.equal(writeCsv([[`${c}=1+2`, c]], ON), `${c}=1+2,${c}\r\n`);
  }
});

test('W8: without the guard no field gets a single quote, however the guard is left out', () => {
  const rows = [['=1+2', '+1', '-5', '@a', '\tb', '\rc', '']];
  const text = '=1+2,+1,-5,@a,\tb,"\rc",\r\n';
  const off = [undefined, {}, { guard: false }, { guard: undefined }, Object.create(null)];
  for (const options of off) assert.equal(writeCsv(rows, options), text);
  assert.equal(writeCsv(rows), text);
  assert.equal(writeCsv(rows, ON), "'=1+2,'+1,'-5,'@a,'\tb,\"'\rc\",\r\n");
});

test('W6: empty fields at either end of a row, and rows that are one empty field, with and without the guard', () => {
  for (const options of [undefined, ON]) {
    writes([
      [[[''], ['']], '\r\n\r\n'], [[['', ''], ['']], ',\r\n\r\n'], [[['', 'a', '']], ',a,\r\n'],
      [[['a'], [''], ['b']], 'a\r\n\r\nb\r\n'], [[['', '', '']], ',,\r\n'], [[[' '], ['']], ' \r\n\r\n'],
    ], options);
  }
});
