---
phase: 242
slug: draft-questions-and-categories
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-12
---

# Phase 242 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | pgTAP (`supabase test db`), vitest, Playwright via `tests/scripts/e2e-run.sh` |
| **Config file** | `apps/supabase/supabase/tests/database/00-helpers.test.sql`; frontend vitest config; `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace @openvaa/supabase test:db supabase/tests/database/00-helpers.test.sql supabase/tests/database/78-question-drafts.test.sql` |
| **Full suite command** | `yarn workspace @openvaa/supabase test:db` + `yarn test:unit` + `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/242-full --no-db-reset` |
| **Estimated runtime** | quick ~20 s; full pgTAP ~3 min; full E2E ~42 min on this host |

---

## Sampling Rate

- **After every task commit:** the quick run (database tasks) or the touched vitest file (frontend task)
- **After every plan:** full pgTAP on a freshly reset database; one targeted E2E run per affected project
- **Before `/gsd:verify-work`:** `242-full` green (failed 0, flaky 0, did-not-run 0) against the last full run plus summed deltas
- **Max feedback latency:** ~20 s for the quick run

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 242-01-01 | 01 | 1 | MODEL-01..04 | T-242-01..05 | every 78 assertion red at 00026, no abort; only the new/changed 07 and 22 assertions red | pgTAP (red) | quick run, `Failed N/N subtests`; 07 + 22 run | ❌ W0 | ⬜ pending |
| 242-01-02 | 01 | 1 | MODEL-01..04 | T-242-01..06 | drafts hidden from non-editors, excluded from `get_questions` for all, OV011 for every writer | pgTAP + lint + equivalence | quick run; full pgTAP; `yarn db:lint:sql`; `yarn check:schema-equivalence` | ❌ W0 → ✅ | ⬜ pending |
| 242-01-03 | 01 | 1 | MODEL-01, MODEL-02, MODEL-04 | — | voter, contestant and admin answer paths unchanged for published rows | E2E targeted | `tests/scripts/e2e-run.sh --project <p>` ×6 | ✅ | ⬜ pending |
| 242-02-01 | 02 | 1 | MODEL-02 | T-242-07 | local adapter drops drafts, questions of draft categories and orphans | vitest | `yarn workspace @openvaa/frontend test:unit src/lib/server/api/adapters/local/dataProvider/localServerDataProvider.test.ts` | ✅ (cases new) | ⬜ pending |
| 242-02-02 | 02 | 1 | MODEL-02 | T-242-07 | the same cases green after the unconditional pass; frontend typecheck and adapter-cast assert clean | vitest + typecheck | same file; `yarn assert:adapter-casts` | ✅ | ⬜ pending |
| 242-03-01 | 03 | 2 | MODEL-03, MODEL-04 | — | database-skill listings match the committed schema | grep | `grep -c OV011 .claude/skills/database/SKILL.md` | ✅ | ⬜ pending |
| 242-03-02 | 03 | 2 | MODEL-01..04 | — | numbers re-checked against v2.20 | git | `git show origin/feat/voter-production-readiness:apps/supabase/supabase/migrations.manifest.json` | ✅ | ⬜ pending |
| 242-03-03 | 03 | 2 | all | — | full suite green | E2E full | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/242-full --no-db-reset` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `apps/supabase/supabase/tests/database/78-question-drafts.test.sql` — the MODEL-01..04 database contract (242-01 Task 1)
- [ ] draft cases in `localServerDataProvider.test.ts` (242-02 Task 1, red first)

---

## Manual-Only Verifications

All phase behaviors have automated verification. (Voter and contestant E2E absence of a seeded draft is Phase 248's CLOSE-01: success criterion 1 of this phase forbids changing the E2E fixtures.)

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60 s for the quick run
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
