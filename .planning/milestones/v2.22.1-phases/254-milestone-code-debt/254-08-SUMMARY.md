---
phase: 254-milestone-code-debt
plan: 08
subsystem: frontend
tags: [links, public-suffix, idn, tldts, punycode, i18n, icu, dependencies, bundle]
requires:
  - phase: 254-07
    provides: the running E2E expectation (1034 tests, 139 projects, deltas 0)
provides:
  - getLinkText with public suffixes (private ones included), Unicode IDN labels and trailing-dot handling, lazy-loaded where a link list renders
  - the override formatter's ICU type sets spelled with the parser's TYPE enum
affects: [254-13, v2.20 restack]
tech-stack:
  added: [tldts 7.4.15 (direct), punycode 2.3.1 (direct), "@formatjs/icu-messageformat-parser 3.5.23 (direct)"]
  patterns: [a heavy dependency kept apart in its own module and imported dynamically in an `{#await}` block]
key-files:
  created:
    - apps/frontend/src/lib/utils/linkText.ts
    - apps/frontend/src/lib/utils/linkText.test.ts
    - apps/frontend/src/lib/types/punycode.d.ts
  modified:
    - apps/frontend/package.json
    - yarn.lock
    - apps/frontend/src/lib/utils/links.ts
    - apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte
    - apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte.test.ts
    - apps/frontend/src/lib/i18n/overrides.ts
    - apps/frontend/src/lib/i18n/tests/overrides.test.ts
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/infoAnswer/InfoAnswer/+page.md
    - .planning/todos/pending/2026-11-28-getlinktext-public-suffix-and-idn.md
    - .planning/todos/pending/2026-11-29-icu-element-types-magic-numbers.md
key-decisions:
  - "getLinkText counts private suffixes (allowPrivateDomains: true): user.github.io reads as User"
  - "getLinkText is lazy-loaded: the eager import added 112.6 kB gzip to 25 route closures (voter results among them), over the plan's 50 kB bar; it now lives in linkText.ts, which InfoAnswer imports dynamically, so no route's static closure holds the public suffix list and a link list renders after the import resolves (not in SSR)"
  - "An IP host gives undefined, like localhost and a bare suffix (the old heuristic gave its third octet)"
requirements-completed: [SC-3]
metrics:
  started: 2026-12-14
  completed: 2026-12-14
---

# Phase 254 Plan 08: getLinkText via tldts and punycode, ICU TYPE enum Summary

**`getLinkText` now reads a link's registrable label through `tldts` (private suffixes included), shows IDNs in Unicode through `punycode`, and ignores a trailing dot: `sub.domain.co.uk` gives `Domain`, `user.github.io` gives `User`, `xn--mnchen-3ya.de` gives `München`. The eager import cost 112.6 kB gzip in 25 route closures, so `getLinkText` moved to `linkText.ts`, which `InfoAnswer` loads dynamically. No route's static closure holds the list now. The override formatter spells its ICU type sets with the parser's `TYPE` enum. All three dependencies merge into their existing lock keys. Every new test was red first. `254-08-perm-closed-project` is 1034/1034 in 139 projects, with zero deltas and no title changes.**

## Tasks

| Task | Name | Commits |
|------|------|---------|
| 1 | getLinkText through a public-suffix parser | `19c66f457` (red), `2e3dca165` (green), `ceb691e25` (lazy load), `39228a239` (generated docs page) |
| 2 | the ICU TYPE enum in the override formatter | `a2ef4337f` (red), `b9db41a11` (green) |
| - | todo resolution notes | `01039045b` |
| 3 | targeted run | `254-08-perm-closed-project` (no commit) |

## Red, then green

- `links.test.ts` (now `linkText.test.ts`): on the old heuristic, 6 of 8 cases failed (`Co`, `Github`, `Xn--mnchen-3ya`, `Com`, `xn--mnc…`, and `0` for an IP host). After the fix, 8 of 8 pass. `InfoAnswer.svelte.test.ts` passed unchanged after the green commit.
- Lazy load: the three link-list cases of `InfoAnswer.svelte.test.ts` failed (no anchors rendered synchronously). Their link-list cases now await the component's import through a `renderLinks` helper, and the event-handler case also asserts that both anchors render, so it cannot pass on an empty render. 17 of 17 pass.
- `overrides.test.ts` pin: red because the sets were not exported (`expected undefined to deeply equal Set{ 1, 2, 3, 4, 5, 6 }`), then green. The 22 existing cases and `wrapper.test.ts` pass unchanged.
- Frontend unit suite: 459 files passed and 1 skipped; 12251 tests passed and 33 skipped. `check` reports 0 errors and 0 warnings, and `yarn lint:check`, `yarn format:check` and `yarn build` pass.

## Dependencies (D-14: v2.20 also changes these two files)

`apps/frontend/package.json` `dependencies` gained three lines, kept in alphabetical order:

```
    "@formatjs/icu-messageformat-parser": "3.5.23",
    "punycode": "^2.3.1",
    "tldts": "^7.0.5",
```

`yarn.lock` gained only these three lines, all in the `@openvaa/frontend@workspace:apps/frontend` entry's `dependencies`:

```
    "@formatjs/icu-messageformat-parser": "npm:3.5.23"
    punycode: "npm:^2.3.1"
    tldts: "npm:^7.0.5"
```

Each package still has one lock entry: `"tldts@npm:^7.0.5"` resolves to 7.4.15, `"punycode@npm:^2.1.0, punycode@npm:^2.3.1"` to 2.3.1, and `"@formatjs/icu-messageformat-parser@npm:3.5.23"` to 3.5.23. `yarn dedupe --check` reports that no packages can be deduped, and a repeat `yarn install` changes nothing. The install's peer-dependency warnings (`playwright-core` for `@axe-core/playwright`) were already there.

`punycode` is imported as `punycode/punycode.js`, a CommonJS file, with a default import. Its types are declared in `src/lib/types/punycode.d.ts`. The SSR output imports `"punycode/punycode.js"` and `"tldts"`. Both load under `node --throw-deprecation`, and the run's `devserver.log` holds no deprecation or `punycode` line.

## Bundle (client JS+CSS of `apps/frontend/build/client`, `gzip -9`)

| Build | Total raw | Total gzip | Chunk holding `links.ts` | Parser chunk | Route nodes whose static closure holds the parser |
|-------|-----------|------------|--------------------------|--------------|------------------------------------------|
| before (`f431e8d7a`) | 2,603,587 | 798,058 | 518 / 361 | - | - |
| eager (`2e3dca165`) | 2,868,932 (+265,345) | 910,636 (+112,578) | 265,863 / 112,888 (links.ts, tldts and punycode together) | same chunk | 25 of 204: voter results, the contestant protected layout and pages, admin pages, login, register and password reset (every `Input` user through `checkUrl`) |
| lazy (`ceb691e25`) | 2,869,602 (+266,015) | 910,980 (+112,922) | 296 / 242 | 265,585 / 112,736, dynamic | 0 of 204 |

The eager delta was over the plan's 50 kB gzip bar. The cheaper options were compared by these numbers:
- `tldts-icann` would add a new lock entry resolved from the registry, which this plan's must-have forbids, and it drops private suffixes.
- A lazy import keeps the locked packages and takes the list out of every route's initial load.

The lazy import was chosen. Its cost: a link list renders after the import resolves, so it is absent from the SSR HTML. No seeded E2E data has a `linkList` answer.

## E2E (D-15, D-16, D-16a)

**Mapping:**
- `getLinkText` serves only `InfoAnswer`'s link-list branch. No template or spec seeds or reads a `linkList` answer, and the seeded `link` question renders `question.shortName`, not a link text, so no spec pins a link text. The bundle change touches every route that imports `links.ts`.
- Override-formatted texts appear in the perm templates (`perm/shared.ts`, `perm-access-disable`, `perm-per-app-notifications`), the default and minimal templates, and `candidate-mail.spec.ts`.
- `perm-closed-project` pulls the whole default chain (139 projects), so one run covers them all.

| Run | Exit | Void | Total | Passed | Failed | Flaky | Skipped | Did not run | Duration |
|-----|------|------|-------|--------|--------|-------|---------|-------------|----------|
| `tests/e2e-runs/254-08-perm-closed-project` | 0 | no | 1034 | 1034 | 0 | 0 | 0 | 0 | 53.0 min wall (2026-12-14T23:20:11Z to 2026-12-15T00:13:09Z), restore ok; head `b9db41a11` |

The plan's D-16a verify loop printed VERIFY-OK. The run's head `b9db41a11` is the last code commit. The two commits after it change only a todo and the docs site's generated page, which the frontend does not serve.

**Deltas against `253-final` plus the zero deltas of 254-01 to 254-07:**
- 139 projects in each run, and every project's total is equal: **delta 0**.
- Test identities (project, file, suite path, title) from `results.json`: 1034 in each run, and the sorted lists are equal. **No title pins changed.**
- The running expectation stays at 1034 tests in 139 projects.

## Files shared with other branches (D-14, the restack checklist)

Measured with `git diff --name-only origin/akita-ship-wip...origin/<branch>`. v2.21 and `feat/multi-tenant-foundations` share none of this plan's files. v2.20 (`feat/voter-production-readiness`) shares five:
- `apps/frontend/package.json` and `yarn.lock`: re-add the three lines above, then rerun `yarn install` and `yarn dedupe --check`.
- `InfoAnswer.svelte` and `InfoAnswer.svelte.test.ts`: the `{#await import('#lib/utils/linkText.ts')}` block, `formatLinkListItem`'s second parameter, and the tests' `renderLinks` helper.
- InfoAnswer's generated docs page: regenerate it from the merged docstring.

## Deviations from Plan

**1. [Plan's bundle rule] getLinkText moved to `linkText.ts` and is loaded lazily**
- **Found during:** Task 1, bundle measurement. The eager delta was +112.6 kB gzip, over the 50 kB bar. Recorded and chosen by the numbers above, as the plan directs.
- **Effect:**
  - `links.ts` keeps `checkUrl` alone and does not import `tldts`, which departs from the plan's `key_links` entry.
  - `links.test.ts` was renamed to `linkText.test.ts`.
  - `InfoAnswer.svelte` and its test changed beyond "unchanged", and InfoAnswer's generated docs page was regenerated.
- **Commits:** `ceb691e25`, `39228a239`.

**2. [Decision] An IP host gives `undefined`**
- `tldts` gives no domain for an IP host. Before, `https://192.168.0.1` gave `0`. Now such a link renders nothing, as `localhost` already did. This is tested.

No Rule 4 decision was needed, and there were no auth gates or package-legitimacy checkpoints: all three packages were already locked and VERIFIED in RESEARCH.

## Known Stubs

None.

## Threat model

- T-254-17 is accepted as planned: the Unicode label is link text only, and the `href` stays the checked URL.
- T-254-18 and T-254-SC are mitigated: the descriptors merge into the existing keys, each package has one lock entry (asserted), and dedupe is clean.

No new surface.

## Self-Check: PASSED
