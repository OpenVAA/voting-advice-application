---
resolves_phase: 255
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

## Resolution (phase 255, 2026-12-15)

**The sweep.** Phase 255 (workstream `test-speed-debt`) swept every comment occurrence of the canonical rows (255-CONTEXT D-23: the ten gate rows plus the escape rows) under `apps/`, `packages/`, `tests/` and `infra/`. The census measured **361 genuine gate-row comment occurrences in 87 files** at the base `04b6fd763` (plus 2 allowlisted `UTF-16`, and 251 genuine escape-row hits), and measures **0** after plans 03-08 (`census.mjs --assert-zero` exit 0 at `b8a853a62`). Sweep commits: `634b0053d`, `3558d4b4b` (03), `e238ee482` (04), `77e4280a4` (05), `9d7d0f126` (06), `55af9b5b7`, `9b6d9fa9c` (07), `43b285d39` (08).

**Rule 3.** Step 1 is decided as neither option above: the check is its own script, `scripts/report-planning-refs.mjs`, run as `yarn report:planning-refs`, beside the comment-hygiene guard (whose header rules out a flag-gated or warn-only rule inside it). It matches the fourteen `rule 3` rows of the canonical table inside comment spans only (the shared classifier `scripts/lib/comment-spans.mjs`, TOML read as the hash family, a hash comment opening only at line start or after whitespace or `;`), allows the bare `see phase N` / `see spike N` pointers, does not read strings, test titles, Markdown or applied migrations, and excludes the guard's two vendored files. It is **report-only and unchained** by the orchestrator's ruling (D-20): it exits 0 whatever it finds, so the parallel branches are not reddened over references they inherited.

- Step 2: the tree reports **0 findings**; the pre-existing code was swept rather than grandfathered.
- Step 3: detection is proven twice. The fixtures under `scripts/fixtures/report-planning-refs/` (one comment occurrence per rule-3 row, beside the shapes it must not count) made `--self-test` exit exactly 1 against a stub (7 of 7 fixtures failing, commit `ee6e867fe`) and 0 after the rule (commit `b8a853a62`); `scripts/tests/reportPlanningRefs.test.ts` runs it in `@openvaa/repo-gates`' unit suite, so it is proven on every `yarn test:unit`. A planted `// decided in D-08` on a comment line of `apps/frontend/src/lib/contexts/utils/questionRollup.ts` raised the report to 1 (`questionRollup.ts:79 decision-id-bare D-08`); the same id planted as a string literal reported 0; both were restored and the report returned to 0.
- The allowlist is one entry, `UTF-16` ("a character-encoding name the task-id pattern cannot tell from an id"), with 2 hits (`batchBuilder.test.ts:216`, `compareIds.ts:2`). Widening it is an edit of the named constant `ALLOWLIST`.
- Step 4, chaining it into `lint:check` as enforcing, is **not done here**: it moves to the todo plan 255-10 files (`2026-12-15-enforce-planning-reference-check-after-restacks.md`), to be done once v2.20, v2.21 and multi-tenant have restacked onto phase 255 and swept their own references.

**Closed by plan 255-10 (2026-12-15).** The phase's counted full run is `tests/e2e-runs/255-final`: 1034/1034 in 139 projects, with a title multiset equal to `254-final`'s. At its tip `yarn report:planning-refs` reports 0 findings and `census.mjs --assert-zero` 0 comment occurrences. The six sweep ledgers replay byte-identically, and the whole range is comments-only (122 files equal). The remaining step 4, chaining rule 3 as enforcing, is carried by `.planning/todos/pending/2026-12-15-enforce-planning-reference-check-after-restacks.md`. Its trigger is the restack and sweep of the three parallel branches.
