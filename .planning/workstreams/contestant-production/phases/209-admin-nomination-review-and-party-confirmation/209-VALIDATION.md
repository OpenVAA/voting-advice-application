---
phase: 209
slug: admin-nomination-review-and-party-confirmation
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-12-04
---

# Phase 209 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: `209-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (frontend, `apps/supabase` Edge pure modules), pgTAP via `supabase test db`, Playwright + axe (E2E) |
| **Config file** | `apps/frontend/vitest.config.ts`, `apps/supabase/vitest.config.ts`, `apps/supabase/supabase/tests/database/`, `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/frontend && yarn vitest run <paths>` · `yarn workspace @openvaa/supabase test:unit` · `cd apps/supabase/supabase/functions && npx deno check .` · `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up && yarn db:reset && yarn workspace @openvaa/supabase test:db'` |
| **Targeted E2E** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-NN-<name> --no-db-reset --no-watch --project admin-nomination-review'` |
| **Full suite command** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-full --no-db-reset --no-watch'` after `yarn db:reset` (final plan only), judged against `208.1-full` (926) plus the summed deltas |
| **Estimated runtime** | unit ~60 s · pgTAP ~90 s · targeted E2E ~5–10 min · perm-chain project ~45 min · full E2E ~42 min |

---

## Sampling Rate

- **After every task commit:** the Vitest / deno / pgTAP subset the task touches.
- **Per plan:** red then green `--project admin-nomination-review` for each new or rewritten test; one green `--project admin-contestants` run for the plan that generalises the table and extends the contestant page; a perm-chain project run only for a plan that changes the contestant profile or nominations page those projects drive.
- **Phase gate:** the final plan's full run, green and non-void.
- **Max feedback latency:** ~90 s for unit and pgTAP.

---

## Per-Task Verification Map

Filled by the planner per plan task; the requirement map is in `209-RESEARCH.md` § Phase Requirements → Test Map.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `apps/supabase/supabase/tests/database/71-admin-nomination-review.test.sql` — queue, resolutions, authority (D-51), versions, deferred rule, notices, claim
- [ ] `apps/supabase/supabase/tests/database/72-contestant-requests.test.sql` — name requests, dismiss, read RLS (or folded into 71)
- [ ] `tests/playwright.config.ts` — project `admin-nomination-review`, leaf on `data-setup-base`, in `PERM_CHAIN_ANCHOR`
- [ ] `packages/dev-seed/src/templates/e2e/base.ts` — reserved `test-e2e-base-*-admin-review-*` rows
- [ ] `tests/tests/specs/admin/admin-nomination-review.spec.ts` with its data util and fixture
- [ ] Unit tests: generalised admin table, queue query parse/serialize, nominations panel, notice mail templates, `notify` op and contract

---

## Manual-Only Verifications

All phase behaviors have automated verification.

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 90 s for unit and pgTAP
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
