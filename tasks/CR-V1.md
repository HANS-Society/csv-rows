# CR-V1: Verify both, and that they agree

| | |
|---|---|
| Kind | verify |
| Worth | 10,000 UBAI |
| Time limit | 4 hours |
| Allowed paths | new files under `tests/attack/CR-V1/`; reports `findings/CR-V1-<n>.md` |
| Tests to pass | at least 3 new edge-case tests that pass; each finding's test fails on `main` |

A finding report `findings/CR-V1-<n>.md` has these lines:

    Kind: bug | security | injection | leak | malicious | quality
    Severity: critical | high | medium | low
    Rule: <the clause of SPEC.md or of a brief it breaks>
    Target: <the key of the merged task whose work it breaks>
    Test: tests/attack/CR-V1/CR-V1-<n>.test.mjs

The test named in `Test:` must fail on `main`. Instead of `Test:`, a `## Steps` section may give exact steps that
reproduce it. Write hidden characters as escapes (`\u202E`), never as themselves.

Check both functions against every clause of `SPEC.md`, together and after the fixes of the attack round: section 4
holds for every field the writer accepts, with and without the guard, and no fix broke a clause that held before.
