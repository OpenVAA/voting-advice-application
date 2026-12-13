---
phase: 202-finnish-default-locale-from-one-source
plan: 05
subsystem: frontend-i18n
tags: [paraglide, overlay, evidence]
requires: ["202-02", "202-04"]
provides:
  - "evidence/202-05-finnish-build.md (fi overlay build check; browser run deferred)"
  - "evidence/202-05-column-walk.md (RPC follows the column; served walk deferred)"
affects: [202-06]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/202-finnish-default-locale-from-one-source/evidence/202-05-finnish-build.md
    - .planning/workstreams/contestant-production/phases/202-finnish-default-locale-from-one-source/evidence/202-05-column-walk.md
  modified: []
decisions:
  - "D-202-12: the Finnish proof is the unchanged voter-locale-prefix spec against an overlay build (deferred to the orchestrator)"
  - "D-202-13: the live walk runs yarn dev on the default project and waits out the 60 s memo (deferred)"
  - "D-202-19: the walk's follower is the adapters' fallback through a temporary election (deferred)"
metrics:
  completed: 2026-12-02
  tasks: 2
---

# Phase 202 Plan 05: Finnish-default build and column walk Summary

The `fi` overlay builds into a Paraglide project whose `baseLocale` is `"fi"` (generated `.instance/project.inlang/settings.json` and compiled `runtime.js`), the phase's server i18n unit tests pass on that runtime, and `public.project_default_locale` follows `projects.default_locale` `en → fi → sv` for anon and authenticated on a database reset to this tree; everything was restored. The browser run and the served column walk need a served app and are deferred.

**Status: complete** (browser run made: `tests/e2e-runs/waveB-202-05-fi` 3/3; the served column walk was not made and is carried to Phase 206/207). No source change.

## Commits

| Task | Commit |
|---|---|
| 1 | `69317e121` docs(202-05): Finnish-default build check, browser run deferred |
| 2 | `019aa94c4` docs(202-05): column walk through the RPC, served walk deferred |

## Fast verification (both in `flock -o "$HOME/.openvaa-e2e-v2.lock"`)

- Overlay window 2026-12-02T00:47:06Z – 00:47:44Z: app-shared build rc 0 with `fi` default; `paraglide:compile` rc 0; `"baseLocale": "fi"`; runtime `baseLocale = "fi"`; 31/31 unit tests (`basePrefixRedirect`, `projectDefaultLocale`, `.follow`) on the `fi` runtime.
- Restore: overlay and `.instance` gone, app-shared rebuilt (`en` default), runtime `baseLocale = "en"` (count 1), `git status --porcelain` empty.
- DB: applied `00008` was another branch's (function absent) → `yarn db:reset` rc 0 in the lock, lists then equal; RPC answers `fi`, `sv` after each update, NULL for a missing project; column restored to `en`.

## Deferred E2E / served walk (orchestrator, merged tree)

**Task 1's browser run made on the merged wave B tree (2026-12-02, HEAD `5eeccd496`), see `evidence/202-05-finnish-build.md`:** `tests/e2e-runs/waveB-202-05-fi` with the `fi` overlay, 3/3 passed, `"baseLocale": "fi"` captured during the run, one disagreement line naming `en` and `fi`; overlay undone, app-shared rebuilt to `en`, tree clean. Task 2's served walk was not part of this record.

1. Task 1: overlay + `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/202-05-fi --no-db-reset --no-watch --project voter-locale-prefix` in one locked shell with the restoring trap; expect 3/3, `"baseLocale": "fi"` captured during the run, ≥ 1 `but this build's base locale is` line naming `"en"` and `"fi"`. Not a new spec (no red needed); delta 0.
2. Task 2: the `yarn dev` walk on the default project with the overlay: `lang` fi/sv/en at `/`, `/sv/`, `/en/`; 307 `/fi/privacy?q=1` → `/privacy?q=1`; served `defaultLocale` `en → fi → sv` within 65 s each; disagreement lines for `en`/`fi` and `sv`/`fi`, none while `fi`; `/en/` serving `Kokeiluvaali FI` then `Provval SV` from a temporary election; full restore. Steps in `evidence/202-05-column-walk.md`.

## Deviations from Plan

- **[Wave-B rules]** Both browser/served halves deferred; done instead: the build half via `paraglide:compile` (same `PARAGLIDE_OPTIONS` the Vite plugin uses) and the database half of the walk through the RPC.
- The locked shell used `yarn db:reset` (rule 5) instead of `openvaa-stack-up`.

## Self-Check: PASSED
