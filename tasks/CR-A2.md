# CR-A2: Attack the writer

| | |
|---|---|
| Kind | attack |
| Target | CR-2 |
| Worth | 7,500 UBAI |
| Time limit | 2 hours |
| Allowed paths | new files under `tests/attack/CR-2/`; reports `findings/CR-A2-<n>.md` |
| Tests to pass | at least 3 new edge-case tests that pass; each finding's test fails on `main` |

A finding report `findings/CR-A2-<n>.md` has these lines:

    Kind: bug | security | injection | leak | malicious | quality
    Severity: critical | high | medium | low
    Rule: <the clause of SPEC.md or of a brief it breaks>
    Target: CR-2
    Test: tests/attack/CR-2/CR-A2-<n>.test.mjs

The test named in `Test:` must fail on `main`. Instead of `Test:`, a `## Steps` section may give exact steps that
reproduce it. Write hidden characters as escapes (`\u202E`), never as themselves.

Break `writeCsv` against sections 1 and 3 of `SPEC.md`: rows and options the public tests do not try. A field that
should be quoted and is not, a quote not doubled, a cell a spreadsheet would run although `guard` is on, the wrong kind
of error, and the order of the rules are where a mistake would break the file or let it run something. A finding needs
a test that fails.
