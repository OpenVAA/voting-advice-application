---
phase: 265-request-scoped-project-resolution
reviewed: 2026-12-16T00:00:00Z
depth: standard
files_reviewed: 75
files_reviewed_list:
  - .env.example
  - apps/frontend/src/app.d.ts
  - apps/frontend/src/env.ts
  - apps/frontend/src/hooks.server.ts
  - apps/frontend/src/lib/admin/utils/loadElectionData.ts
  - apps/frontend/src/lib/analytics/pageviewRoutes.ts
  - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
  - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts
  - apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.ts
  - apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.type.ts
  - apps/frontend/src/lib/api/adapters/supabase/utils/projectForHost.ts
  - apps/frontend/src/lib/api/adapters/supabase/utils/userProjects.ts
  - apps/frontend/src/lib/api/adminWriter.ts
  - apps/frontend/src/lib/api/base/dataWriter.type.ts
  - apps/frontend/src/lib/api/base/universalApiRoutes.ts
  - apps/frontend/src/lib/api/base/universalDataWriter.ts
  - apps/frontend/src/lib/api/dataProvider.ts
  - apps/frontend/src/lib/api/utils/auth/providers/requireConfigured.ts
  - apps/frontend/src/lib/contestant/utils/readAnswersLocked.ts
  - apps/frontend/src/lib/contexts/admin/adminContext.svelte.ts
  - apps/frontend/src/lib/contexts/admin/jobStates.svelte.ts
  - apps/frontend/src/lib/contexts/app/appContext.svelte.ts
  - apps/frontend/src/lib/contexts/utils/pageProject.ts
  - apps/frontend/src/lib/contexts/utils/prepareAdminWriter.ts
  - apps/frontend/src/lib/contexts/utils/prepareDataWriter.ts
  - apps/frontend/src/lib/routes/hostRoutes.ts
  - apps/frontend/src/lib/routes/index.ts
  - apps/frontend/src/lib/routes/params.ts
  - apps/frontend/src/lib/routes/route.ts
  - apps/frontend/src/lib/server/admin/features/condenseArguments.ts
  - apps/frontend/src/lib/server/admin/features/generateQuestionInfo.ts
  - apps/frontend/src/lib/server/admin/jobs/liveJob.ts
  - apps/frontend/src/lib/server/admin/requireAdminAction.ts
  - apps/frontend/src/lib/server/admin/requireAdminIdentity.ts
  - apps/frontend/src/lib/server/admin/requireVerifiedAdmin.ts
  - apps/frontend/src/lib/server/analytics/projectAnalytics.ts
  - apps/frontend/src/lib/server/analytics/relay.ts
  - apps/frontend/src/lib/server/analytics/runtime.ts
  - apps/frontend/src/lib/server/analytics/stamp.ts
  - apps/frontend/src/lib/server/auth/mailedLink.ts
  - apps/frontend/src/lib/server/auth/passwordLoginAction.ts
  - apps/frontend/src/lib/server/clientErrors/runtime.ts
  - apps/frontend/src/lib/server/contestant/registrationGuard.ts
  - apps/frontend/src/lib/server/i18n/projectDefaultLocale.ts
  - apps/frontend/src/lib/server/project/hostName.ts
  - apps/frontend/src/lib/server/project/hostProjectMemo.ts
  - apps/frontend/src/lib/server/project/namedProjectGrants.ts
  - apps/frontend/src/lib/server/project/namedProjectHandle.ts
  - apps/frontend/src/lib/server/project/projectResolutionHandle.ts
  - apps/frontend/src/lib/server/project/resolution.ts
  - apps/frontend/src/lib/server/startup/requiredEnv.ts
  - apps/frontend/src/lib/testing/testProject.ts
  - apps/frontend/src/lib/utils/constants.ts
  - apps/frontend/src/lib/utils/loadProject.ts
  - apps/frontend/src/routes/(voters)/(located)/+layout.server.ts
  - apps/frontend/src/routes/(voters)/(located)/+layout.ts
  - apps/frontend/src/routes/(voters)/nominations/+layout.ts
  - apps/frontend/src/routes/+layout.server.ts
  - apps/frontend/src/routes/+layout.svelte
  - apps/frontend/src/routes/+layout.ts
  - apps/frontend/src/routes/api/client-error/+server.ts
  - apps/frontend/src/routes/api/oidc/authorize/+server.ts
  - apps/frontend/src/routes/api/oidc/callback/+server.ts
  - apps/frontend/src/routes/api/usage/+server.ts
  - apps/frontend/src/routes/auth/confirm/+page.server.ts
  - apps/frontend/src/routes/contestant/register/code/sign-in/+page.server.ts
  - apps/frontend/src/routes/contestant/register/identity-provider/error/+page.server.ts
  - infra/modules/frontend-service/main.tf
  - infra/modules/frontend-service/service.tf
  - infra/modules/frontend-service/task-environment.json
  - infra/modules/frontend-service/tests/frontend_service.tftest.hcl
  - infra/modules/frontend-service/variables.tf
  - package.json
  - scripts/assert-project-id-reads.mjs
  - scripts/assert-project-scoped-queries.mjs
findings:
  critical: 1
  warning: 8
  info: 6
  total: 15
status: issues_found
---

# Phase 265: Code Review Report

**Reviewed:** 2026-12-16T00:00:00Z
**Depth:** standard
**Files Reviewed:** 75
**Status:** issues_found

## Narrative Findings (AI reviewer)

## Summary

I reviewed the changes from `14804ec4d..HEAD` to the 75 listed files. I read the new `lib/server/project/` modules in full and the diffs of the others. I also followed calls into neighbouring code that the diff relies on: the `routes/admin/` layout that holds the admin context, the Admin App's protected layout and universal load, `getUserData`, `createSafeGetSession`, the job endpoints, `viewer-host.js` and the CloudFront aliases.

The server-side trust chain holds up:
- `x-forwarded-host` is overwritten at the edge and guarded by the origin secret.
- `normaliseHost` normalises hosts the same way the database does.
- Unknown and archived hosts fail closed with a bare 404 and build no adapter.
- A project named in the URL becomes `locals.projectId` only after the caller's grants on it are read from the database. A project the caller cannot reach answers 404, so ids cannot be probed.
- `landingPath` builds only a same-origin literal path from a canonical uuid, so it is not an open redirect.
- Making `projectId` a required adapter input, with no fallback to the environment, removes the old way to fall back to the pinned project.

No server-side cross-project grant bypass was found. The defects are on the edges of the design:
- **Client state survives a project switch.** Admin state that lives above the `[[project=uuid]]` segment, the job store and the protected server load, is not keyed or rerun when a client-side navigation changes the named project.
- **The projectless central host falls into 500s and sign-outs.** Several paths there fail with a 500 or sign the admin out on a transient read failure instead of refusing cleanly.
- **The Admin App's analytics are dropped in host mode.**
- **Comment hygiene.** Some touched comments break the project's comment rules.

## Critical Issues

### CR-01: Admin job state carries over between projects on a client-side project switch

**File:** `apps/frontend/src/lib/contexts/admin/jobStates.svelte.ts:42`, `:94-123`. The provider is created at `apps/frontend/src/lib/contexts/admin/adminContext.svelte.ts:151`, inside `routes/admin/+layout.svelte`.
**Issue:** The admin context, and the `JobStatesProvider` it holds, are built in `routes/admin/+layout.svelte`. That layout sits above the new `[[project=uuid]]` segment, so it is not remounted when the named project changes. The phase explicitly supports a client-side project change: `routes/+layout.server.ts:45` tracks `params.project` "so that SvelteKit reruns this load … when the Admin App's URL names another project". Browser back and forward between `/admin/<A>/jobs` and `/admin/<B>/jobs` is enough to trigger it. When it happens:
- `#jobs` is never cleared. Project A's job rows, with author e-mails and LLM messages, stay on project B's jobs panel. A's `running` rows are never removed, because B's active list never contains their ids. They show as running forever, and their abort buttons post to `/api/admin/<B>/jobs/single/<A's id>/abort`.
- `#lastPastJobsUpdate` is a delta cursor that is not keyed by project. The first poll for B sends `startFrom=<the time A was last polled>`, so B's earlier history is never fetched.

The project is read fresh at each poll (line 94), but the state it feeds into is not scoped to that project.
**Fix:** Key the store by project and reset it when the project changes:
```ts
#project: string | undefined;

#fetchAndUpdateJobs = async () => {
  const project = page.params.project;
  if (project !== this.#project) {
    this.#project = project;
    this.#jobs = new Map();
    this.#lastPastJobsUpdate = undefined;
  }
  // ...build URLs with `project` as now
  // ...and drop a response whose project !== this.#project before merging it
};
```

## Warnings

### WR-01: A failed project-list read signs the admin out on the central host

**File:** `apps/frontend/src/lib/server/project/namedProjectHandle.ts:84`
**Issue:** `firstAcceptedProject((await listCallerProjects(event)) ?? [], accepted)` treats a failed read (`undefined`, for example a database blip or a timeout) the same as "this caller has no admin project". The request then continues with `locals.projectId === undefined`. `(protected)/+layout.server.ts` answers `refused(false)` for that case, and the universal load runs `handleError('userNotAuthorized')`, which calls `logout()`. A transient database failure therefore ends a valid admin session with a misleading "not authorised" message. The grant read on the line just above maps the same kind of failure to 503 (`if (!grants) return refuse(503)`), so the handle is inconsistent with itself.
**Fix:**
```ts
const projects = await listCallerProjects(event);
if (!projects) return refuse(503);
const landing = firstAcceptedProject(projects, accepted);
```

### WR-02: Admin endpoints and actions on the central host without a named project throw 500 instead of 401/403

**File:** `apps/frontend/src/lib/server/admin/requireAdminIdentity.ts:52-53`, `apps/frontend/src/lib/api/dataProvider.ts:73`
**Issue:**
- On a deployment host, `/api/admin/jobs/*` without a project segment is classed `central`, so it passes the resolution handle with `locals.projectId === undefined`.
- `requireVerifiedAdmin` → `requireAdminIdentity` → `getUserData({ fetch, locals })` → `createDataWriter(source)` → `resolveAdapterConfig` throws `No project for this request` synchronously. The throw happens before the `.catch` inside `getUserData`.
- All five job endpoints call `requireVerifiedAdmin` outside their `try` (for example `api/admin/[[project=uuid]]/jobs/active/+server.ts`), so the request becomes an unhandled 500 and logs an error. `requireAdminAction` behaves the same way for form actions.

Two comments are now wrong as a result. The comment at line 52 says `getUserData` swallows its adapter errors, and `requireVerifiedAdmin`'s docstring promises "401 … 403 … and nothing else a caller can observe".
**Fix:** Refuse before building any writer:
```ts
const { session } = await locals.safeGetSession();
if (!session) return { outcome: 'unauthenticated' };
if (locals.projectId === undefined) return { outcome: 'forbidden' };
```

### WR-03: The protected layout's per-project admission does not rerun on a client-side project switch, contrary to the handle's stated defence in depth

**File:** `apps/frontend/src/lib/server/project/namedProjectHandle.ts:4`, together with `routes/admin/[[project=uuid]]/(protected)/+layout.server.ts`
**Issue:** The handle's module doc says "The protected layouts' own admission … stay the second line." But `(protected)/+layout.server.ts` reads no `params`, by design ("a navigation between the Admin App's pages does not rerun it"), and does not call `parent()`. When the named project changes in a client-side navigation, only the root server load reruns, because it tracks `params.project`. The protected load's `admitted`, `home` and `gate` answers for project A are reused for project B. The handle's grant check is then the only line, so the stated defence in depth does not exist for that navigation. One more consequence: a session that expired before the switch leaves the stale `admitted: true` in place while the root load turns projectless.
**Fix:** Track the param in the protected server load (`void params.project;`, the same idiom as `routes/+layout.server.ts:45`) so admission is decided again for each project. Alternatively, correct the handle's doc to say it is the only check on a project switch.

### WR-04: Admin App analytics are dropped in host mode because `/api/usage` answers 404 on the central host

**File:** `apps/frontend/src/lib/routes/hostRoutes.ts:29`
**Issue:**
- `/api/usage` is classed `tenant`, so on a deployment host the resolution handle answers a bare 404 before the relay runs.
- `PAGEVIEW_ROUTES` still lists every Admin App page (`pageviewRoutes.ts`, including `[ROUTE.AdminAppHome]`), so the Admin App on the central host posts batches that always fail.
- The relay's new `if (project === '') return 204` branch (`relay.ts:89`) can never be reached from the central host.

The intended behaviour is not decided anywhere visible, and the result is silent data loss plus a 404 on every flush.
**Fix:** Pick one of these:
- Class `/api/usage` as `any` and stamp events with the named project. This needs the project to travel with the request, for example a `[[project=uuid]]` usage route admitted by `namedProjectHandle`.
- Have the analytics client not send from a projectless or central page, and record the decision in `hostRoutes.ts`.

### WR-05: Any host, including unknown ones, can evict verified tenants from the host memo

**File:** `apps/frontend/src/lib/server/project/hostProjectMemo.ts:68-76`, `:118-121`
**Issue:**
- `resolve()` holds an entry for every new host before its read, and negative (`null`) entries share the one FIFO cap of 1024 with positive ones.
- With a wildcard tenant zone (`*.<tenant_zone>` is a CloudFront alias, `edge.tf:4-7`), an attacker can request an unlimited number of distinct subdomains. Each one costs a `project_for_host` RPC and pushes a verified tenant's entry out.
- An evicted tenant's next request must wait for a fresh first read, bounded at 2 s, and during a database blip that read answers `'unavailable'`, which is a 503.

This defeats the module's own "last good value kept" guarantee exactly when it matters, and it turns host-header noise into database load. It is a correctness and availability issue, not just performance.
**Fix:** Keep negative answers in a separate, smaller bounded map, or never evict a positive entry to make room for a negative one. Optionally, also refuse a host that is neither in `DEPLOYMENT_HOSTS` nor under the configured tenant zone before any lookup.

### WR-06: `passwordLoginAction`'s contract is wrong for the projectless path, and invited admins cannot complete sign-in on the central host

**File:** `apps/frontend/src/lib/server/auth/passwordLoginAction.ts:12`, `:54`, `:78-86`
**Issue:**
- The docstring (line 12) says the gate is applied "to the grants that reach this project, so a grant the claim wrote counts and a grant in another project does not". On the central host, `projectlessAdmission` admits on the token's grant claim across every project and claims nothing. That is the opposite of both halves of the sentence.
- Practical consequence: claims are skipped here and in `mailedLink.ts:166`. An admin whose only route to an admin grant is a still-unclaimed invitation is refused (`grantNotAllowed`) on the central host. The tenant host cannot serve the Admin App, so that admin has no route in.
- `mailedLink.ts` defers this to phase 270. `infra/modules/frontend-service/main.tf` nevertheless switches a deployment into host mode as soon as `tenant_zone` is set.

**Fix:** Rewrite the docstring to describe both paths. Until phase 270 lands, make sure no deployment sets `tenant_zone` with admins still holding only unclaimed invitations. That could be a precondition, or a line in the deployment guide's host-mode section.

### WR-07: Comment-hygiene violations in touched comments

**File:**
- `apps/frontend/src/lib/server/i18n/projectDefaultLocale.ts:227`
- `apps/frontend/src/routes/+layout.ts:13`
- `apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/argument-condensation/+layout.ts:6` and `.../question-info/+layout.ts:6`

**Issue:**
- `projectDefaultLocale.ts:227` ends with "Phase 268 extends the same factory." This is a forward-looking planning reference, not the bare `see phase N` form, and it tells the reader nothing about the code as it is now.
- `routes/+layout.ts:13` was edited in this phase (its path was updated). It still carries "obligation `OB-1` and the operator's `a+` ruling", "until phase 158 plan 14" and "`157.2` converted the first of the three". It also carries outright historical narrative: "This sentence said FIVE … and the count is re-measured here rather than adjusted".
- The two feature-subtree `+layout.ts` files were touched in the same way and keep "obligation `OB-1`".

The deterministic hygiene guard passes (I ran `assert-comment-hygiene.mjs`: 0 violations), so only reading catches these.
**Fix:**
- Drop the "Phase 268 …" sentence.
- In `routes/+layout.ts:13`, cut the last sentence and replace the `OB-1` / `a+` / plan citations with the reason itself: taking the client from `parent()` serialises the nested reads behind the root's round-trips.
- In the subtree files, replace "the divergence obligation `OB-1` exists to prevent" with plain wording.

### WR-08: The landing redirect drops the requested path and query

**File:** `apps/frontend/src/lib/server/project/namedProjectHandle.ts:119-126`
**Issue:**
- `landingPath` always answers `/<locale>/admin/<projectId>`. A signed-in request to `/admin/questions/<id>?created=1`, or the post-login `redirectTo` target `admin/questions` (`passwordLoginAction.ts`), lands on the project home and loses the deep link.
- On a central host every Admin App deep link that names no project (bookmarks, old links, the protected gate's `redirectTo`) is silently sent to the home page.

**Fix:** Keep the rest of the path after the `admin` segment, and the search string, when splicing in the project:
```ts
const rest = adminAt < 0 ? [] : segments.slice(adminAt + 1);
return `${locale}/admin/${projectId}${rest.length ? '/' + rest.join('/') : ''}${search}`;
```
The rest is already a same-origin path. Re-validate it with `safeRedirectTarget` if it is taken from input.

## Info

### IN-01: The stamp and relay comments say no request header decides the host, which is false in host mode

**File:** `apps/frontend/src/lib/server/analytics/stamp.ts:4`, `apps/frontend/src/lib/server/analytics/relay.ts:157`
**Issue:** "the host is that of the server's own origin; neither is taken from anything a browser sends, no request header is read for them". In host mode `ORIGIN` is unset, and `url.origin` comes from the `x-forwarded-host` request header. That header is written by the edge, but it is still a request header carrying the viewer's Host.
**Fix:** State the trust chain instead: the host comes from `HOST_HEADER`, which only the distribution writes.

### IN-02: Duplicated helpers

**File:** `apps/frontend/src/lib/server/project/hostProjectMemo.ts:136` and `apps/frontend/src/lib/server/analytics/projectAnalytics.ts:189` (`withSignal`); `namedProjectHandle.ts:133` and `projectResolutionHandle.ts:90` (`refuse`)
**Issue:** These are near-identical copies, which the checklist's "no repeated code" item rules out.
**Fix:** Move each helper into a shared server util, for example `lib/server/http/`.

### IN-03: `listCallerProjects` takes a `fetch` it never uses

**File:** `apps/frontend/src/lib/api/adminWriter.ts:53-58`
**Issue:** The `source.fetch` member is required but never read.
**Fix:** Take `{ locals }` only, or document why the parameter is there.

### IN-04: The landing project may be an archived one

**File:** `apps/frontend/src/lib/server/project/namedProjectHandle.ts:96-104`
**Issue:** `firstAcceptedProject` ignores `UserProject.status`. An admin whose alphabetically first project is archived lands there rather than on a live project.
**Fix:** Prefer non-archived projects, and fall back to archived ones only when nothing else is admitted.

### IN-05: The host memo's module doc contradicts itself

**File:** `apps/frontend/src/lib/server/project/hostProjectMemo.ts:6`
**Issue:** "A host turned unverified … stops being served within the 60 s window" holds only while refreshes succeed. The same paragraph says a failed refresh keeps the last good answer, which it does indefinitely.
**Fix:** Qualify the first sentence: "…within 60 s of the next successful read".

### IN-06: The `ADMIN_PROT` comment misstates single mode

**File:** `apps/frontend/src/lib/routes/route.ts:58`; same wording in `apps/frontend/src/lib/api/base/universalApiRoutes.ts:14`
**Issue:** "It is absent in `single` mode, where the project comes from the host". In single mode the project comes from `PUBLIC_PROJECT_ID`, not the host. Also, `namedProjectHandle` serves a single-mode URL that names the pinned project, so the segment is not necessarily absent.
**Fix:** "In `single` mode the project is pinned by `PUBLIC_PROJECT_ID`; a URL may omit the segment or name the pinned project, and any other project answers 404."

---

_Reviewed: 2026-12-16T00:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
