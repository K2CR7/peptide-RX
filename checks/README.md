# checks

Assertion scripts for the parts of this app where being wrong is quiet.

They are not a test framework and they are not trying to become one. There is
no runner to configure, no mocking, no coverage number. Each file is a plain
script that prints `PASS` or `FAIL` per assertion and exits non-zero if any
failed, so it can be read start to finish and understood without knowing a
library.

They exist because `npx tsc --noEmit` is the only other gate in this repo, and
a type checker cannot tell you that adherence reports 36% for someone who took
every dose.

## Running them

Two kinds.

**Pure** — `*.check.ts`, no server needed. Run through `tsx`, which is a
dependency of `server/`:

```sh
cd server
npx tsx ../checks/week.check.ts
```

**Over HTTP** — `*.mjs` and `e2e.mjs`. These sign up a throwaway account
against a running dev server on `localhost:4000` and exercise real routes:

```sh
cd server && npm run dev        # in one terminal
node checks/e2e.mjs             # from the repo root, in another
```

`inject.check.mjs` makes real model calls, so it is slow and costs tokens.

### Timezones

`dst.check.ts`, `week.check.ts` and `food.check.ts` take a `TZ`. Several bugs
these cover only appear in a week containing a clock change, and that week is
167 or 169 hours, not 168:

```sh
cd server
for z in America/New_York Europe/London Australia/Sydney Asia/Kolkata UTC Pacific/Auckland; do
  TZ=$z npx tsx ../checks/week.check.ts
done
```

## What each one covers

| File | Needs a server | What it is for |
|---|---|---|
| `week.check.ts` | no | The week starts on Monday, everywhere. Six timezones. |
| `dst.check.ts` | no | Adherence, the streak and days-since-a-dose across a clock change. |
| `sched.check.ts` | no | `describeSchedule`, including input it should not trust. |
| `dose.check.ts` | no | Dose formatting, against the ISMP error-prone designations list. |
| `food.check.ts` | no | The food log. Null is not zero. |
| `sites.check.ts` | no | Injection site rotation. |
| `figure.check.ts` | no | Body figure geometry. |
| `thread.check.ts` | no | Message grouping and day separators. |
| `guard.check.ts` | no | The assistant's output guard: a recorded dose passes, an invented one does not. |
| `e2e.mjs` | **yes** | Sign-up through to a logged dose. |
| `access.check.mjs` | **yes** | Who may read a medical record. Single-use codes, expiry, scope narrowing, strangers. |
| `fuel.check.mjs` | **yes** | Food log CRUD and its day windows. |
| `archive.check.mjs` | **yes** | Removing a stack item and putting it back. |
| `adult.check.mjs` | **yes** | The 18-or-over confirmation, and every field the API no longer accepts. |
| `inject.check.mjs` | **yes** | Whether a client can talk the assistant past its own refusal. |
| `dead-exports.cjs` | no | Exported symbols no other file in `app/src` mentions. |

## Two things to know before trusting a green run

**A check can agree with the bug.** `food.check.ts` asserted that a day window
is exactly `86,400,000` ms, written the same night as a commit arguing that a
day is not 86,400,000 ms. A correct local-day window fails that twice a year.
Nothing caught it because the code under it was unreachable, so the assertion
never ran against a real clock change.

**A check can be unable to fail.** The first version of `dead-exports.cjs`
reported all 316 exports as dead, `HomeScreen` included, because `"\\b"`
written through a shell heredoc collapses to `"\b"` — a backspace character in
JavaScript, not a word boundary. It now asserts up front that a symbol known to
be imported does not read as dead, and exits 2 if that fails.

So: when one of these covers a bug you have just fixed, **break the fix and
watch the check fail** before believing it. Several here were verified that
way, and `week.check.ts` fails eight assertions against the old Sunday-first
behaviour, including the one that prints the whole problem in a single string —
`MTWTFSS vs SMTWTFS`.

## What they do not cover

Nothing visual. Not one pixel of this has been seen. Everything is verified by
`tsc`, by these assertions, by greps against the built bundle, and over HTTP.
A green run here means the arithmetic and the API are right; it says nothing
about whether the screen looks correct or the layout holds at phone width.
