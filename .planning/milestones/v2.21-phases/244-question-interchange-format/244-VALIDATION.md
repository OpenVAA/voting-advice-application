---
phase: 244
slug: question-interchange-format
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-13
---

# Phase 244 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `244-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (app-shared, dev-seed, frontend scripts); pgTAP (`supabase test db`); Playwright via `tests/scripts/e2e-run.sh` |
| **Config file** | `packages/app-shared/vitest.config.ts`, `packages/dev-seed/vitest.config.ts`; `apps/supabase/supabase/tests/database/00-helpers.test.sql`; `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace @openvaa/app-shared test:unit` / `yarn workspace @openvaa/dev-seed test:unit` |
| **Full suite command** | `yarn test:unit` + `yarn workspace @openvaa/supabase test:db` (full, never a subset) + `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/244-full --no-db-reset --no-watch` |
| **Estimated runtime** | quick ~15 s; full pgTAP ~3 min; full E2E ~42 min on this host |

---

## Sampling Rate

- **After every task commit:** the quick unit command of the touched package(s)
- **After every plan:** `yarn test:unit`, `yarn typecheck`, `yarn lint:check`; for the migration plan the full pgTAP suite, `yarn db:lint:sql`, `yarn db:types` (expect no diff); one targeted E2E run per affected project (`voter-journey`, `perm-2e-asymmetric`, `perm-not-located-2e2cg`) after the plan's last code commit
- **Before `/gsd:verify-work`:** `244-full` green (0 failed, 0 flaky, 0 did not run, not void) against the last full run on record (`242-full`, 1028/1028, or 243's if it closes first) plus summed deltas (expected 0)
- **Max feedback latency:** ~15 s for the quick run

---

## Per-Requirement Verification Map

| Req | Criterion | Behaviour | Test Type | Automated Command | File Exists | Status |
|-----|-----------|-----------|-----------|-------------------|-------------|--------|
| IO-01 | SC1 | v1 doc for every question and category type parses; `unsupported_version`, `unsupported_format`, `uuid_reference`, `forbidden_key`, `unknown_key` codes; no English message on any issue | unit | `yarn workspace @openvaa/app-shared test:unit -- questionInterchange` | ❌ W0 | ⬜ pending |
| IO-01 | SC1 | Per-type preflight (choices, ids, bounds); every zod issue code mapped (exhaustive) | unit + typecheck | same; `yarn workspace @openvaa/app-shared typecheck` | ❌ W0 | ⬜ pending |
| IO-01 | SC2 | `bulk_import` resolves `elections`/`constituencies` by external id; refuses non-array, foreign-project uuid, unknown id, both forms | pgTAP | `yarn workspace @openvaa/supabase test:db` (new bulk-import scope-links file) | ❌ W0 | ⬜ pending |
| IO-01 | SC2 | `BULK_IMPORT_LINK_KEYS` parity with the SQL in both directions; fan-out does not overwrite a bare `elections` scope | unit (SQL-reading) | `yarn workspace @openvaa/dev-seed test:unit -- permittedKeys pipeline` | ✅ file, cases ❌ | ⬜ pending |
| IO-01 | SC3 | Round trip doc → table → CSV bytes → table → doc per question type (10) and category type (3); table refusals carry row/column | unit | `yarn workspace @openvaa/app-shared test:unit -- questionInterchangeTable` | ❌ W0 | ⬜ pending |
| IO-01 | SC4 | CSV reader in app-shared: BOM, CRLF/LF/CR, `,`/`;`, quoted multiline, `not_utf8`, `unclosed_quote`; translation-review behaviour unchanged | unit | `yarn workspace @openvaa/app-shared test:unit -- csv`; `yarn workspace @openvaa/frontend test:unit -- translation-review` | ❌ W0 / ✅ | ⬜ pending |
| IO-01 | SC4 | dev-seed resolves an interchange `.json` template and loads it into a live project | unit + integration (live DB) | `yarn workspace @openvaa/dev-seed test:unit -- resolve-template interchange.integration` | ❌ W0 | ⬜ pending |
| IO-01 | SC4 | No regression | E2E | targeted projects above; final `244-full` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red*

The per-task map is filled from the plans' `<verify>` blocks at execution.

---

## Negative Controls (a guard counts once seen failing)

- New pgTAP file against the pre-migration database: red
- Parity test with one key removed from the TS const: red
- Fan-out test with the suppression removed: red
- Round-trip test with empty-locale canonicalisation removed: red

---

## Wave 0 Requirements

- [ ] `packages/app-shared/src/data/interchange/*.test.ts` — schema, parse, table, mapper
- [ ] `packages/app-shared/src/utils/csv.test.ts` — moved reader cases plus code results
- [ ] new pgTAP file for `bulk_import` question scope links (number taken after Phase 243's)
- [ ] new cases in `packages/dev-seed/tests/template/permittedKeys.test.ts`, `tests/pipeline.test.ts`, `tests/cli/resolve-template.test.ts`
- [ ] `packages/dev-seed/tests/integration/interchange.integration.test.ts` + a fixture covering all 10 question types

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
