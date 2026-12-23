---
phase: 271-downstream-contract-and-seams
plan: 07
subsystem: project-resolution, admin-app
tags: [central-host, landing, wr-08, in-02, in-03, in-04, in-05]
requires:
  - the named-project handle and its reads (265)
  - safeRedirectTarget (lib/routes/loginRedirectTarget.ts)
provides:
  - "landingPath(pathname, search, projectId): the same page of the landing project, deep link and search kept when safe"
  - "firstAcceptedProject: archived projects last"
  - "lib/server/http/refuse.ts and lib/server/http/withSignal.ts, one copy each, with tests"
  - "listCallerProjects({ locals })"
affects: [271-08, 271-09, 271-11, 271-12]
tech-stack:
  added: []
  patterns:
    - "a kept landing path is validated by reading it as `admin/<rest><search>` through safeRedirectTarget"
key-files:
  created:
    - apps/frontend/src/lib/server/http/refuse.ts (+test)
    - apps/frontend/src/lib/server/http/withSignal.ts (+test)
  modified:
    - apps/frontend/src/lib/server/project/namedProjectHandle.ts (+test)
    - apps/frontend/src/lib/server/project/namedProjectGrants.ts
    - apps/frontend/src/lib/server/project/projectResolutionHandle.ts
    - apps/frontend/src/lib/server/project/hostProjectMemo.ts
    - apps/frontend/src/lib/server/analytics/projectAnalytics.ts
    - apps/frontend/src/lib/api/adminWriter.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/+layout.server.ts (+test)
decisions:
  - "The kept rest and search are validated together as `admin/<rest><search>` with safeRedirectTarget, so the first segment is never empty and one rule covers `//`, `\\`, schemes and `.` segments. Anything it refuses drops both rest and search, and the target is the project home"
  - "A rest or search outside safeRedirectTarget's character set (a `.` in a segment, `+` or `:` in the query) is dropped too: fail safe, and the same rule the login actions apply"
  - "With no `admin` segment in the pathname nothing is kept (only the home is answered), as before"
  - "withSignal keeps the projectAnalytics form (an undefined signal answers the base fetch itself); the host memo always passes a signal"
  - "projectChoicesFor takes `locals` directly rather than a `{ fetch, locals }` source"
metrics:
  completed: 2026-12-18
  tasks: 2
  files: 15
---

# Phase 271 Plan 07: Central-host landing and resolution clean-ups Summary

**Status: Pending operator review.**

On a deployment host in host mode, a signed-in projectless Admin request now lands on the same page of its project. `/admin/ext/overview?x=1` goes to `/admin/<id>/ext/overview?x=1`, and `/fi/admin/questions` goes to `/fi/admin/<id>/questions`. The kept part is validated with the app's existing same-origin rule, `safeRedirectTarget`. A rest such as `//evil.example`, `..%2F..`, `%5C%5C…` or `https:/…`, or a search the rule refuses, drops both rest and search, and the landing is the project home. The landing project is the first admitted project by name and then id, archived projects last. An archived project is chosen only when no other project is admitted.

The duplicated helpers now exist once each, under `lib/server/http/`. `refuse` is imported by both handles. `withSignal` is imported by the host memo and the analytics memo. `listCallerProjects` takes `{ locals }` only, and both callers pass only that. The host memo's module doc now says that a host turned unverified or archived stops being served "within 60 s of the next successful read".

## Tasks

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | The landing keeps the deep link and prefers a live project | `1e46068c9` | `namedProjectHandle.ts` (+test) |
| 2 | One copy of each helper; the narrowed signature; the memo's doc | `4260b3691` | `lib/server/http/{refuse,withSignal}.ts` (+tests); `namedProjectHandle.ts`, `projectResolutionHandle.ts`, `hostProjectMemo.ts`, `projectAnalytics.ts`, `namedProjectGrants.ts`, `adminWriter.ts`, protected `+layout.server.ts` (+test) |

## Red first

- **`namedProjectHandle.test.ts`:** 25 cases were red before the change (all 20 `landingPath` cases, because of the new three-argument call; the deep-link, archived-preference and archived-fallback handle cases; and the two redirect cases whose expected location now keeps `/questions`). Then 42/42 green.
  - `landingPath` table: `/admin`, `/admin/`, `/admin/questions/new`, `/admin/ext/overview?x=1`, `/admin/ext/people/a/b`, `/admin?created=1`, `/fi/admin/questions`, `/fi/admin`. The unsafe rests are `//evil.example`, `..%2F..`, `../x`, `%5C%5Cevil.example`, `https:/evil.example`, and a search of `?next=//evil.example`. The prefix cases (`//evil.example/admin`, `/x/admin`, `/fi/x/admin`, `/%2F%2Fevil.example/admin`) and the no-`admin` cases are unchanged except for the new argument.
  - The existing case `/admin/questions/new` → `/admin/<id>` now expects `/admin/<id>/questions/new`. That change is the point of WR-08.
  - The loop case reads the project from the location's third segment, because the location now ends in `/questions`.
- **`refuse.test.ts`** and **`withSignal.test.ts`:** red (`Cannot find module './refuse'` / `'./withSignal'`), then 2 + 3 green. `withSignal` was checked for: the bound signal passed when the request has none; abort by either the bound signal or the request's own; and the base `fetch` returned unchanged, with no init, when the signal is undefined.
- **`layout.server.test.ts`:** a new assertion checks that `listCallerProjects` is called with exactly `{ locals }`. It was red against the HEAD layout (which passed `{ fetch, locals }`), then 28/28 green.

## Planted controls (each seen red, then reverted from a byte copy)

| Plant | Result |
|---|---|
| `landingPath` returns the old two-segment home (`return home;` before the rest is read) | 10 red, including `/admin/ext/overview?x=1`, `/admin/ext/people/a/b`, `/fi/admin/questions` and the handle's "keeps the requested page and search string" |
| `firstAcceptedProject` without the archived key (`0 \|\|`) | 1 red: "prefers a project that is not archived" |

## Gates

- `cd apps/frontend && yarn vitest run src/lib/server/project`: 113/113. `src/lib/server` plus the protected layout test: 55 files, 1187/1187.
- `yarn typecheck` (frontend): 0 errors, 4878 files.
- `yarn lint:check`: green. `yarn format:check`: green.
- `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit`: 27/27 tasks, fully green.
- E2E: none, under the operator's E2E policy of 2026-12-18. Only host mode lands; single mode never does, and the default suite runs single mode.

## Deviations from Plan

**1. The truth's grep also finds two pre-existing test-local helpers.** `grep -rn "function withSignal\|function refuse(" apps/frontend/src` answers the two new files and also `src/lib/supabase/safeGetSession.test.ts:66` (`function refuse(access: string): never`) and `src/routes/admin/login/page.svelte.test.ts:134` (`async function refuse(status: number)`). These are unrelated test helpers that already had those names; neither is a copy of the response helper. They were left alone, partly because the admin login page test is one of the files v2.21 touches. Excluding tests (`--exclude='*.test.ts'`), the grep answers exactly `lib/server/http/refuse.ts` and `lib/server/http/withSignal.ts`.

**2. [Rule 1] An existing `landingPath` expectation changed.** `/admin/questions/new` expected the home. It now keeps the sub-path, as WR-08 requires. The plan said "existing cases unchanged apart from the new search argument", but this one case cannot stay unchanged.

**3. Test file outside `files_modified`:** the protected layout's `layout.server.test.ts` gained the `{ locals }`-only assertion.

## Known Stubs

None.

## Hand-over to 271-08

- `$extension-server` re-exports `listCallerProjects`. Its printed type is now `(source: { locals: { supabase: SupabaseClient<SupabaseDatabase>; }; }) => Promise<UserProjectsOutcome>`, which goes into the contract block when 08 generates it.
- The contract can state the landing: a projectless `/admin/ext/<page>[/<rest>]?<search>` on the central host lands on `/admin/<id>/ext/<page>[/<rest>]?<search>` when the path and search are plain (no `.` in a segment, query characters `A–Z a–z 0–9 - _ ~ . = & % [ ]`). Otherwise it lands on the project home.

## Hand-over to 271-11 / 271-12

- 271-11 (docs): if the developers' guide describes the central-host landing, it now keeps the page and prefers a live project.
- 271-12: no E2E project's result should change. The default suite runs single mode, where nothing lands.

## Self-Check: PASSED

- FOUND: `apps/frontend/src/lib/server/http/refuse.ts`, `refuse.test.ts`, `withSignal.ts`, `withSignal.test.ts`
- FOUND: commits `1e46068c9`, `4260b3691`
