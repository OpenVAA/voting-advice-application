---
created: 2026-12-15T00:00:00.000Z
title: E2E run is void when the host's power log has a Sleep entry inside the run window
area: e2e / harness
severity: minor
source: operator ruling 1 on 2026-12-14-voter-journey-reload-operator-questions.md
files:
  - tests/scripts/e2e-run.sh
  - CLAUDE.md
  - tests/README.md
tags: [harness, void-run, host-sleep]
triage:
  date: 2026-12-15
  package: "e2e"
  app: "none"
  type: "ci-tooling"
  size: S
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Operator ruled yes on 2026-12-15"
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
---

## What

A closed lid forces a sleep transition that can leave the CPU running, so the wrapper's 3-second wall-clock
heartbeat sees no gap and the run comes back red rather than void (two of the three dated Vite socket losses
were of this kind). The operator ruled that such a run is void.

## Shape

- At the end of a run, `tests/scripts/e2e-run.sh` reads the host's power log for the run's window (on macOS
  `pmset -g log`; on a host without it, skip with a one-line note) and, when a `Sleep` entry falls inside it,
  writes its own marker (for example `VOID-host-sleep.txt`, naming the entry) and exits 8, the same status the
  heartbeat void uses.
- Mechanical only: the decision is the marker's presence, never judgement.
- Update `CLAUDE.md` § E2E Hard Rule (void runs) and `tests/README.md` to name both markers.
- Test: a unit test of the log parser over captured `pmset -g log` excerpts (a Sleep inside, outside and on the
  edge of the window; DarkWake entries are not Sleep), plus the existing heartbeat-void test pattern for the exit.
