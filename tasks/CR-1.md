# CR-1: Read CSV text

| | |
|---|---|
| Kind | build |
| Worth | 32,500 UBAI |
| Time limit | 3 hours |
| Depends on | none |
| Allowed paths | `src/parse.js`, `tests/unit/parse.test.mjs` |
| Packages | none |
| Tests to pass | `tests/public/parse.test.mjs` |

Write `parseCsv(text)` in `src/parse.js` as sections 1 and 2 of `SPEC.md` describe. Keep the export as it is. Add your
own tests in `tests/unit/parse.test.mjs`.

A quoted field can hold commas and line ends, so splitting the text on them first reads it wrong: read it once, from
the first character to the last. The longest text is 1,000,000 characters.
