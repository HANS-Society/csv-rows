# CSV rows

Payout lists and leaderboards leave HANS as CSV files, and people open them in spreadsheets. A quote in the wrong
place moves every cell after it into the wrong column, and a cell that starts with `=` can run as a formula when the
file is opened. This competition builds the two functions on either side of a CSV file. One reads CSV text into rows.
One writes rows as CSV text, and can guard the cells a spreadsheet would run.

Two pure functions, no packages. A row is an array of fields; a field is a string. In this spec a text is written as
a JavaScript string: `'a\r\n'` is the letter a, then CR, then LF.

## 1. Both functions

B1. When more than one rule is broken, the rule that comes first in that function's list decides what is thrown. A
rule about the entries of a list is checked for every entry before the next rule is checked for any.

B2. Pure. The same arguments give the same answer on any machine: nothing depends on the locale, the time zone or the
clock, nothing global is read or changed, and the arguments are left as they were. The legacy `RegExp`
statics (`RegExp.$1`, `RegExp.lastMatch` and the like) do not count as global state here: a regular expression may be
used, and changing them is not a finding.

B3. Four characters have a meaning in CSV: the comma `,`, the double quote `"`, CR (U+000D, `'\r'`) and LF (U+000A,
`'\n'`). Every other character is text and is kept as it is, spaces and tabs included: nothing is trimmed.

## 2. `parseCsv(text)` in `src/parse.js`

Returns a new array of rows, each a new array of strings.

C1. A `text` that is not a string throws a `TypeError`.

C2. A `text` longer than 1,000,000 characters (its `length`, a byte order mark included) throws a `RangeError`.

C3. A byte order mark (U+FEFF, `'\uFEFF'`) as the first character of `text` is dropped before anything else is read.
Only one, and only there: anywhere else it is text.

C4. Lines. The text is cut into lines at every line end that is not inside a quoted field (C6). A line end is CR
followed by LF, or LF alone. When the text ends with a line end, nothing after it counts as a line. The empty text has
no lines. Each line is one row, an empty line too.

C5. Fields. A line is cut into fields at every comma that is not inside a quoted field: n such commas make n + 1
fields. So an empty line is one empty field, `['']`, and `','` is two, `['', '']`. Rows may have different numbers of
fields; that is not checked.

C6. A field is one of two kinds.

- Plain: it does not start with `"`, and it holds no `"`, no CR and no LF. It is read as it is.
- Quoted: it starts with `"` and ends at the next `"` that is not doubled. Between the two quotes any character may
  stand, commas, CR and LF too, and two quotes in a row (`""`) stand for one `"`. It is read as what stands between
  the two quotes, with each `""` made one `"`. Right after its closing quote comes a comma, a line end, or the end of
  the text.

C7. Malformed text throws a `SyntaxError`. There are exactly four ways to be malformed:

- a `"` inside a plain field: `'a"b'`, `'a"'`, and `' "a"'` (a space before the quote makes the field plain);
- after the closing quote of a quoted field, anything but a comma, a line end or the end of the text: `'"a"b'`,
  `'"a" '`;
- a quoted field that is never closed: `'"abc'`, `'a,"b\n'`, `'"a""'`;
- a CR outside a quoted field that is not followed by LF: `'a\rb'`, `'a\r'`, `'"a"\r'`.

The message of the error is not part of this spec.

| `text` | answer |
|---|---|
| `''` | `[]` |
| `'a'` | `[['a']]` |
| `'a\n'` | `[['a']]` |
| `'a\r\n'` | `[['a']]` |
| `'a\n\n'` | `[['a'], ['']]` |
| `'\n'` | `[['']]` |
| `'a,b\nc'` | `[['a', 'b'], ['c']]` |
| `','` | `[['', '']]` |
| `' a ,b'` | `[[' a ', 'b']]` |
| `'"a,b",c'` | `[['a,b', 'c']]` |
| `'"say ""hi"""'` | `[['say "hi"']]` |
| `'"two\nlines"'` | `[['two\nlines']]` |
| `'""'` | `[['']]` |
| `'\uFEFFa'` | `[['a']]` |

## 3. `writeCsv(rows, options)` in `src/write.js`

Returns the text.

W1. A `rows` that is not an array (`Array.isArray(rows)` is false) throws a `TypeError`.

W2. A row that is not an array, or a field that is not a string, throws a `TypeError`.

W3. A row with no fields (`[]`) throws a `RangeError`: CSV cannot hold it, since an empty line is read as one empty
field.

W4. `options` is optional: not given, or `undefined`, means every default. Anything else must be an object whose
prototype is `Object.prototype` or `null`, or a `TypeError` is thrown (so `null`, an array, a function, a `Map`, a
`Date` and a class instance are refused). Only its own enumerable string keys count (what `Object.keys` lists). The
one key allowed is `guard`; any other key throws a `TypeError`, whatever its value. A `guard` whose value is
`undefined` counts as not given.

W5. `guard` is `true` or `false` (the default). Anything else: `TypeError`.

W6. The text. Each row is one record: its fields, each written by W7, joined with commas, then CR LF (`'\r\n'`).
The records follow one another, and every record ends with CR LF, the last one too. No rows give the empty string.

So a row that is one empty field is written as an empty line: `writeCsv([['']])` is `'\r\n'`, which `parseCsv` reads
back as `[['']]`.

W7. A field is written as it is, unless it holds a comma, a `"`, a CR or an LF, or starts with a byte order mark
(U+FEFF, which C3 would drop at the start of a text). Such a field is written between two `"`, with each `"` in it
written twice. Nothing else is quoted: not a space, not a tab, not an empty field.

W8. Guard. When `guard` is `true`, a field whose first character is `=`, `+`, `-`, `@`, a tab (U+0009) or a CR
(U+000D) gets a single quote `'` put in front of it, and is then written by W7. A spreadsheet shows such a field as
text instead of running it. Only the first character counts, and an empty field gets nothing. The price is honest:
a negative number such as `-5` is written `'-5` too.

| `rows` | `options` | text |
|---|---|---|
| `[]` | | `''` |
| `[['a', 'b'], ['c']]` | | `'a,b\r\nc\r\n'` |
| `[['']]` | | `'\r\n'` |
| `[['', '']]` | | `',\r\n'` |
| `[[' x ', '\t']]` | | `' x ,\t\r\n'` |
| `[['a,b', 'say "hi"']]` | | `'"a,b","say ""hi"""\r\n'` |
| `[['two\nlines']]` | | `'"two\nlines"\r\n'` |
| `[['\uFEFFa']]` | | `'"\uFEFFa"\r\n'` |
| `[['=1+2', '-5', '@a', 'a=b', '']]` | `{ guard: true }` | `"'=1+2,'-5,'@a,a=b,\r\n"` |
| `[['=A1,B1']]` | `{ guard: true }` | `"\"'=A1,B1\"\r\n"` |

## 4. Together

T1. What is written is read back. For every `rows` that `writeCsv` accepts, written without the guard (`options` not
given, `undefined`, `{}` or `{ guard: false }`), whose text is at most 1,000,000 characters:
`parseCsv(writeCsv(rows))` is equal to `rows`.

T2. With the guard, the same holds for the rows as W8 changes them: `parseCsv(writeCsv(rows, { guard: true }))` is
`rows` with a `'` in front of exactly the fields W8 names.
