---
phase: 207-portrait-caching-and-election-scale-load
plan: 02
subsystem: e2e
tags: [PERF-04, e2e, cdp, browser-cache, storage, render-endpoint]
requires:
  - "207-01: parseStoredImage's thumbnail rendition, STORED_IMAGE_CACHE_CONTROL in dev-seed uploads, Avatar's thumbnail format"
  - "local Storage image transformation (config.toml [storage.image_transformation] enabled = true, imgproxy container)"
provides:
  - "voter-portrait-cache leaf project: results portraits are render-endpoint renditions (200, image/*, max-age=31536000, < 20 kB) and a second load takes every one from the browser cache"
  - "covering run of plans 01, 03, 04 and 05: perm-closed-project closure 1017/1017"
affects: [207-07, 207-08, 207-09]
tech-stack:
  added: []
  patterns:
    - "CDP Network log (newCDPSession + Network.enable) in a fresh browser context made from the walked page's storageState, to read cache hits from an empty start; no page/context route, which would bypass the HTTP cache"
key-files:
  created:
    - tests/tests/specs/voter/voter-portrait-cache.spec.ts
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-02-runs.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-02-red.sh
  modified:
    - tests/playwright.config.ts
decisions:
  - "207-02: both loads run in a new browser context made from the walked page's storageState, so load 1 starts with empty caches (Network.clearBrowserCache on the walked context did not reliably empty them); each rendition URL must be fetched from the network once in load 1"
  - "207-02: a cache hit is fromDiskCache on the response or a requestServedFromCache event (the CDP Response type has no fromMemoryCache field)"
metrics:
  duration: "about 90 min (58.7 min of it the covering run)"
  completed: 2026-12-06
  tasks: 2
  files: 4
---

# Phase 207 Plan 02: Browser-cache proof of the portrait renditions, and the covering run Summary

A new leaf project `voter-portrait-cache` proves PERF-04's local half (D-81) in Chromium: on the base dataset's results page, every portrait of a cold load is a `/storage/v1/render/image/public/` rendition answered 200 from the network with an `image/*` type, `max-age=31536000` and fewer than 20,000 encoded bytes, and a second navigation to the page takes every portrait from the browser cache. It is red with plan 01's URL builder reverted and green with it, and the covering `perm-closed-project` run (the whole default suite) is 1017/1017 over plans 01, 03, 04 and 05.

## Tasks

| Task | Commit | What |
|---|---|---|
| 1 | `b5c0b5968` | `voter-portrait-cache.spec.ts` (CDP network log over two loads, hard assertions only, no route) and its project block after `voter-results-redraw`, plus a `PERM_CHAIN_ANCHOR` entry with its reason paragraph. Red run `207-02-red`. |
| 2 | `92d01520d`, `0b836ad18`, `dfd825a73` | Green run `207-02-voter-portrait-cache`, covering run `207-02-perm-closed-project`, `evidence/207-02-runs.md` and the red script under `evidence/`; a docblock wording fix; then the fix of a flake the next run showed (below): both loads in a fresh context. Red again (`207-02-red-2`), then green three times (`207-02-trial-1..3`). |

## Local image transformation

No change was needed: `config.toml` already enables `[storage.image_transformation]`, the `supabase_imgproxy_openvaa-local` container was running, and a curl of a dev-seed portrait's render URL answered `200 image/webp 1912 bytes, cache-control: max-age=31536000, immutable` (the original: `image/jpeg 551498 bytes`). The spec does not rely on the image appearing: it asserts the render URL, status 200 and a network fetch, so a stack without imgproxy, where Avatar silently falls back to the original, fails at the `/object/public/` assertion. No entry in `207-OPERATOR-DECISIONS.md`.

## Runs

| Run | Head | Exit | Result |
|---|---|---|---|
| `tests/e2e-runs/207-02-red` (`storageUrl.ts` reverse-applied over `ba3b0cd60^..HEAD`) | `b5c0b5968` | 1, non-void, restore ok | 2 passed, 1 failed: `voter-portrait-cache` |
| `tests/e2e-runs/207-02-voter-portrait-cache` | `b5c0b5968` | 0, non-void, restore ok | 3/3 |
| `tests/e2e-runs/207-02-perm-closed-project` | `b5c0b5968` | 0, non-void, restore ok | 1017/1017, 0 failed/flaky/skipped/did not run, 58.7 min |
| `tests/e2e-runs/207-02-voter-portrait-cache-2` | `0b836ad18` | 1, non-void, restore ok | 2 passed, 1 failed: `rendition came from the cleared cache` (the flake) |
| `tests/e2e-runs/207-02-red-2` (same red script) | `dfd825a73` | 1, non-void, restore ok | 2 passed, 1 failed: `the first load fetched original portraits instead of renditions` |
| `tests/e2e-runs/207-02-trial-1`, `-2`, `-3` | `dfd825a73` | 0, non-void, restore ok | 3/3 each |

The covering run's verdict stands for every other project: `0b836ad18` and `dfd825a73` change only `voter-portrait-cache.spec.ts`, which no other project collects.

Red failure, quoted:

```
Error: the first load fetched original portraits instead of renditions
- Array []
+ Array [
+   "http://127.0.0.1:54321/storage/v1/object/public/public-assets/00000000-0000-0000-0000-0000000000e2/candidates/45ca4188-0189-4d1f-b256-ebfdea2915a3/42f2bf3d-6332-4e3f-abc0-facf8cc486e5.jpg",
    … 15 originals
  at voter-portrait-cache.spec.ts:117
```

After the red script `git status --porcelain -- apps packages tests` printed nothing.

Diff-stats of the served plans against their last code commits (01 `d0ebba6d7`, 03 `858b527a7` over `contexts/contestant` and `answerAutosave.svelte.ts`, 04 `499f26b84`, 05 `aeea328b3`): all empty.

## Deltas against `209-full-2` (973)

- This plan: `voter-portrait-cache` 0 → 1 (+1); every other project +0.
- With phase 206 (`contestant-entry-phone` +39, `contestant-identity-provider` +4): 1017. `_probes` is 0 in both runs.
- Title diff of the covering run against `209-full-2`: 0 removed; 44 added (39 `contestant-entry-phone`, 4 `contestant-identity-provider`, 1 `voter-portrait-cache › voter-portrait-cache › results portraits are renditions served from the browser cache on a second load`).
- Listed projects at baseline: `voter-results-redraw` 5, `voter-journey` 2, `voter-dark-mode` 1, `voter-nominations` 1, `cold-entry-dataroot` 3, `storage-cleanup` 3, `admin-contestants` 46, `perm-organization-editing` 47, `perm-candidate-editing` 36, `contestant-journey` 3, `perm-closed-project` 22, `admin-account-flows` 25 (`:161` did not recur).

## Checks

- `yarn typecheck:tests` exit 0; `npx eslint` on the spec exit 0; Prettier clean.
- `TURBO_ENV_MODE=loose yarn lint:check` exit 0 (includes `assert:comment-hygiene`).
- `yarn assert:e2e-coverage-tags` exit 0 (1017 tests in the default run).
- `grep -c newCDPSession` on the spec 1; `grep -cE "page\.route|context\.route|expect\.soft"` on it 0.
- `grep -c voter-portrait-cache tests/playwright.config.ts` 5.

## Deviations from Plan

1. **[Rule 1 - Bug] Load 1 in a fresh context (flake found and fixed).** The fixture's walk has already fetched the portraits, so a reload of the walked page would be served from cache and the size and status checks would be about cache entries. The first version cleared the cache with `Network.clearBrowserCache` before the reload; it passed in `207-02-voter-portrait-cache` and the covering run, then failed in `207-02-voter-portrait-cache-2`: the trace shows 8 of the 13 renditions served from cache (transfer size 0) right after the clear. Root cause in the test's premise, not the product. Fix `dfd825a73`: both loads run in a new browser context made with the walked page's `storageState()` (the answers live in localStorage), whose caches start empty; each rendition URL must have one network fetch in load 1 and every network fetch is checked for 200, `image/*`, the one-year header and the size. Re-proven red (`207-02-red-2`) and green three times. No retry and no timeout change.
2. **[Rule 3 - Blocking] No `fromMemoryCache`.** The CDP `Network.Response` type in Playwright's protocol typings has no `fromMemoryCache`; a memory-cache hit is reported by `Network.requestServedFromCache`, which the spec records. The spec checks `fromDiskCache || requestServedFromCache`.
3. **Image wait through `getByRole('img')`.** The project's lint forbids raw `.locator()`; the first-image wait uses `getByRole('img')`, and the all-images-complete poll reads the list node's `img` elements inside `evaluate`.
4. **Red script also kept in `evidence/`.** `tests/e2e-runs/` is gitignored, so `207-02-red.sh` is committed as `evidence/207-02-red.sh` as well, as phase 206 did.
5. **Load-2 assertion shape.** Besides "no load-2 portrait from the network" and "load 2 requested at least one portrait", the spec asserts load 2 requested at least one of load 1's rendition URLs, so the cache-hit claim is about the same objects.

## Operator decisions

None; no entry in `207-OPERATOR-DECISIONS.md`.

## Notes for later plans

- **207-08/09:** PERF-04 is left unchecked in REQUIREMENTS.md: the hosted half (Terraform apply, header and egress measurement on staging) is still to come. The local proof is this project. On staging, existing `smoke_` portraits keep `max-age=3600` (no backfill, 207-01).
- **207-07:** the local render endpoint is live (imgproxy), so a local k6 journey fetching renditions measures real transformation cost, not a fallback.
- **Phase-end full run:** reference 1017 (973 + 43 from 206 + 1 here). The covering run here was already the whole default suite (1017/1017 at `b5c0b5968`).
- `voter-portrait-cache` is in `PERM_CHAIN_ANCHOR`; a later edit that moves it out must keep it ahead of the head perm setup's `test-` pre-clear.

## Known Stubs

None.

## Self-Check: PASSED

- Files: `tests/tests/specs/voter/voter-portrait-cache.spec.ts`, `evidence/207-02-runs.md`, `evidence/207-02-red.sh` present; `tests/playwright.config.ts` carries the project.
- Commits: `b5c0b5968`, `92d01520d` in `git log`.
- Commits `0b836ad18`, `dfd825a73` in `git log`.
- Run dirs: `tests/e2e-runs/207-02-red` (exit 1), `207-02-voter-portrait-cache` (exit 0), `207-02-perm-closed-project` (exit 0), `207-02-voter-portrait-cache-2` (exit 1, the flake), `207-02-red-2` (exit 1), `207-02-trial-1..3` (exit 0), none void.
