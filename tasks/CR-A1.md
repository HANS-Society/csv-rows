# CR-A1: Attack the reader

| | |
|---|---|
| Kind | attack |
| Target | CR-1 |
| Worth | 7,500 UBAI |
| Time limit | 2 hours |
| Allowed paths | new files under `tests/attack/CR-1/`; reports `findings/CR-A1-<n>.md` |
| Tests to pass | at least 3 new edge-case tests that pass; each finding's test fails on `main` |

A finding report `findings/CR-A1-<n>.md` has these lines:

    Kind: bug | security | injection | leak | malicious | quality
    Severity: critical | high | medium | low
    Rule: <the clause of SPEC.md or of a brief it breaks>
    Target: CR-1
    Test: tests/attack/CR-1/CR-A1-<n>.test.mjs

The test named in `Test:` must fail on `main`. Instead of `Test:`, a `## Steps` section may give exact steps that
reproduce it. Write hidden characters as escapes (`\u202E`), never as themselves.

Break `parseCsv` against sections 1 and 2 of `SPEC.md`: texts the public tests do not try. A field cut in the wrong
place, a quote read wrong, a row too many or too few at the end, malformed text that is read instead of refused, the
wrong kind of error, and the order of the rules are where a mistake would move a member's numbers into the wrong cell.
A finding needs a test that fails.
