---
tags: [ci, tooling, improvement]
keywords: [comment-hygiene, planning-references, lint-check, guard]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "ci"
  app: "none"
  type: "ci-tooling"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Re-measured 2026-12-13: assert:comment-hygiene still has only two formatting rules; the reference gate fails by 780 occurrences in 170 files, so chaining waits for a sweep phase"
---

# Chain D-N1's planning-reference scan into `lint:check`

**Filed:** 2026-09-02, from Phase 158's gate (158-09)
**Severity:** medium — a convention with no standing enforcement decays silently

## The measurement

Phase 158 required D-N1 of every comment its plans wrote or rewrote: **no planning-artifact
path, no phase or plan number, no decision id** in source comments. The gate re-measured how
that convention is actually enforced and found it is not.

`yarn assert:comment-hygiene`, re-run at 2026-09-02:

```
Comment hygiene guard (phase 152: REVIEW-HYG-01) — files scanned: 1628;
vendored files excluded by name: 2; rules live: 2 of 2
(unicode-escape-in-comment; forced-line-break). 0 violation(s).
```

Both live rules are about comment *formatting*. **Neither enforces D-N1.** The script also
carries a standing prohibition on dash rules, so D-N1 cannot simply be added as a third rule
without revisiting that.

D-N1's only enforcement during Phase 158 was a **per-plan diff scan** — each executor checking
its own changed lines. That scan is chained into nothing, so it stops existing the moment the
phase ends.

Chain membership at time of filing is **eleven** assertion scripts (Phase 158 added two,
`assert:cookie-names` and `assert:no-session-in-loads`):

```
assert:i18n-catalog-namespaces  assert:a11y-scan-wiring   assert:comment-hygiene
assert:edge-env-defaults        assert:declared-binaries  assert:node-engine
assert:env-pair-registry        assert:schema-migration-parity
assert:adapter-casts            assert:cookie-names       assert:no-session-in-loads
```

Note the plan text that described this chain said "nine" and said no comment scan was chained;
both are wrong at HEAD. Measure before relying on either figure.

## Why it was not done inside Phase 158

Deliberate operator decision at the phase gate. Chaining a new repo-wide guard is real work
with its own false-positive risk, and bolting it on *after* the E2E suite had already been
certified cardinal-clean at that HEAD would have invalidated the certification it was added
under. Recorded rather than rushed.

## What closing this looks like

1. Decide where D-N1 lives — a third rule inside `assert-comment-hygiene.mjs` (requires
   revisiting its dash-rule prohibition) or its own `assert-no-planning-refs-in-source.mjs`
   alongside `assert-cookie-names.mjs`, whose fixture-driven shape is the closest analog.
2. Expect it to red on **pre-existing** code outside Phase 158's touched files. Budget for a
   census and a decision — fix, or an explicit grandfather list annotated the way
   `eslint.config.mjs`'s allowlist is.
3. Prove it fires with a planted violation, observed red then restored, before recording it as
   working. A guard that matches nothing passes silently.
4. Chain it into `lint:check` and record the new membership count.

## Cross-references

- Phase 158 gate: `.planning/phases/158-routing-auth-surface-harmonisation/158-09-SUMMARY.md`
- Closest analog for a fixture-driven chained guard: `scripts/assert-cookie-names.mjs`
  (Phase 158 plan 03), `scripts/assert-no-session-in-loads.mjs` (plan 13)
- Related standing lesson from the same phase: a guard each plan may opt out of is not a
  standing guard — `yarn format:check` was red at the gate for exactly that reason.

## Re-measured (phase 251, 2026-12-13)

Not stale. `yarn assert:comment-hygiene` is in `lint:check`, but it still runs only its two formatting rules (`unicode-escape-in-comment`, `forced-line-break`). It does not check references. The reference-form gate is still only `.claude/skills/ship-review-stack/sources/hygiene-grep-report.sh --assert-clean`, which CLAUDE.md names as a ship-time gate. Run over the tree at 2026-12-13, it exits 1:

| Row | Occurrences | Files | Bare | Verdict |
| --- | ----------- | ----- | ---- | ------- |
| phase-ref | 51 | 31 | 27 | FAIL |
| spike-ref | 27 | 19 | 10 | FAIL |
| decision-id-long | 0 | 0 | - | OK |
| decision-id-bare | 106 | 23 | - | FAIL |
| section-anchor | 193 | 33 | - | FAIL |
| planning-path | 19 | 13 | - | FAIL |
| plan-number | 1 | 1 | - | FAIL |
| milestone-ver | 19 | 14 | - | REPORT |
| task-id | 211 | 71 | - | FAIL |
| decision-id-alpha | 8 | 6 | - | FAIL |
| phase-plan-id | 145 | 31 | - | FAIL |

The totals are 416 planning references plus 364 supplementary ids, 780 in all, across 170 files. 9 gate rows fail.

**Verdict:** chaining the gate into `lint:check` is deferred. Chaining it now would turn `lint:check` red. The sweep that would turn it green crosses files the parallel branches are editing (voter-production-readiness, admin-content-editing, v2.18 contestant production), so the sweep is its own phase, and the gate is chained in that phase's last plan.
