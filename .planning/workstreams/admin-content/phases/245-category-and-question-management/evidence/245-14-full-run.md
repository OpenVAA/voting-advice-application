# 245-14 — The phase's full run `245-full`

## Expectation (committed before the run)

### Baseline

Baseline: restack-full

- Run directory: `/home/user/wt-245/tests/e2e-runs/restack-full` (its summary also committed as `.planning/workstreams/admin-content/restack/restack-full.summary.json`).
- Total 1044 (`counts.passed` 1044; the sum of `byProject[*].total` is 1044, setup and teardown projects included). 0 failed, 0 flaky, 0 skipped, 0 did not run.

### Review-session deltas (from `245-baseline.md` § Review-session deltas)

| Project | Delta |
|---------|-------|
| admin-access | 0 |
| admin-contestants | 0 |
| a11y-smoke | 0 |
| admin-a11y-scan | 0 |

### Plan deltas, 245-01 … 245-14

| Plan | admin-questions | admin-a11y-scan | Other projects | Source |
|------|-----------------|-----------------|----------------|--------|
| 245-01 | 0 | 0 | 0 | `245-baseline.md` § 245-01 gates (no route, spec or fixture) |
| 245-02 | 0 | 0 | 0 | `245-02-SUMMARY.md` (no E2E run; no spec or fixture) |
| 245-03 | 0 | 0 | 0 (admin-contestants 47 → 47) | `evidence/245-03-e2e.md` |
| 245-04 | (planned +2, made actual in 245-07) | 0 | 0 | `evidence/245-04-e2e.md` |
| 245-05 | 0 | 0 | 0 | `245-05-SUMMARY.md` (no E2E run) |
| 245-06 | (planned +2 and a11y +2, made actual in 245-07) | (planned) | 0 | `evidence/245-06-e2e.md` |
| 245-07 | +4 | +2 | 0 (voter-journey 3 → 3) | `evidence/245-07-e2e.md` § Deltas |
| 245-08 | +9 | 0 | 0 (voter-journey 0) | `evidence/245-08-e2e.md` § Deltas |
| 245-09 | +11 | 0 | 0 | `evidence/245-09-e2e.md` § Deltas |
| 245-10 | 0 | 0 | 0 | `evidence/245-10-e2e.md` § Deltas |
| 245-11 | +7 | 0 | 0 | `evidence/245-11-e2e.md` § Deltas |
| 245-12 | 0 | 0 | 0 | `245-12-SUMMARY.md` (no E2E run; no spec or fixture) |
| 245-13 | +9 | 0 | 0 (admin-contestants 0, voter-journey 0) | `evidence/245-13-e2e.md` § Deltas |
| 245-14 | +2 (`menu:`, `home:`) | 0 | 0 | this plan, Task 1 |
| **Sum** | **+42** | **+2** | **0** | |

`admin-questions` is a new project (absent from restack-full, 0 there): 4 + 9 + 11 + 7 + 9 + 2 = 42. `admin-a11y-scan`: 14 + 0 + 2 = 16.

### Expected

Every other project keeps its restack-full `byProject` total. `245-14-expected.json` holds one key per restack-full project plus `admin-questions` (140 keys) and `total`, the sum of the 140 values.

Expected: 1088

1088 = 1044 + 0 (review-session deltas) + 42 + 2, the number the plans projected. The recorded per-plan deltas match the plans' projection exactly (245-10 and 245-12 added no test, as planned), so there is no difference to explain.
