---
phase: 274-multi-tenant-sign-off-upgrade-proof-and-docs
plan: 05
subsystem: close
tags: [upgrade, single-mode, multi-tenant]
requires: [274-04]
provides:
  - CLOSE-03 proven on a local scratch deployment upgraded in place from v2.21
  - the upgraded database for 274-06's full run
affects: [274-06, 274-07]
requirements: [CLOSE-03]
metrics:
  started: 2026-12-21
  completed: 2026-12-22
  tasks: 3
---

# Phase 274 Plan 05: the local upgrade proof Summary

A v2.21 single-project deployment (project `92c0f83b-03a3-461d-8476-ac2d56bc39ab`) was observed, upgraded in place to the tip (`00038`-`00046`, the tip's functions and production frontend) with byte-equal env files, and observed again. Every difference is on the allowlist fixed beforehand, except one that the operator accepted afterwards.

## Commits

| Task | Commit | Message |
|---|---|---|
| 1 | `5f323e1f3` | docs(274-05): upgrade allowlist and snapshot scripts, fixed before the observation |
| 2 | `b3dc78fba` | docs(274-05): a v2.21 single-project deployment observed before the upgrade |
| 3 | `20236a8ee` | docs(274-05): the upgraded deployment observed; one unlisted difference handed back |
| 3 (close) | (this commit) | docs(274-05): the operator's two answers recorded; upgrade proof closed |

## Operator answers (2026-12-21)

1. The root-relative `Location` of `buildRoute` redirects: **accepted as intended** (amendment A2a).
2. `/da`, `/fr`, `/et`, `/lb` redirecting at the tip: **covered by A2**, whose observability note was wrong.

Both are in `274-UPGRADE-PROOF.md` § Amendments. `ALLOWLIST.md` is unedited; `compare.sh` gained the A2a rule after the observation and exits 0 on the existing snapshots (exit 1 on a negative control).

## Deviations

- `snapshot.sh` was fixed twice before any stack step (psql variable interpolation, a `pipefail` exit).
- `compare.sh` was changed after the observation, for A2a only.

- The plan's automated check greps `'"project"'` in `after/edge-log.txt`, but `snapshot.sh` writes `project=<id>`, so that clause exits 1 as written. What it stands for holds: the `call` line carries the fresh project id. Every other clause passes.

## State left for 274-06

- No reset since the upgrade. The container restarted on 2026-12-22; `openvaa-stack-up` started the stack again on the same volume (checks in 274-06-SUMMARY).
- **Gates head unchanged: `bccd5690b`.** No code commit was made.
- `functions/.env` restored; worktree and `tmp/274-upgrade/` removed.

## For 274-07

Amend the deployment guide's § Upgrading a single-project deployment: the compiled but unoffered locales' prefixes redirect too, and server redirects carry a root-relative `Location`.
