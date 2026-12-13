---
phase: 241-admin-kit-and-existing-pages-migrated
verified: 2026-12-13T19:06:50Z
status: passed
score: 4/4 must-haves verified (KIT-03 one-select-style gap closed by gap plan 241-11, re-verified 2026-12-13)
overrides_applied: 0
gaps:
  - truth: "An admin moving through the existing Admin pages meets one button, input and select style and kit dialogs everywhere; a check finds no raw btn/input/select markup outside the kit and no hand-assembled dialog. (SC2 / KIT-03: one select style)"
    status: partial
    reason: >-
      The markup check holds (0 findings, self-test passes, wired into lint:check), and buttons and dialogs are on the kit everywhere.
      But the question-info page shows two select styles on one form. The election select is the kit's FormField
      (`select w-full min-h-touch vaa-control-edge`, base-100 fill, bold label). The target-language select is
      `LanguageSelector` -> the shared `Select` (`select w-full max-w-md place-self-center vaa-control-edge bg-base-300`,
      a disabled placeholder option, a DaisyUI `label` row and a help line that is not aria-linked).
      The shared `Select` also sets `aria-label` to its placeholder ("Select an option below"), which overrides the
      `<label for>`. The control's accessible name therefore does not contain its visible label "Target Language"
      (WCAG 2.5.3 Label in Name, level A; axe's label-content-name-mismatch rule is experimental and is not in the WCAG tag set the scans run, so the
      admin-a11y-scan cannot see it). UI-SPEC kept LanguageSelector unchanged. That was a planning choice, not an operator
      decision, and it contradicts the roadmap's "one select style". The markup guard allows `<Select` by design, so it cannot catch this.
    artifacts:
      - path: "apps/frontend/src/lib/admin/components/languageFeatures/LanguageSelector.svelte"
        issue: "Renders the shared Select (bg-base-300, placeholder aria-label) instead of the kit's one select style; help text not tied by aria-describedby"
      - path: "apps/frontend/src/routes/admin/(protected)/question-info/+page.svelte"
        issue: "Line 213 `<LanguageSelector name=\"language\" />` sits beside the FormField kind=select at line 169: two select styles on one page"
    missing:
      - "Render the target-language select as `FormField kind=\"select\"` (label = adminApp.languageFeatures.targetLanguage.label, hint = ...help, name=\"language\", the locale options as children), or make LanguageSelector a thin wrapper over it, so its accessible name is its visible label"
      - "Keep the posted name `language` and the default of the current locale; re-run admin-access (loads question-info) and admin-a11y-scan targeted, both green"
      - "Optionally widen assert-admin-kit-markup.mjs (or a unit test) so a shared `<Select` in the Admin scope is refused, with a negative control, so a second select style cannot come back unnoticed"
human_verification:
  - test: "Open /admin/question-info signed in as an admin, light and dark scheme, and compare the election select with the target-language select; then open contestants, pending-tasks, a contestant page, jobs and argument-condensation"
    expected: "One select, input and button look across the pages (after the gap fix, on question-info as well)"
    why_human: "Visual consistency; static class comparison shows the difference but not how it reads"
  - test: "With a v2.20-branded project (or a hand-edited DaisyUI theme with changed --color-primary/--color-error/--color-base-*), open the Admin pages and open a ConfirmDialog, a StatusBanner and the pagination"
    expected: "Kit components take the theme's colours; nothing stays in a fixed palette colour"
    why_human: "Runtime branding is a visual outcome. Static scan confirms semantic classes only (no palette/hex/arbitrary colours in kit or pages), but no E2E switches a theme"
  - test: "After the gap fix, the targeted runs: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/241-gap-admin-access --no-db-reset --no-watch --project admin-access` and the same with `--project admin-a11y-scan` (new run dirs)"
    expected: "Both green, 0 failed / flaky / did-not-run, no VOID marker; then the phase's full run is re-judged per the CLAUDE.md phase rule"
    why_human: "Needs the shared Supabase stack, which this verification may not touch"
---

# Phase 241: Admin Kit and Existing Pages Migrated Verification Report

**Phase Goal:** The Admin App's pages share one consistent, accessible kit that takes a project's runtime branding, and no Admin page assembles its own controls.
**Verified:** 2026-12-13T19:06:50Z (tree `a8855861a`; code identical to the full run's `405d88855`, only `.planning/` differs)
**Status:** gaps_found
**Re-verification:** No, initial verification

## Goal Achievement

### Observable Truths (roadmap success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | The kit offers FormField (label, hint, error), LocalizedField, ErrorSummary, a native-`<dialog>` AdminDialog and a ConfirmDialog with type-to-confirm, a persistent `aria-live` StatusBanner, EmptyState, and pagination and sorting on AdminTable, each with a unit test that includes an axe check (KIT-02) | ✓ VERIFIED | All present under `apps/frontend/src/lib/admin/components/`. AdminDialog wraps the shared `Modal` → `ModalContainer`'s `<dialog>`. ConfirmDialog's `typeToConfirm` compares the trimmed input to the phrase and keeps confirm disabled with a `disabledReasonId`. StatusBanner's `live` mode keeps the `role=status aria-live=polite` wrapper mounted and toggles only its content. LocalizedField renders one FormField per locale it is given. AdminTable has `sort` (aria-sort on the active column) and `pagination`, plus Pagination.svelte. Every kit test file calls `expectNoAxeViolations` from `#lib/testing/axe.ts` (axe-core, WCAG 2.0/2.1 A+AA tags). Admin unit run: 40 files, 488 tests passed. |
| 2 | One button, input and select style and kit dialogs across the existing Admin pages; a check finds no raw `btn`/`input`/`select` markup outside the kit and no hand-assembled dialog (KIT-03) | ✗ PARTIAL (gap) | The check holds: `node scripts/assert-admin-kit-markup.mjs` scanned 80 files, 0 findings, self-test 19/19, and it is part of `lint:check` (exit 0). No `<dialog`, `role="dialog"` or `<Modal` outside the kit. **But question-info renders two select styles**: FormField `kind="select"` (line 169) and `LanguageSelector` → shared `Select` with `bg-base-300`, a placeholder option and a placeholder `aria-label` that overrides its visible label (line 213). See gaps. |
| 3 | Kit components use DaisyUI semantic colours only; any external library is importable only from `lib/admin/components/**` (lint, seen failing), and the voter app's chunks and global CSS are unchanged by it (KIT-04) | ✓ VERIFIED | Grep over the kit directories (which the guard exempts) and over the pages: no palette, white/black, hex, arbitrary or inline-style colours. The guard's `non-semantic-colour` rule covers the pages. The library clause is vacuous: the 240 audit verdict is "none", there is no `bits-ui` dependency, and `bits-ui` is in 0 files of voter JS, all client JS and CSS (241-09-bundle). The +241-byte voter delta is judged below. Runtime branding look: human item. |
| 4 | An E2E axe project scans every Admin App page in light and dark scheme with no violation, and the phase closes on a green full E2E run (KIT-06) | ✓ VERIFIED | `admin-a11y-scan` (14 tests) covers the 7 protected pages through `declareLightAndDarkScans` (a dark twin in a dark-created context plus a dark-theme guard, and the one `assertAxeScan`). The 5 entry screens (login, forgot-password, email-sent, set-password, password-reset) are scanned in both schemes by `admin-account-flows` via `declareEntryScans` → `declareLightAndDarkScans`. Red controls are recorded (seeded `image-alt`, 2 failed then fixed). I checked the full run `241-full-r2` myself; see below. |

**Score:** 3/4 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|---|---|---|---|
| `lib/admin/components/formField/{FormField,CheckboxGroup}.svelte` | Field with label/hint/error; checkbox group | ✓ VERIFIED | Used on every migrated page |
| `lib/admin/components/localizedField/LocalizedField.svelte` | Per-locale field | ✓ VERIFIED | Used by EntityFieldsForm |
| `lib/admin/components/errorSummary/ErrorSummary.svelte` | Error summary | ✓ VERIFIED (no consumer yet) | Unit-tested with axe; no page uses it, so the build tree-shakes it. Fine for "offers"; Phase 246 is its first consumer |
| `lib/admin/components/dialog/{AdminDialog,ConfirmDialog}.svelte` | Native dialog and confirm dialog | ✓ VERIFIED | Used by the 4 Pending-tasks dialogs, CopyLinkDialog, AccountSummary, NominationsPanel, JobDetails, jobs page and contestant page. `typeToConfirm` has no consumer yet |
| `lib/admin/components/statusBanner/StatusBanner.svelte` | Persistent aria-live banner | ✓ VERIFIED | Used on all migrated pages |
| `lib/admin/components/emptyState/EmptyState.svelte` | Empty state | ✓ VERIFIED | contestants, pending-tasks, NominationsPanel |
| `lib/admin/components/table/{AdminTable,Pagination}.svelte` | Sorting and pagination | ✓ VERIFIED | Pagination wired on contestants and pending-tasks; `sort` has no page consumer yet (Phase 245) |
| `scripts/assert-admin-kit-markup.mjs` + fixture | KIT-03 guard with negative control | ✓ VERIFIED | Self-test 19/19; seeded `<button>` control in evidence/241-09-guard.md; in `lint:check` |
| `scripts/assert-a11y-scan-wiring.mjs` | Scan wiring covers admin-a11y-scan | ✓ VERIFIED | 0 violations; negative controls in 241-09-e2e.md |
| `tests/tests/specs/admin/admin-a11y-scan.spec.ts` + project | 7 pages × 2 schemes | ✓ VERIFIED | Project at `tests/playwright.config.ts:483`, in `PERM_CHAIN_ANCHOR` |
| `.claude/skills/components/admin-kit.md` | Kit reference | ✓ VERIFIED | 113 lines, routed from components SKILL.md:251 |
| `lib/admin/components/languageFeatures/LanguageSelector.svelte` | On the kit's one select style | ✗ NOT MIGRATED | See the gap |

### Key Link Verification

| From | To | Via | Status | Details |
|---|---|---|---|---|
| AdminDialog | native `<dialog>` | shared `Modal` → `ModalContainer.svelte:171` | WIRED | Keeps the `openDialogs`/View Transition invariant |
| ConfirmDialog | AdminDialog + FormField | composition | WIRED | Phrase field autofocused; confirm disabled with reason id |
| Migrated pages | kit | imports + markup | WIRED | Grep map in the session: every page control is FormField, CheckboxGroup, LocalizedField, StatusBanner, EmptyState, AdminTable, AdminDialog or ConfirmDialog, except hidden inputs, inline `ButtonWithConfirmation`, RadioGroup (spec'd shared), the login page's shared `Input` (spec'd, P17) and **LanguageSelector** |
| Markup guard | `yarn lint:check` | `package.json:65` | WIRED | lint:check exit 0 |
| admin-a11y-scan | shared scan core | `declareLightAndDarkScans` → `assertAxeScan` | WIRED | The wiring guard enforces the import |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|---|---|---|---|---|
| contestants list AdminTable + Pagination | rows, pagination | `+page.server.ts` load | Yes (E2E admin-contestants 47/47 and the scan's `proveReach` asserts a row) | ✓ FLOWING |
| contestant page LocalizedField | `values` from entity row | page load | Yes (scan's proveReach asserts first_name non-empty and the `short_name-en` input) | ✓ FLOWING |
| question-info CheckboxGroup | `availableQuestions` | dataRoot after election choice | Yes (scan selects an election and asserts the list group) | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|---|---|---|---|
| Markup guard clean + self-test | `node scripts/assert-admin-kit-markup.mjs` | 80 files, 0 findings, self-test 19/19, exit 0 | ✓ PASS |
| Scan wiring guard | `node scripts/assert-a11y-scan-wiring.mjs` | 0 violations, exit 0 | ✓ PASS |
| Full lint gate | `yarn lint:check` | exit 0 (dev-seed unused-var warnings only, outside this phase) | ✓ PASS |
| Frontend type/svelte check | `yarn workspace @openvaa/frontend check` (`--fail-on-warnings`) | 3926 files, 0 errors, 0 warnings | ✓ PASS |
| Admin unit tests (kit, pages, admin components) | `npx vitest run src/lib/admin src/routes/admin` | 40 files, 488 passed | ✓ PASS |
| i18n unit tests (catalogue incl. adminApp.kit ×7) | `npx vitest run src/lib/i18n` | 10 files, 3134 passed | ✓ PASS |
| 1001-row ResolveRequestDialog case | vitest verbose, idle host | 2,621 ms (30 s ceiling) | ✓ PASS |

### Full E2E run (checked independently)

| Item | Result |
|---|---|
| Run | `/home/user/wt-241/tests/e2e-runs/241-full-r2`, head `405d88855` (only `.planning/` differs from the verified tree), wrapper exit 0, playwright exit 0, preflight ok, `void: no`, no `VOID-*` file |
| Counts (my own parse of results.json) | 1042 tests, all `expected`, 0 unexpected / flaky / skipped / did-not-run, no test with more than one result |
| Against `244-full` (1028) | Only difference: `admin-a11y-scan` 0 → 14, exactly the 14 titles `axe accessibility scan — <admin-home, admin-contestants-list, admin-contestant-page, admin-pending-tasks, admin-jobs, admin-question-info, admin-argument-condensation>` and their `(dark)` twins. 0 removed |
| `241-full` (first attempt) | Cut off (exit 143, no results): not evidence either way, not counted |

### Probe Execution

Step 7c: no probes declared by the phase. The `P241/scripts/*` tooling (e2e-hold, project-pins, testid-diff) is run tooling, not probes.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|---|---|---|---|---|
| KIT-02 | 241-01..04 | Kit components, each with a unit test and an axe check | ✓ SATISFIED | Truth 1 |
| KIT-03 | 241-02, 05..09 | No raw markup outside the kit, one select style, no hand-assembled dialog | ✗ BLOCKED (partial) | Guard clean. One select style not met on question-info |
| KIT-04 | 241-09 | Semantic colours; library boundary; voter chunks/CSS unchanged by it | ✓ SATISFIED | Truth 3. No library adopted, so the boundary is vacuous by the 240 decision |
| KIT-06 | 241-09, 241-10 | Admin axe E2E project, light and dark, no violation | ✓ SATISFIED | Truth 4 |

No orphaned requirements: REQUIREMENTS.md maps exactly KIT-02, -03, -04 and -06 to Phase 241.

### Items judged on their merits (as asked)

1. **241-08's 30 s timeout on the 1001-row ResolveRequestDialog case: acceptable (Info).** The 1001 rows are the contract under test (the 1000-member cap plus one), so the case cannot shrink without losing the boundary. It takes 2.6 s on an idle host and failed only under load 16 on 4 CPUs. The assertions are unchanged and the comment states why the timeout is longer. Cost: a real regression that made the case slow would show up only past 30 s.
2. **241-09's +241-byte voter delta: not a KIT-04 violation (Info).** KIT-04's chunk/CSS clause is about an external library, and none was adopted: `bits-ui` is in 0 files. The kit adds no module markers to voter chunks (0 in A and HEAD). The delta is attributed to Svelte's customizable-`<select>` runtime support, which `FormField kind="select"` reaches, landing in the shared runtime chunk (+314 raw). Gzip is −259 against B. The plan's "expect 0" was too strict for framework runtime. I did not rebuild the three snapshots to reproduce the attribution; the evidence file's method (A/B/HEAD path restores, per-file pairing) is sound. If the operator wants "voter chunks byte-identical", the strict fix is to give the voter app's own `<select>` the same runtime path, which is out of scope here. `app.css` −718 B.
3. **241-07's borrowed visually hidden legend on question-info's radio group: Warning, not a blocker.** The group gets an accessible name ("Question Selection", from `adminApp.argumentCondensation.generate.questionType`), which fits its two options and satisfies axe and WCAG 1.3.1/4.1.2. However, it is a cross-namespace dependency: retexting argument condensation silently renames this group, and translators see the key only in argument-condensation's file. Add a dedicated `adminApp.questionInfo.generate.questionType` key in the gap fix or after the restack.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|---|---|---|---|---|
| `lib/admin/components/languageFeatures/LanguageSelector.svelte` | 41 | Shared `Select` with placeholder `aria-label` overriding `<label for>` | ⚠️ Warning (part of the gap) | Accessible name "Select an option below" ≠ visible "Target Language" (WCAG 2.5.3) |
| `lib/admin/components/jobs/JobDetails.svelte` | 106 | `<!-- TODO: improve. it's not a pretty sight. . -->` | ℹ️ Info | Pre-existing (blame `7888470ab`, 2026-11-21), not touched by this phase. TODO, not a TBD/FIXME/XXX debt marker |
| `lib/admin/components/jobs/WithPolling.svelte` | 4 | `TODO[Svelte 5]` | ℹ️ Info | Pre-existing, untouched |
| `routes/admin/+layout.svelte` | — | shared `Alert` (non-modal `<dialog>`) for the logout failure | ℹ️ Info | Shared component kept by UI-SPEC P17, not hand-assembled |

No TBD/FIXME/XXX in phase files. No palette or hex colours. No destructured reactive context accessors in touched files.

Operator-deferred items, not counted as gaps: CMP-1, DSG-2, the I18N-2 abort reason, `getUUID` (LanguageSelector and question-info still use it), the ProgressBar/InfoMessages/WarningMessages widgets (the restack todo). U-18, U-19 and U-08 are proposals for the operator.

### Human Verification Required

### 1. One look across the Admin pages
**Test:** Signed in as admin, light and dark scheme, open question-info and compare the election select with the target-language select; then visit contestants, a contestant page, pending-tasks, jobs and argument-condensation.
**Expected:** One select, input and button look throughout (after the gap fix).
**Why human:** Visual consistency.

### 2. Runtime branding reaches the kit
**Test:** With a v2.20-branded project, or a theme with changed DaisyUI colour variables, open the Admin pages, a ConfirmDialog, a StatusBanner of each tone and the pagination.
**Expected:** Every kit colour follows the theme.
**Why human:** No E2E switches a theme. Statically, all classes are semantic.

### 3. Targeted E2E after the gap fix
**Test:** `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/241-gap-admin-access --no-db-reset --no-watch --project admin-access`, then the same with `--project admin-a11y-scan` and a new run dir.
**Expected:** Green, no VOID marker; then the phase-end full-run rule applies.
**Why human:** Needs the shared Supabase stack, which this verification was told not to touch.

### Gaps Summary

There is one gap, with one root cause. The phase delivered the kit (KIT-02), the markup guard and its negative control (KIT-03's check), semantic-only colours with no external library (KIT-04), and the admin axe project in both schemes on a green 1042/1042 full run (KIT-06). These are verified in code and in my own reading of the run.

What is missing is KIT-03's "one select style". On question-info, the target-language select still goes through `LanguageSelector` → the shared `Select`, beside a kit `FormField` select on the same form. It has a different fill (`bg-base-300`), a placeholder option, a non-kit label and hint, and an accessible name taken from the placeholder rather than the visible label. The guard allows `<Select` deliberately, so it passes. UI-SPEC kept LanguageSelector "unchanged", but that was a plan-level choice and contradicts the roadmap criterion.

The fix is small: one FormField `kind="select"` with the same `name="language"` and default. It needs targeted runs of admin-access and admin-a11y-scan. If the operator prefers to accept the deviation, add:

```yaml
overrides:
  - must_have: "An admin moving through the existing Admin pages meets one button, input and select style"
    reason: "LanguageSelector keeps the shared Select by UI-SPEC decision; to be moved onto FormField after the akita-ship-wip restack"
    accepted_by: "<operator>"
    accepted_at: "<ISO timestamp>"
```

With that override, the WCAG 2.5.3 label-in-name defect still stands and should be tracked.

---

_Verified: 2026-12-13T19:06:50Z_
_Verifier: Claude (gsd-verifier)_


## Re-verification (2026-12-13, after gap plan 241-11)

**Gap: KIT-03 / SC2 "one select style". Closed.**
- `LanguageSelector` renders the kit's `FormField` select: `33067efff`, red first in `86e18bf50` (6 cases seen failing). It no longer imports the shared `Select` or `getUUID` and sets no `aria-label`. Its accessible name is the visible label `adminApp.languageFeatures.targetLanguage.label`, and the help text is its hint, tied by `aria-describedby`. It still posts `name="language"` and starts on the current locale. Checked in the code by the orchestrator: `grep -rn "<Select\b" apps/frontend/src/routes/admin apps/frontend/src/lib/admin` prints nothing.
- Unit tests: admin 41 files and 494 tests; the whole frontend suite 12355 passed, 33 skipped. `check` 0/0, `yarn lint:check` exit 0, markup guard included.
- Targeted E2E at `33067efff`: `admin-access` 887/887 with its chain and `admin-a11y-scan` 16/16, both +0 against `241-full-r2` with identical titles. See `evidence/241-11-e2e.md`.
- **Closing full run `241-full-r3`** at `989130835`, which includes 241-11: 1042/1042, 0 failed, flaky, skipped and did-not-run, not void, wrapper exit 0. All 139 projects' counts and all 1042 titles are identical to `241-full-r2`. See `evidence/241-full-r3.md`, committed in `45fedb5b5`.

**Still recorded, not blocking:**
- The visual check of one style across the pages in light and dark, and the branded-theme check, are left for a person (human items 1 and 2 above).
- Question-info's radio-group legend borrows an argument-condensation key; a dedicated key is a follow-up.
- The optional rule that would have the markup guard refuse the shared `<Select` in Admin pages was not added.

Status: **passed**.
