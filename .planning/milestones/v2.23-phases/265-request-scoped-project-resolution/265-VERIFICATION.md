---
phase: 265-request-scoped-project-resolution
verified: 2026-12-16T12:30:00Z
status: passed
score: 5/5 roadmap success criteria verified (RES-01, RES-02, RES-03, RES-04, RES-06 satisfied)
overrides_applied: 0
deferred:
  - truth: "Host mode proven end to end: two projects under concurrent requests never cross, and the preflight holds in host mode"
    addressed_in: "Phase 273"
    evidence: "RES-05 / Phase 273 goal: 'A host-mode E2E spec with two projects under concurrent requests proves nothing crosses between them, seen failing against a planted leak'"
  - truth: "No code outside the resolution module reads PUBLIC_PROJECT_ID — the Edge Functions (account-access, send-email, contestant-admin, _shared/deploymentProject.ts) still read it"
    addressed_in: "Phase 270"
    evidence: "Phase 270 / EDGE-01..03: 'account-access, send-email and contestant-admin serve every served project, build links from its primary origin and send as it'. The guard of SC2 covers apps/frontend/src, which is where the roadmap's SC2 list of readers lives."
  - truth: "RES-02 names a support writer"
    addressed_in: "Phase 270.1"
    evidence: "Support tickets (SUP-01..SUP-10) do not exist yet; Phase 270.1 creates the writer."
  - truth: "Review findings WR-03, WR-04, WR-05, WR-06, WR-08, IN-02..IN-05"
    addressed_in: "Phases 270, 271, 273"
    evidence: "265-REVIEW-FIX.md 'Deferred, with the phase that owns them'. None is a precondition of a RES-01..04/06 truth: host mode is not enabled in any deployment until 273."
---

# Phase 265: Request-Scoped Project Resolution — Verification Report

**Phase Goal:** Each request is served for exactly one project, chosen by the deployment's mode, and nothing on the server can carry one project's data into another's request.
**Verified:** 2026-12-16 (tree at `f9068cf20`; code identical to `6cdbfd79a` — the only later diff is `265-REVIEW-FIX.md`)
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (roadmap success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | `single` by default on `PUBLIC_PROJECT_ID`; `host` resolves verified host → project, unknown/unverified/archived → 404; central host serves Admin only, tenant host no Admin; central-host Admin project named by the request and admitted only after a grant check, seen failing with the check disabled | VERIFIED | `lib/server/project/resolution.ts` (`readMode` → `single` when unset; `host` needs `DEPLOYMENT_HOSTS`). `projectResolutionHandle.ts`: single pins `locals.projectId`; host: `hostless` health, deployment host serves `central`/`any` only, tenant host `tenant`/`any` only, `null` → bare 404, read failure → 503. `project_for_host` (schema `306-project-domains.sql:291`) filters `verified_at IS NOT NULL AND status <> 'archived'`. `lib/routes/hostRoutes.ts` table (ADMIN + `/api/admin` central; VOTER, CONTESTANT, `/api/contestant`, `/api/oidc`, `/api/usage` tenant) with totality test. `namedProjectHandle.ts`: `/admin/[[project=uuid]]/…` admitted only when `hasAnyGrant(grants, ADMIN_GRANTS)`, otherwise 404; single mode 404s any project but the pinned one. **Verifier's own control:** removed the `hasAnyGrant` line → 2 tests red (`refuses with a bare 404…`, `takes its accepted grants per route class…`); restored, `git diff` clean. |
| 2 | hooks, root layout data, every adapter, `requireAdminIdentity`, OIDC callback and `data-project-id` use the request's project; a guard fails on a planted `PUBLIC_PROJECT_ID` read | VERIFIED | `resolveAdapterConfig` (`lib/api/dataProvider.ts:68`) takes the project only from `locals.projectId` or an explicit `projectId`; no env fallback. Server call sites pass `{ fetch, locals }`; browser writers take `page.data.projectId` via `lib/contexts/utils/pageProject.ts` (`prepareDataWriter`, `prepareAdminWriter`, feedback in `appContext.svelte.ts:296`); image upload is inside the data writer. `routes/+layout.server.ts` returns `locals.projectId ?? null`; `routes/+layout.ts` builds providers for `data.projectId`. `requireAdminIdentity.ts:61` uses `{ fetch, locals }` and forbids a projectless request (WR-02). OIDC authorize/callback take `locals.projectId`, 404 when undefined. `hooks.server.ts` `renderHtmlRoot` publishes `event.locals.projectId`. Only `src/env.ts` and `resolution.ts` name `PUBLIC_PROJECT_ID` under `apps/frontend/src`. `yarn assert:project-id-reads` re-run: 1106 files, 0 violations, self-test flags 4 planted lines; it is in `lint:check`. |
| 3 | In `host` mode OIDC `redirect_uri`, analytics same-origin check and identity-provider route use the request's own origin from `HOST_HEADER`/`PROTOCOL_HEADER`; `single` keeps `ORIGIN` | VERIFIED | All three read `url.origin` (`api/oidc/authorize/+server.ts:61`, `api/oidc/callback/+server.ts:69`, `api/usage/+server.ts:14` → `relay.ts:86`, `api/contestant/identity-provider/+server.ts:19`), which adapter-node builds from `ORIGIN` or, when it is unset, from `HOST_HEADER`. `projectResolutionStartupProblems` requires `ORIGIN` in single and requires it unset plus `HOST_HEADER` set in host. `infra/modules/frontend-service/main.tf:25-33` with a tenant zone sets `HOST_HEADER=x-forwarded-host`, `PROJECT_RESOLUTION`, `DEPLOYMENT_HOSTS`, and omits `ORIGIN` and `PUBLIC_PROJECT_ID`; `PROTOCOL_HEADER` deliberately unset (operator Q3, HTTPS default). The header is trusted only behind the CloudFront function plus origin-secret rule of Phase 264. |
| 4 | Admin job store, `projectDefaultLocale` memo and every new server cache keyed by project, each with an interleave test seen failing on an unkeyed variant | VERIFIED | Server: jobs are `admin_jobs` rows written through a writer built from the starting request's source (`jobProject.test.ts` interleaves two projects); `liveJob.ts` holds no cross-request map. Client: `lib/contexts/admin/jobStates.svelte.ts` records `#project`, resets on change and drops a stale reply (CR-01, `jobStates.project.svelte.test.ts`). `projectDefaultLocale.ts:78` `Map<string, ProjectEntry>` with interleave test (`projectDefaultLocale.test.ts:300`). New caches: `hostProjectMemo.ts` (host-keyed, out-of-order test), `projectAnalytics.ts` (project-keyed, out-of-order and A-then-B tests). The only other module state in `lib/server` is the process-constant resolution config and the i18n `AsyncLocalStorage`. Red-on-unkeyed controls are recorded in 265-02/06/07 SUMMARYs (not re-run here except the grant-check control above). |
| 5 | Preflight passes in `single` mode and the full `single` run is green against the last full run | VERIFIED | `tests/e2e-runs/265-review-full`: `head` = `6cdbfd79a`, `exit` = 0, no `VOID-*` marker, `results.json` stats expected 1125, unexpected 0, skipped 0, flaky 0; per-project delta 0 against `restack/E2E-EXPECTED.json` (per 265-REVIEW-FIX.md). |

**Score:** 5/5 truths verified

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | Host mode proven end to end with two projects, preflight in host mode | Phase 273 | RES-05 |
| 2 | Edge Functions still read `PUBLIC_PROJECT_ID` | Phase 270 | EDGE-01..03 |
| 3 | Support writer project scoping | Phase 270.1 | SUP-01..10 |
| 4 | Review findings WR-03..WR-06, WR-08, IN-02..IN-05 | 270 / 271 / 273 | 265-REVIEW-FIX.md |

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `apps/frontend/src/lib/server/project/resolution.ts` | sole reader of mode/project/hosts env | VERIFIED | used by both handles and `init` |
| `.../project/projectResolutionHandle.ts` | per-request project + host split | VERIFIED | 2nd in `handle` sequence, before session work |
| `.../project/hostProjectMemo.ts` | bounded host memo over `project_for_host` | VERIFIED | wired into the handle |
| `.../project/namedProjectHandle.ts`, `namedProjectGrants.ts` | grant-checked named project | VERIFIED | in sequence after session, before default-locale |
| `apps/frontend/src/lib/routes/hostRoutes.ts` | route host classes | VERIFIED | exported via `#lib/routes/index.ts`, used by both handles |
| `apps/frontend/src/routes/admin/[[project=uuid]]/…`, `routes/api/admin/[[project=uuid]]/jobs/…` | Admin App named-project routes | VERIFIED | all server call sites pass `locals` |
| `scripts/assert-project-id-reads.mjs` + fixture + `scripts/tests/projectIdReadsGate.test.ts` | guard | VERIFIED | in `lint:check`, 0 violations |
| `infra/modules/frontend-service/main.tf`, `service.tf`, tftest | host mode from `tenant_zone` | VERIFIED | tftest asserts `ORIGIN` absent |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `hooks.server.ts` | `projectResolutionHandle`, `namedProjectHandle` | `sequence(...)` | WIRED |
| `projectResolutionHandle` | `project_for_host` | `hostProjects` → `readProjectForHost` (anon client) | WIRED |
| `locals.projectId` | adapters | `resolveAdapterConfig({ locals })` | WIRED |
| `locals.projectId` | browser writers | `+layout.server.ts` → `page.data.projectId` → `pageProject.ts` | WIRED |
| `locals.projectId` | `data-project-id` | `paraglideHandle` → `renderHtmlRoot` | WIRED |
| `namedProjectHandle` | grants | `createDataWriter({ locals: {..., projectId: named} }).getProjectGrants()` | WIRED |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Resolution, handles, memos, routes, i18n, analytics, admin, api units | `npx vitest run src/lib/server/project src/lib/routes/hostRoutes.test.ts src/lib/server/i18n src/lib/server/analytics src/lib/server/admin src/lib/contexts/admin src/lib/api` | 1829 passed, 50 skipped (live-DB), 0 failed | PASS |
| Grant check is load-bearing | `hasAnyGrant` line removed, `namedProjectHandle.test.ts` | 2 failed / 25 passed; restored | PASS |
| Guard | `yarn assert:project-id-reads` | 0 violations, 4 planted flagged | PASS |
| Comment hygiene | `yarn assert:comment-hygiene` | 0 violations | PASS |

### Probe Execution

No probe declared by the phase. Step 7c: SKIPPED.

### Requirements Coverage

| Requirement | Description | Status | Evidence |
|-------------|-------------|--------|----------|
| RES-01 | two modes, one setting, 404 for unknown/unverified host, deployment hosts | SATISFIED | Truth 1 |
| RES-02 | every read/write uses the request's project; guard on `PUBLIC_PROJECT_ID` | SATISFIED (frontend) | Truth 2; Edge Functions → 270, support writer → 270.1 |
| RES-03 | request's own origin in host mode | SATISFIED | Truth 3 |
| RES-04 | no project-unkeyed server state | SATISFIED | Truth 4 |
| RES-06 | central-host project named by request, grant-checked | SATISFIED | Truth 1 |

No orphaned requirement: RES-05 is mapped to Phase 273.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| 205 phase-touched files | — | `TBD`/`FIXME`/`XXX` | — | none found |
| `supabaseAdminWriter.ts:490`, `(located)/+layout.ts:8`, `routes/+layout.svelte:56,66` | — | pre-existing `TODO`s in touched files | Info | not introduced by this phase |
| `supabaseDataProvider.test.ts:490,1837` | — | pre-existing `D-NN` references in test comments | Info | not introduced by this phase |

### Human Verification Required

None for this phase. Host mode behind a real distribution is proven by Phase 273 (RES-05) and the hosted apply of Phase 264.

### Gaps Summary

No gaps. The phase delivers both modes, the per-request project on every frontend server and browser path, the request's origin in host mode, project-keyed server state, and a grant-checked named project on the central host, with a green single-mode full run. Remaining project-id readers (Edge Functions), the support writer and the review's deferred findings are owned by Phases 270, 270.1, 271 and 273.

---

_Verified: 2026-12-16T12:30:00Z_
_Verifier: Claude (gsd-verifier)_
