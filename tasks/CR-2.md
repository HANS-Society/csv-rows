# CR-2: Write CSV text

| | |
|---|---|
| Kind | build |
| Worth | 32,500 UBAI |
| Time limit | 3 hours |
| Depends on | none |
| Allowed paths | `src/write.js`, `tests/unit/write.test.mjs` |
| Packages | none |
| Tests to pass | `tests/public/write.test.mjs` |

Write `writeCsv(rows, options)` in `src/write.js` as sections 1 and 3 of `SPEC.md` describe. Keep the export as it
is. Add your own tests in `tests/unit/write.test.mjs`.

Quote a field only when section 3 says so, and end every record with CR LF, the last one too. What `writeCsv` writes,
`parseCsv` reads back as the same rows.
