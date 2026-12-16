---
phase: 252-low-attention-bug-fixes
verified: 2026-12-14T05:55:00Z
status: passed
score: 6/6 success criteria verified (4 sub-items deferred under SC6)
overrides_applied: 0
deferred:
  - truth: "dev-seed templates' election date is no longer in the past"
    addressed_in: "after the v2.20 restack (SC6 deferral)"
    evidence: "v2.20 (origin/feat/voter-production-readiness) differs from HEAD in templates/default.ts, e2e/base.ts, e2e/perm/perm-question-video.ts; dated note in the pending todo"
  - truth: "hand-authored con_ ids no longer collide with the generator's"
    addressed_in: "after the v2.20 restack (SC6 deferral)"
    evidence: "the rename is in templates/default.ts, changed by v2.20 (424d5744f, 890145549); dated note in the pending todo"
  - truth: "getLinkText handles public suffixes and IDNs"
    addressed_in: "after the v2.20 restack (SC6 deferral)"
    evidence: "needs a dependency in apps/frontend/package.json and yarn.lock, both changed by v2.20; dated note in the pending todo"
  - truth: "the override formatter uses the ICU parser's TYPE enum"
    addressed_in: "after the v2.20 restack (SC6 deferral)"
    evidence: "TYPE is exported only by @formatjs/icu-messageformat-parser; adding it changes apps/frontend/package.json, changed by v2.20; dated note in the pending todo"
---

# Phase 252: Low-Attention Bug Fixes Verification Report

**Phase Goal:** The bugs that need no decision and that the existing or slightly extended tests can prove are fixed.
**Verified:** 2026-12-14
**Status:** passed
**Re-verification:** No (initial)
**Code range:** `bbf217057..HEAD` (`295323643`), outside `.planning`: 44 files, +1093/-138.

## Goal Achievement

### Observable Truths (roadmap success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1a | dev-seed refuses a whitespace-only `external_id` | VERIFIED | `template/schema.ts` trims before the emptiness check; `tests/template.test.ts` cases (spaces, tab) fail with the source reverted to `bbf217057`, pass at HEAD |
| 1b | unset `SUPABASE_URL` spellings fail loudly | VERIFIED | module-level `?? 'http://localhost:54321'` removed from `supabaseAdminClient.ts`; constructor reads env at call time and throws naming `SUPABASE_URL` for unset/empty/blank; `cliEnv.describeCliError` no longer invents a loopback URL. 4 constructor cases red on reverted source |
| 1c | the emitter respects a multiple-choice question's selection bounds | VERIFIED | `pickMultipleChoiceIds` and latent `mapMultiCategorical` both use `multiChoiceBoundsOf` (→ `getEffectiveSelectionBounds` of `@openvaa/data`); 16 cases red on reverted source |
| 1d | election date / `con_` ids | DEFERRED (SC6) | see Deferred Items |
| 2 | `account-access` names the unset variable in its log | VERIFIED | `describeFailure` keeps `variable` only for `ERR_ENV_UNCONFIGURED` with a safe token; `requireSmtpEnv` + `configuredMailTransport()` run first in `linkIssueDeps`/`addressConfirmationDeps`. "Deno test" is met as vitest over the function modules plus `deno check` (CONTEXT D-07: no `deno test` runner in the repo). `names the unset variable of an environment error` red on reverted source |
| 3a | `ConstituencySelector` respects `sort_order` | VERIFIED | `byOrderThenName` in `utils/sorting.ts`, used by `Multi…` and `SingleGroup…ConstituencySelector`; `disableSorting` kept; sorting + selector tests |
| 3b | `Drawer` opens on mount only when `isOpen` | VERIFIED | `if (isOpen) containerRef?.openModal()`; 2 component cases red on reverted source |
| 3c | an unformattable override is logged at warn | VERIFIED | `overrides.ts` `log.warn` with key and error name/code (parse-error message only), never params; 3 cases red on reverted source |
| 3d | `getLinkText` / ICU `TYPE` enum | DEFERRED (SC6) | see Deferred Items |
| 4 | cold `/results` reproduced first; fixed with an E2E test if it crashes | VERIFIED | 252-04 reproduction: no crash cookie-less (8 attempts), crash with a live session whose access token expired (`cookies_set_after_response` from `setAll`, uncaught). Fix in `lib/supabase/server.ts` drops only SvelteKit's write-after-response errors (rethrows others), logs cookie names once. Unit cases (3) red on reverted source; E2E `a data request carrying an expired session leaves the server answering` red in `252-04-red` (2 unexpected), green in `252-final-2` |
| 5a | intro step list renders its count only when data is ready | VERIFIED | `<ol data-testid="voter-intro-steps">` gated on `voterCtx.dataRoot.elections.length > 0`; E2E red in `252-05-intro-red` (1 unexpected), green in `252-final-2`. Root cause of the stale context deriveds is not diagnosed and is filed (`deferred-items.md`, new pending todo) |
| 5b | a Continue press before hydration cannot spend the link | VERIFIED | `disabled={!hydrated}` set in `onMount`, plus a `<noscript>` submit and `noscript:hidden` (Tailwind 4.3.3 built-in variant). E2E early-press red at `252-05-confirm-red` (posts 1, expected 0); no-JS guard red with the `<noscript>` removed (`252-05-confirm-noscript-red`); both green in `252-final-2` |
| 6 | every bug checked against the parallel branches; overlapping todos deferred with a note | VERIFIED | CONTEXT D-01..D-03, D-15..D-19. Each of the four deferred todos has a dated `## Deferred by phase 252 (2026-12-14)` section naming `origin/feat/voter-production-readiness` (v2.20) and the files. Re-checked now: `git diff HEAD origin/feat/voter-production-readiness` is non-empty for `default.ts`, `e2e/base.ts`, `perm-question-video.ts`, `apps/frontend/package.json`, `yarn.lock`. No D-03 file is touched in the code range |

**Score:** 6/6 criteria verified. The SC1/SC3 items not delivered are exactly the four SC6 deferrals: election date, `con_` prefix, `getLinkText`, ICU `TYPE`.

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | election date in the past | after v2.20 restack | v2.20 changes 3 of the 28 template sites; value decision (Option A/B) still open |
| 2 | `con_` id collision | after v2.20 restack | `templates/default.ts` changed by v2.20 (`424d5744f`, `890145549`) |
| 3 | `getLinkText` public suffixes / IDNs | after v2.20 restack | needs `tldts`/`psl` in `apps/frontend/package.json` + `yarn.lock` |
| 4 | ICU `TYPE` enum | after v2.20 restack | needs `@formatjs/icu-messageformat-parser` in `apps/frontend/package.json` |

Also split off (not an SC item): the `DATABASE_URL` default in `apps/supabase/scripts/lint-schema.mjs` (v2.21 changes it), new pending todo `2026-12-13-lint-schema-silent-database-url-default`.

### Red-first check (re-run by the verifier)

The fix sources (`schema.ts`, `answers.ts`, `latent/project.ts`, `supabaseAdminClient.ts`, `sorting.ts`, `MultiConstituencySelector.svelte`, `Drawer.svelte`, `overrides.ts`, `server.ts`, `failureDetail.ts`) were checked out at `bbf217057` with the HEAD tests, then restored (`git status` clean afterwards):

| Suite | Result on reverted sources |
|---|---|
| dev-seed `template`, `emitters/answers`, `supabaseAdminClient` tests | 22 failed / 52 passed |
| frontend `Drawer`, `overrides`, `server`, `sorting` tests | 8 failed + sorting file fails import (`byOrderThenName`) |
| supabase `failureDetail` test | 1 failed |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|---|---|---|---|
| dev-seed unit | `yarn workspace @openvaa/dev-seed test:unit` | 82 files, 1360 passed | PASS |
| touched frontend unit | `vitest run` of the 6 touched test files | 50 passed | PASS |
| account-access + shared modules | `vitest run` `_shared/envConfig`, `_shared/failureDetail`, `account-access/` | 7 files, 483 passed | PASS |
| lint | `yarn lint:check` | exit 0 | PASS |

E2E and pgTAP not re-run (per instruction).

### Full E2E run `tests/e2e-runs/252-final-2` (inspected)

- `wrapper-exit` 0, no `VOID-host-suspend.txt`, `worktree-status.txt` empty, head `6b3445e76`.
- `results.json` stats: expected 1033, unexpected 0, flaky 0, skipped 0; every test has exactly one result.
- `git diff bc8eb002a 6b3445e76 -- ':!.planning'` and `git diff 6b3445e76 HEAD -- ':!.planning'` are both empty, so the run covers the current code.
- The four new titles are present and `expected`: two in `cold-entry-dataroot`, two in `invitation-landing`, matching the +2/+2 deltas against 251-final (1029) stated in 252-06-SUMMARY.
- `252-final` (red) is the executor's scratch-file incident and is not counted either way.

### Requirements Coverage

The phase works from roadmap success criteria and todos, not REQUIREMENTS IDs. Ten todos carry `resolves_phase: 252` in `.planning/todos/completed/`, one per delivered item above (the SUPABASE_URL todo closed for its SUPABASE_URL half).

### Anti-Patterns Found

No TBD/FIXME/XXX/TODO/HACK in any added line of the code range. Nothing found.

Info: three ESLint errors in `account-access` predate the phase (identical at `bbf217057`) and `lint:check` does not lint the functions tree. Filed as a pending todo by 252-06; not a phase-252 regression.

### Human Verification Required

None. The two browser behaviours (early press, no-JS submit) are covered by E2E cases that were red first.

### Gaps Summary

No gaps. Four SC1/SC3 items are deferred under SC6 with notes that name v2.20 and the overlapping files. Two follow-ups were left open and are filed, not hidden: the undiagnosed stale `constituenciesSelectable`/`electionsSelectable` after a document load (the intro gate works around it; `VoterNav` reads them with no gate), and the expired-session refresh that is dropped after the response (`needs_decision`).

---

_Verified: 2026-12-14_
_Verifier: Claude (gsd-verifier)_
