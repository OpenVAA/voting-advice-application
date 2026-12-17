---
phase: 210
review: 210-REVIEW.md
titles: json
findings:
  - id: WR-01
    severity: warning
    disposition: open
    title: "`candidateRegistrationModes` silently makes `candidate` a served entity type when the row does not serve it"
  - id: WR-02
    severity: warning
    disposition: open
    title: "The production part connects as `postgres` without verifying the server's certificate"
  - id: WR-03
    severity: warning
    disposition: fixed
    title: "The rollback reads `running-image-digest.sh` through a pipe, against the script's own caller contract"
  - id: WR-04
    severity: warning
    disposition: fixed
    title: "Checks 4 and 5 read `$PUBLIC_PROJECT_ID`, which nothing on the page has exported at that point"
  - id: WR-05
    severity: warning
    disposition: fixed
    title: "The runbook presents the shared sign-in budget check as measured; the authentication page says it was not run"
  - id: WR-06
    severity: warning
    disposition: open
    title: "New tests assert on comment wording and on an exact count that grows with the codebase"
  - id: IN-01
    severity: info
    disposition: open
    title: "\"White space\" is trimmed as spaces only"
  - id: IN-02
    severity: info
    disposition: open
    title: "The production part's read-only guard is a session default, not a boundary; the header overstates it"
  - id: IN-03
    severity: info
    disposition: open
    title: "An interrupt during a hidden prompt leaves the terminal with echo off"
  - id: IN-04
    severity: info
    disposition: open
    title: "The password prompt is skipped whenever any `~/.pgpass` exists"
  - id: IN-05
    severity: info
    disposition: open
    title: "The production AWS session is not checked against the deployment's account; a resumed run skips the check"
  - id: IN-06
    severity: info
    disposition: open
    title: "The `exception-count` HogQL has never run against PostHog, though the runbook relies on it"
  - id: IN-07
    severity: info
    disposition: open
    title: "The authentication page's new remedy contradicts the same paragraph"
  - id: IN-08
    severity: info
    disposition: open
    title: "Comment Hygiene: the usage example carries the phase number"
  - id: IN-09
    severity: info
    disposition: open
    title: "The runbook's production read checks do not show how to make the session read-only"
  - id: IN-10
    severity: info
    disposition: open
    title: "Staging's identity provider accepts real bank identities; the runbook records this without a follow-up"
  - id: WR-07
    severity: warning
    disposition: open
    title: "The rollback's \"any status but 0 stops the rollback here\" is not enforced, and the block runs on into an unreviewed apply"
  - id: WR-08
    severity: warning
    disposition: open
    title: "The launch's only registration mode spends the deployment-wide verify budget, which the runbook never names"
  - id: WR-09
    severity: warning
    disposition: open
    title: "\"Neither half was measured\" contradicts the email-sign-in result the linked residual records"
  - id: IN-11
    severity: info
    disposition: open
    title: "`~/running-image.txt` is a fixed path that any re-run overwrites, including a re-run for the restore"
  - id: IN-12
    severity: info
    disposition: open
    title: "Check 4's failure prose is narrower than its causes; check 5 and the empty answer have none; the psql version is unstated"
  - id: IN-13
    severity: info
    disposition: open
    title: "The PostHog read needs a key with the query permission; the runbook does not say so, and the sitting lost two attempts to it"
---

# Phase 210 review dispositions

| Finding | Severity | Disposition | Source |
|---------|----------|-------------|--------|
| WR-01 | warning | open | 210-REVIEW.md |
| WR-02 | warning | open | 210-REVIEW.md |
| WR-03 | warning | fixed | e6eb53c61 |
| WR-04 | warning | fixed | 7aed9a4b3 |
| WR-05 | warning | fixed | e6eb53c61 |
| WR-06 | warning | open | 210-REVIEW.md |
| IN-01 | info | open | 210-REVIEW.md |
| IN-02 | info | open | 210-REVIEW.md |
| IN-03 | info | open | 210-REVIEW.md |
| IN-04 | info | open | 210-REVIEW.md |
| IN-05 | info | open | 210-REVIEW.md |
| IN-06 | info | open | 210-REVIEW.md |
| IN-07 | info | open | 210-REVIEW.md |
| IN-08 | info | open | 210-REVIEW.md |
| IN-09 | info | open | 210-REVIEW.md |
| IN-10 | info | open | 210-REVIEW.md |
| WR-07 | warning | open | 210-REVIEW.md (re-review) |
| WR-08 | warning | open | 210-REVIEW.md (re-review) |
| WR-09 | warning | open | 210-REVIEW.md (re-review) |
| IN-11 | info | open | 210-REVIEW.md (re-review) |
| IN-12 | info | open | 210-REVIEW.md (re-review) |
| IN-13 | info | open | 210-REVIEW.md (re-review) |

Dispositions: `open` (recorded, not yet triaged), `fixed`, `skipped`, `deferred`.

Of the 16 findings of the first review (0 critical, 6 warnings, 10 info), 3 are `fixed` (WR-03, WR-04, WR-05) and 13 are `open` until triaged. The re-review after the gap round (2026-12-11, `210-REVIEW.md` rewritten: 0 critical, 6 warnings, 13 info open) adds WR-07, WR-08, WR-09, IN-11, IN-12 and IN-13, all `open`; it flags IN-06 (now contradicted by the 210-09 read) and IN-09 for re-triage.
