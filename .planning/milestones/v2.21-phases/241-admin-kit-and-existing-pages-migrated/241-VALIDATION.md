---
phase: 241
slug: admin-kit-and-existing-pages-migrated
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-13
---

# Phase 241 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `241-RESEARCH.md` § Validation Architecture and the approved `241-UI-SPEC.md`.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (jsdom) with `expectNoAxeViolations` from `lib/testing/axe.ts`; Playwright via `tests/scripts/e2e-run.sh`; Node text guards in `scripts/` |
| **Config file** | `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace @openvaa/frontend vitest run src/lib/admin src/routes/admin` |
| **Full suite command** | `yarn test:unit && yarn lint:check && yarn workspace @openvaa/frontend check`; E2E: `flock -o /tmp/claude-0/openvaa-stack.lock tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/241-full --no-db-reset --no-watch` |
| **Estimated runtime** | quick ~30 s; full E2E ~42 min on this host |

---

## Sampling Rate

- **After every task commit:** the quick vitest command for the touched directory; `yarn assert:admin-kit-markup --report` during page migrations
- **After every plan:** `yarn lint:check`, `yarn workspace @openvaa/frontend check`, `yarn test:unit`; then the plan's targeted E2E runs under the stack lock (`admin-contestants`, `admin-nomination-review`, `invitation-landing`, `admin-access`, `admin-a11y-scan` as touched)
- **Before `/gsd:verify-work`:** `241-full` green (0 failed, 0 flaky, 0 did not run, not void), total = last full run + 14 new scan tests + other recorded deltas
- **Max feedback latency:** ~30 s

---

## Per-Requirement Verification Map

| Req | Behaviour | Test Type | Command | File Exists | Status |
|-----|-----------|-----------|---------|-------------|--------|
| KIT-02 | FormField / CheckboxGroup, LocalizedField, ErrorSummary (focus) + axe | unit | quick run (`formField`, `localizedField`, `errorSummary`) | ❌ W0 | ⬜ pending |
| KIT-02 | AdminDialog / ConfirmDialog: focus, pending, type-to-confirm, focus restore + axe | unit | quick run (`dialog`) | ❌ W0 | ⬜ pending |
| KIT-02 | StatusBanner (pre-mounted live region, tones), EmptyState + axe | unit | quick run (`statusBanner`, `emptyState`) | ❌ W0 | ⬜ pending |
| KIT-02 | AdminTable sort (`aria-sort`, caption) and pagination edges + axe | unit | quick run (`table`) | ✅ extend | ⬜ pending |
| KIT-02 | Message parity for `adminApp.kit.json` across 7 locales | unit | `… vitest run src/lib/i18n/tests/translations.test.ts` | ✅ | ⬜ pending |
| KIT-03 | No raw `btn`/`input`/`select` or hand-assembled dialog outside the kit; self-test; seeded violation fails | static | `yarn assert:admin-kit-markup`; `node scripts/assert-admin-kit-markup.mjs --self-test` | ❌ W0 | ⬜ pending |
| KIT-03 | Migrated pages keep behaviour and locators | E2E | targeted projects above | ✅ | ⬜ pending |
| KIT-04 | Semantic colours only; no external library; voter chunks and global CSS deltas attributable to messages only; `max-height:50vh` generated | build measurement | production build + 240-AUDIT measure script; grep built CSS | ❌ W0 | ⬜ pending |
| KIT-06 | 7 Admin pages × light/dark, 0 axe violations | E2E | `--project admin-a11y-scan` | ❌ W0 | ⬜ pending |
| KIT-06 | Scan wiring cannot silently drop the project | static | `yarn assert:a11y-scan-wiring` (extended, seen failing) | ✅ extend | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red*

The per-task map is filled from the plans' `<verify>` blocks at execution.

---

## Negative Controls (a guard counts once seen failing)

- Markup guard against its seeded fixture: violations reported, exit non-zero
- Wiring assert with the new project removed from the config: red
- Each new E2E scan red first (before the page anchor or fix exists), then green

---

## Wave 0 Requirements

- [ ] `src/lib/admin/components/{formField,localizedField,errorSummary,dialog,statusBanner,emptyState}/*.svelte.test.ts`
- [ ] `scripts/assert-admin-kit-markup.mjs` + fixture + `.violations`
- [ ] `tests/tests/specs/admin/admin-a11y-scan.spec.ts` + project + wiring assert
- [ ] Content test ids on the jobs, question-info and argument-condensation pages

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Native-speaker review of the draft translations (kit messages, U-17 retext) | KIT-02 | Grammaticality cannot be checked automatically | Review the six non-English values in `adminApp.kit.json` and the retexted `adminApp.contestants` keys |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30 s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
