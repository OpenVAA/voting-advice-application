---
phase: 202-finnish-default-locale-from-one-source
plan: 02
subsystem: frontend-i18n
tags: [paraglide, hooks, redirect, e2e]
requires: []
provides:
  - "basePrefixRedirectTarget / basePrefixRedirectHandle ($lib/server/i18n/basePrefixRedirect)"
  - "E2E LEAF project voter-locale-prefix (3 tests, base-agnostic)"
affects: [202-04, 202-05, 202-06]
tech-stack:
  added: []
  patterns: ["pure redirect decision + thin SvelteKit handle placed after inFlightHandle"]
key-files:
  created:
    - apps/frontend/src/lib/server/i18n/basePrefixRedirect.ts
    - apps/frontend/src/lib/server/i18n/basePrefixRedirect.test.ts
    - tests/tests/specs/voter/voter-locale-prefix.spec.ts
  modified:
    - apps/frontend/src/hooks.server.ts
    - tests/playwright.config.ts
    - tests/tests/specs/voter/voter-prefs-tracking.spec.ts
    - tests/tests/specs/contestant/contestant-entry-scan.spec.ts
    - tests/tests/specs/a11y/contestant-a11y.spec.ts
    - tests/tests/utils/entryAxeScan.ts
    - apps/docs/src/routes/(content)/developers-guide/localization/locale-resolution/+page.md
    - instance/README.md
decisions:
  - "D-202-04: 307, GET/HEAD only"
  - "D-202-05: same rule for every base; upstream /en/... now 307s to /..."
  - "D-202-06: new LEAF project voter-locale-prefix, in PERM_CHAIN_ANCHOR after green"
  - "D-202-15: red order A (prefs-tracking) before step 1b, then B/C/D"
metrics:
  completed: 2026-12-01
  tasks: 3
---

# Phase 202 Plan 02: Base-locale prefix redirect Summary

A GET/HEAD request for `/<base>` or `/<base>/…` now answers 307 to the same path without that segment (query kept, leading slashes collapsed so no protocol-relative target), with the base read from Paraglide's runtime; a base-agnostic E2E project `voter-locale-prefix` pins the URL routing, and the three settled-`/en/…` assertions now expect the unprefixed address.

**Status: complete** (deferred E2E made on the merged wave B tree: `tests/e2e-runs/waveB-final-full` (872/872, exit 0, no void marker)).

## Commits

| Step | Commit |
|---|---|
| 1a (red window opens) | `106762b61` test(202-02): add failing tests for the base-locale prefix redirect |
| 1b | `b0a161d79` test(202-02): entry scans expect the confirm page at its unprefixed address |
| 2 (red window closes) | `0f2bb631f` feat(202-02): redirect a request for the base locale's prefix to the unprefixed address |
| 3 (last code commit) | `cd7c79ae2` test(202-02): order voter-locale-prefix before the perm chain |

## Fast verification

- Unit: `basePrefixRedirect.test.ts` red (module absent) → green 20/20; frontend suite 352 files / 9833 tests passed.
- `TURBO_ENV_MODE=loose yarn lint:check` exit 0 (incl. `typecheck:tests`, `typecheck`, all `assert:*`).
- `yarn format:check`: only a pre-existing warning in `developers-guide/quick-start/+page.md` (untouched).
- Config loaded with `tsx` (no Playwright run): `perm-closed-project`'s closure contains the four affected projects.

## Deferred E2E

**Made on the merged wave B tree (2026-12-02, HEAD `5eeccd496`), see `evidence/202-02-e2e.md`:** with the redirect's wiring of `0f2bb631f` removed in the working tree, red B `voter-locale-prefix` failed test 3 only, red C `contestant-entry-scan` and red D `contestant-a11y-scan` failed only the `auth-confirm` entry and its dark-mode twin (received `/en/auth/confirm`); red A not made, since `voter-prefs-tracking` pulls in the perm chain (operator ruling § 5). Green on HEAD: 3, 45 and 41 passed. Covering run: `tests/e2e-runs/waveB-201fix-perm-closed-2` (872/872).

See `evidence/202-02-e2e.md`. Reds A (`voter-prefs-tracking`, on `106762b61`), B (`voter-locale-prefix`), C (`contestant-entry-scan`), D (`contestant-a11y-scan`) on the pre-redirect tree; covering green run `--project perm-closed-project` (`tests/e2e-runs/202-02-covering`). Deltas vs `196-full`: `voter-locale-prefix` +3, others +0. Title pins: the three `locale routing › …` titles in the evidence.

## Deviations from Plan

- **[Rule 3] `locale-routes/+page.md` does not exist** in this tree; the redirect is documented in `locale-resolution/+page.md` (url bullet and a third hook bullet) and `instance/README.md`. `supported-locales/+page.md` already describes the overlay's default at `/` and needed no correction.
- **[Rule 1 - lint] Handle as function declaration** (`func-style`), typed `Parameters<Handle>[0]` → `ReturnType<Handle>`; the spec reads `document.documentElement.lang` via `expect.poll` (house precedent, `contestantNominationsPage.fixture.ts`) instead of a raw `html` locator, and takes its redirect cases from a module-level table (`no-conditional-in-test`). Folded into the Task 2 commit.
- The `--list` check of A4 was made by loading the config with `tsx` and walking dependencies, because the wave-B rules forbid running Playwright here.
- Test 3 also checks the 307 hop for `/` (the plan names the voter route and `/contestant/login`); stricter, same intent.
- `addressLocale` had no remaining user and was removed from `entryAxeScan.ts` with its doc line, as the plan directs.

## No further `/en/` assertions

The re-grep found only the three known assertions (details in evidence).

## Note for later work (not changed here)

`passwordLoginAction.ts` l.~65 builds `/${locals.currentLocale}/${redirectTo}`, so a base-locale login now takes one extra 307 hop; `contestantLoginPage.fixture.ts` l.~363 accepts both forms; building the target with `buildRoute` would remove the hop.

## Self-Check: PASSED
