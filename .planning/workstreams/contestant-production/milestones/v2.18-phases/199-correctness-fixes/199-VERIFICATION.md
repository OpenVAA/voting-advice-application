---
phase: 199-correctness-fixes
verified: 2026-11-29T16:15:00Z
status: passed
score: 5/5 must-haves verified
overrides_applied: 0
---

# Phase 199: Correctness Fixes Verification Report

**Phase Goal:** The bugs candidates and voters would hit in the 2027 deployment are gone, each pinned by a test that fails without its fix.
**Verified:** 2026-11-29T16:15Z, on `feat/v2.18-contestant-production` at `e8252aa40` (phases 197-200 merged)
**Status:** passed
**Re-verification:** No. This is the first verification.

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | After an administrator changes a candidate's entity or nomination, the candidate's home, menu and task state show the change on their next navigation without signing out (FIX-05) | VERIFIED | The entity `+layout.server.ts:29` calls `depends(CONTESTANT_ENTITY_DEPENDENCY)` (`'app:contestant-entity'`, `lib/contestant/utils/entityDependency.ts`). The entity `+layout.svelte` calls `invalidate(key)` from `afterNavigate` on every in-app navigation inside the same entity. It skips `enter`, `popstate` and a change of entity. The effect re-applies `setDataRoot` and `userData.init` only when the serialised data changed. A failed refresh keeps `lastResolved` while `refreshesInFlight > 0`. The child `(nominated)` load awaits `parent()`, so it reruns with the parent. Home, menu and tasks read `userData`, which `init` refreshes. In the merged run, the four `follow:` tests in perm-unnominated-entities pass (home add/remove, answer count, question to question leads home). |
| 2 | A candidate opens and saves an ordered multiple-choice question with no answer, and no unhandled error is raised (FIX-06) | VERIFIED | `Input.svelte:250` reads `const ids = Array.isArray(value) ? value : []`. The ordered branch drops unknown ids with a type-guard `filter`. `Input.selectMultiple.svelte.test.ts` passes through a spread harness. The contestant-journey `pageerror` collector (lines 605-703) is green. The merged run's `devserver.log` has 0 `reading 'map'` lines. |
| 3 | A profile with a multiple-text info question has no horizontal scroll at 320 px, and the navigation drawer closes on Escape and returns focus to its opener (FIX-07, FIX-08) | VERIFIED | `MultipleTextPart.svelte` uses `@container`, `basis-full @min-[22rem]:basis-0`, `ms-auto` and `class:sr-only={!isTranslationsVisible}`. All four contestant-entry-phone profile tests (320 and 390 px, translations hidden and shown) are `expected` in the merged run. `Layout.svelte` has `<svelte:window onkeydown={handleKeydown}>`. The handler returns early unless the key is Escape and the drawer is open; it also returns on `defaultPrevented` and `hasOpenDialog()`. It then calls `closeDrawer()`, which focuses `drawerOpenElement`. `navMenu.closeNavByEscape()` asserts `expect(toggle).toBeFocused()`, and the journey uses it twice (lines 401 and 949). |
| 4 | A voter sees each link of a candidate's link-list answer as its own link (FIX-09) | VERIFIED | `InfoAnswer.svelte:40` `formatLinkListItem(item)` runs `checkUrl(item)` on the item it is given. Before the fix it re-formatted the whole answer (diff of `f0392774c`). `sanitizeHtml` still wraps the joined output. `InfoAnswer` serves the voter-side `EntityCard` and `EntityInfo`. `InfoAnswer.svelte.test.ts` (two links, one link, invalid items, hostile item) passes. |
| 5 | No user-facing string renders "undefined" or a raw `{placeholder}` when a translation parameter is missing, shown by a test over a message with an omitted parameter (FIX-10) | VERIFIED | `wrapper.ts:31` calls `messageFn(withEmptyDefaults(params))`. That Proxy answers `''` for absent or nullish string keys and passes `then` and symbols through. `overrides.ts` parses with `ignoreTag: true` and fills the arguments it collects from `getAst()`. It returns `undefined` (falling back to Paraglide) on a missing date argument or a parse/format error. `wrapper.test.ts` covers an omitted and a null parameter. The catalogue guard in `compiledMessages.test.ts` checks every message in every locale with no inputs for `undefined` and `/\{[A-Za-z_]\w*\}/`. It throws, and does not skip, when the compiled messages are missing. |

**Score:** 5/5 truths verified

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `apps/frontend/src/lib/contestant/utils/entityDependency.ts` | VERIFIED | Exported constant, imported by the server load and the layout |
| entity `+layout.server.ts` / `+layout.svelte` | VERIFIED | `depends` + `afterNavigate` -> `invalidate`, apply-if-changed, keep-last-good |
| `apps/frontend/src/lib/components/input/Input.svelte` | VERIFIED | Guarded select-multiple effect |
| `apps/frontend/src/lib/components/input/parts/MultipleTextPart.svelte` | VERIFIED | Container-query wrap, sr-only label |
| `apps/frontend/src/lib/layouts/main/Layout.svelte`, `components/modal/openDialogs.ts` | VERIFIED | Escape handler; `hasOpenDialog()` exported and used |
| `apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte` | VERIFIED | Formats each item |
| `apps/frontend/src/lib/i18n/utils/emptyParams.ts`, `wrapper.ts`, `overrides.ts` | VERIFIED | Wired into `t()` on both lookup paths |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| entity `+layout.svelte` | entity `+layout.server.ts` | `invalidate(CONTESTANT_ENTITY_DEPENDENCY)` / `depends(...)` | WIRED |
| entity load data | `userData` / data root | `$effect` -> `userData.init`, `setDataRoot` | WIRED |
| `Layout.svelte` | `openDialogs.ts` | `hasOpenDialog()` | WIRED |
| `InfoAnswer.svelte` | `question.formatAnswer` | `map: formatLinkListItem` | WIRED |
| `t()` | compiled messages / overrides | `withEmptyDefaults(params)`, AST argument fill | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| entity `+layout.svelte` | `data.contestantUserData`, `data.questionData` | Server load on the entity, rerun by the dependency key | Yes (the `follow:` E2E tests change rows through the admin and observe them) | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Phase unit tests (select-multiple, Layout Escape, InfoAnswer, i18n wrapper/emptyParams/overrides, entity layout svelte/tracking/server) | `yarn vitest run <9 files>` | 9 files, 85 tests passed | PASS |
| Merged full E2E (operator-run, read only) | `tests/e2e-runs/v218-merged-full/results.json` | expected 773, unexpected 0, flaky 0, skipped 0; `wrapper-exit` 0; head `e8252aa40`; no VOID marker | PASS |
| Phase tests inside the merged run | results.json filter | 4 `follow:`, 4 `phone 320/390` profile tests and contestant-journey all `expected` | PASS |
| FIX-06 log scan | `grep -c "reading 'map'" devserver.log` | 0 | PASS |
| Phase commits present | `gsd-sdk query verify.commits` (10 RED/GREEN commits) | all valid; RED commits come before GREEN commits | PASS |

No E2E run, stack command or `yarn db:*` was started, as instructed.

### Probe Execution

Not applicable. The phase declares no probe scripts.

### Requirements Coverage

| Requirement | Source Plan | Status | Evidence |
|-------------|-------------|--------|----------|
| FIX-05 | 199-01 | SATISFIED | Truth 1 |
| FIX-06 | 199-02 | SATISFIED | Truth 2 |
| FIX-07 | 199-03 | SATISFIED | Truth 3 |
| FIX-08 | 199-04 | SATISFIED | Truth 3 |
| FIX-09 | 199-05 | SATISFIED | Truth 4 |
| FIX-10 | 199-06 | SATISFIED | Truth 5 |

No requirement mapped to Phase 199 is orphaned.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `apps/frontend/src/lib/components/input/Input.svelte` | 544 | `TODO` | Info | Pre-existing (blame `66a93520c`, 2026-11-13), not added by this phase |
| `apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte` | 105 | `TODO[preferenceOrder]` | Info | Pre-existing (blame `66a93520c`), not added by this phase |

No `TBD`, `FIXME` or `XXX` markers and no planning references (`Phase N`, `.planning`, `D-NN`) appear in the phase's source files.

### Notes

- **Operator decision (199-01).** The operator chose "Keep as built" for Back/Forward: a `popstate` navigation inside an entity does not refresh it, as the `afterNavigate` guard and the layout docblock state. SC 1 says "next navigation". It is met for every in-app navigation, and the popstate exception is the operator's accepted design. No override entry is needed.
- **"Fails without its fix".** The SUMMARYs report a red run before each fix (component or E2E). The verifier did not re-run the tests with a fix reverted. It confirmed the RED test commits come before the GREEN fix commits in history, and that each test asserts the behaviour the fix changes (for example, the `f0392774c` diff replaces a whole-answer format with a per-item one).
- **FIX-09 at component level.** FIX-09 is proven by component tests on `InfoAnswer` with a real `MultipleTextQuestion` (subtype linkList). No E2E test renders a link-list answer on a voter page. The component is the voter-side renderer in `EntityCard` and `EntityInfo`.

### Human Verification Required

None.

### Gaps Summary

There are no gaps. All five success criteria and FIX-05 to FIX-10 are implemented, wired and pinned by tests that pass. Those tests pass in the phase's closing run (199-full, 758/758 at `ffe330b0e`) and in the merged branch's full run (v218-merged-full, 773/773 at `e8252aa40`).

---

_Verified: 2026-11-29T16:15Z_
_Verifier: Claude (gsd-verifier)_
