# 246-18 — Phase full run

## Expectation (committed before the run)

Baseline: 245-full — `tests/e2e-runs/245-full` (copied by 246-01; HEAD `fc16f81ce`, wrapper exit 0, not void), total 1088 (1088 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run), 140 projects.

`246-18-expected.json` was generated with `node -e` from the baseline's `summary.json` `byProject` (one key per project, baseline `total` plus the recorded deltas below), never by hand; `total` is their sum. It was generated after the phase's last code commit (`06ed76e2d`, 246-17).

| Plan | Project | Delta | Evidence |
|------|---------|-------|----------|
| 246-02 | voter-journey, contestant-journey, cold-entry-dataroot, cold-entry-dataroot-contestant, voter-journey-mobile, voter-results-redraw | 0 each | `246-02-e2e.md` |
| 246-03 | admin-questions | 0 | `246-03-e2e.md` |
| 246-04 | admin-questions, voter-journey, contestant-journey, cold-entry-dataroot, cold-entry-dataroot-contestant, voter-journey-mobile, voter-results-redraw | 0 each | `246-04-e2e.md` |
| 246-05 | admin-questions | 0 | `246-05-e2e.md` |
| 246-07 | admin-questions | 0 | `246-07-e2e.md` |
| 246-11 | admin-questions | +12 (42 → 54) | `246-11-e2e.md` |
| 246-12 | admin-questions | +7 (→ 61) | `246-12-e2e.md` |
| 246-13 | admin-questions | +4 (→ 65) | `246-13-e2e.md` |
| 246-14 | admin-questions | +1 (→ 66) | `246-14-e2e.md` |
| 246-14 | admin-a11y-scan | +2 (16 → 18) | `246-14-e2e.md` |
| 246-16 | admin-questions, admin-a11y-scan | 0 each (recorded: 66 and 18) | `246-16-e2e.md` |
| 246-17 | the six 246-02 projects, admin-questions, client-error-reporting, admin-a11y-scan, voter-locale-prefix | 0 each (recorded) | `246-17-e2e.md` |

Per project: `admin-questions` 42 + 24 = 66, `admin-a11y-scan` 16 + 2 = 18, every other of the 140 projects its baseline. Total 1088 + 26 = 1114, as planned; 246-16 and 246-17 recorded 0, so no difference from the plan's figure. `246-18-expected.json` equals `246-15-expected.json` key for key (no differing key).

Expected: 1114
