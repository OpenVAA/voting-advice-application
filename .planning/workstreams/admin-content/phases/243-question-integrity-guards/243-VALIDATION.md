---
phase: 243
slug: question-integrity-guards
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-13
---

# Phase 243 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `243-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | pgTAP (`supabase test db`); repo gates (node scripts); Playwright via `tests/scripts/e2e-run.sh` |
| **Config file** | `apps/supabase/supabase/tests/database/00-helpers.test.sql`; `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace @openvaa/supabase test:db supabase/tests/database/00-helpers.test.sql supabase/tests/database/79-question-integrity-guards.test.sql supabase/tests/database/76-preference-order-questions.test.sql` |
| **Full suite command** | From `/home/user/wt-243`, each in ONE `flock -o /tmp/claude-0/openvaa-stack.lock bash -c '…'` hold: `yarn db:reset && scripts/applied-gate.sh <label> last 00028 && yarn workspace @openvaa/supabase test:db` (full, never a subset); `yarn db:reset && scripts/applied-gate.sh 243-full has 00028 && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/243-full --no-db-reset --no-watch` (`scripts/` = this phase directory's) |
| **Estimated runtime** | quick ~20 s; full pgTAP ~3 min; full E2E ~42 min on this host |

---

## Sampling Rate

- **After every task commit:** the quick run
- **After every plan:** full pgTAP on a freshly reset database + `yarn check:schema-equivalence`, `yarn assert:migrations-frozen`, `yarn db:types` (clean diff), `node scripts/assert-rpc-return-nullability.mjs`, `yarn db:lint:sql`, `yarn assert:comment-hygiene` + one targeted E2E run per affected project (`voter-journey`, `contestant-journey`, `perm-candidate-editing`)
- **Before `/gsd:verify-work`:** `243-full` green (0 failed, 0 flaky, 0 did not run, not void), total 1028 (delta 0 vs `242-full`), judged project by project and title by title
- **Max feedback latency:** ~20 s

---

## Per-Requirement Verification Map

| Req | Behaviour | Test Type | Command | File Exists | Status |
|-----|-----------|-----------|---------|-------------|--------|
| MODEL-05 | Direct INSERT/UPDATE of a question naming another project's category refused 23514 (admin and service role); same-project write lives | pgTAP | quick run | ❌ W0 (79) | ⬜ pending |
| MODEL-05 | `bulk_import` by foreign uuid refused 23514; by foreign-only external id refused "External reference not found"; shared ext id resolves to own project | pgTAP | quick run | ❌ W0 | ⬜ pending |
| MODEL-05 | Category moved to another project while holding questions refused | pgTAP | quick run | ❌ W0 | ⬜ pending |
| MODEL-05 | MCC tightening past a stored answer refused `OV012`; loosening lives; out-of-old-bounds-only tightening lives; ranking refusals now `OV012`; effective-bounds table matches `getEffectiveSelectionBounds` | pgTAP | quick run (+ `76` green) | ❌ W0 | ⬜ pending |
| MODEL-06 | `admin_question_answer_counts` exact candidate/organization counts for holders of `project.edit_questions`; no rows for anon, candidate, other project's admin | pgTAP | quick run | ❌ W0 | ⬜ pending |
| MODEL-06 | Stale `updated_at` on question/category update → `OV007`; current lives; absent lives; NULL → 22023; `bulk_import` and `merge_question_custom_data` unaffected | pgTAP | quick run | ❌ W0 | ⬜ pending |
| structural | Definer trigger function revoked; migration equals schema; manifest; types; nullability; lint | pgTAP `60` + gates | full pgTAP + gates | ✅ | ⬜ pending |
| regression | Seeding, MCC answering, voter journey | E2E targeted | projects above | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red*

The per-task map is filled from the plans' `<verify>` blocks at execution.

---

## Negative Controls (a guard counts once seen failing)

- Drop the category-project trigger → cross-project cells red
- Revert the MCC arm → MCC refusal cells red
- "Fits new bounds" instead of "newly broken" → out-of-old-bounds cell red
- Rename the version trigger to sort after `set_updated_at` → current-version cell red; drop it → stale cells red
- Remove the permission term from the RPC → no-rows cells red
- One-space change in a copied body → `check:schema-equivalence` DIFFERENT

---

## Wave 0 Requirements

- [ ] `apps/supabase/supabase/tests/database/79-question-integrity-guards.test.sql` — red at `00027`

---

## Manual-Only Verifications

All phase behaviors have automated verification.

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 20 s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
