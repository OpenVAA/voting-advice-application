---
resolves_phase: 253
tags: [contestant, tests, bug]
keywords: [reach-proof, login-url, pathname, axe, false-fail]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "e2e"
  app: "contestant"
  type: "test"
  type2: "bug"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "False-fail risk only; one-line fix"
---

# Reach proof matches the login URL against the full URL, not the pathname

**Filed:** 2026-08-27 · **Source:** Phase 147 code review, finding WR-02 (`147-REVIEW.md`)
**Severity:** warning — false-FAIL risk only, never false-pass
**Site:** `tests/tests/specs/a11y/candidate-a11y.spec.ts:170` (`CANDIDATE_LOGIN_URL`), used at `:217-222`

## What

`assertCandidateReach` proves a scan looked at an authenticated document by asserting the settled URL
is inside the candidate application and is **not** the login route. The not-login half compares
`CANDIDATE_LOGIN_URL` against the **full settled URL string, including its query string**, rather than
against the parsed pathname.

## Why it matters

A future candidate URL that carries `/candidate/login` as a **query-parameter substring** — a
`?redirect=/candidate/login` after an expired session, a `?returnTo=` on a re-auth bounce — would make
the reach proof fail on a page that was in fact correctly reached and correctly authenticated.

The failure direction is the safe one: this can only manufacture a **spurious red**, never a green on a
login page. It cannot produce the false confidence the reach proof exists to prevent. That is why it is
filed rather than fixed at phase close.

## Fix

Compare `new URL(settledUrl).pathname` against the login route instead of substring-matching the whole
URL. Re-run the two a11y projects afterwards (`candidate-a11y-scan` and `a11y-smoke`) and confirm 17/17
still holds — this touches a reach proof, so it is a behaviour change to a guard and wants its own
observation, not just a green suite.

## Related

- `[[147-NEGATIVE-CONTROL.md]]` row `REACH-14` — the 14 reach proofs this guard backs
- `.planning/phases/147-candidate-app-scan-reach-authenticated-fixture-raw-key-gate/147-REVIEW.md` — WR-01/WR-02
- WR-01 (the stale `assertNoRawI18nKeys` docblock claim) was fixed at phase close; this one was not

## Resolution (phase 253, 2026-12-14)

253-01, `a77c9cabc` (red) and `75dcea5f9` (green). The reach proof judges `new URL(settledUrl).pathname` through two pure predicates in `tests/tests/utils/contestantReachUrl.ts`, which `assertContestantReach` in `contestantAxeScan.ts` calls; the attachment and the messages keep the full URL, and both whole-URL regex constants are gone.

Red, then green: `contestantReachUrl.test.ts` (8 cases) gave 3 failed against a full-string stub (`/contestant/profile?redirect=/contestant/login` counted as login, `/results?from=/contestant` and `/results#/contestant/login` counted as inside the app), then 8 passed. Observed after the change: `253-01-contestant-identity-provider-matrix` and `253-01-perm-closed-project-2` green, contestant-a11y-scan 46 and contestant-entry-scan 45, both equal to 252-final-2.
