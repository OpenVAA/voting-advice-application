# Phase 207: Portrait Caching and Election-Scale Load - Research

**Researched:** 2026-12-05
**Domain:** Supabase Storage renditions and cache headers; the k6 load harness under `infra/scripts/load-check/`; Contestant App autosave write queue; staging operator session design
**Confidence:** HIGH for the code facts and the local measurements; MEDIUM for the hosted behaviour (render endpoint already measured on staging in 190.1.1-14; auth rate-limit keying on hosted is not known and is the main thing session 1 will learn)

## Summary

The portrait change is small and fully provable locally. `parseStoredImage` fills `image.formats.thumbnail` (and its `urlDark` when there is a `pathDark`) with `${supabaseUrl}/storage/v1/render/image/public/public-assets/<path>?width=100&height=100&resize=cover`. `Avatar` already asks for `format="thumbnail"`, and `getImageUrl` already prefers that format. Every portrait the app shows goes through `Avatar` → `EntityCard` (results list, entity details, entity selector, contestant home), so every portrait on screen gets a rendition. `url` stays the original, so the details view's "show full image" link is unchanged.

The local stack serves the render endpoint. I measured it in this session against the local stack's `imgproxy v3.26.0` and `storage-api v1.98.5`:
- `200`, 2,999 bytes JPEG for a 547,573-byte original;
- 2,198 bytes WebP when the request sends `Accept: image/webp`;
- `x-transformations: height:100,width:100,resizing_type:fill`;
- the **render response carries the object's stored `Cache-Control`**.

So the upload `cacheControl` change sets the browser lifetime of the renditions too. The upload goes through `utils/entityImageUpload.ts`, not `supabaseDataWriter.ts` directly; the data writer and the admin writer both call it. A form-data upload with `cacheControl: '31536000, immutable'` is served as `cache-control: max-age=31536000, immutable`, measured locally. There is no CSP anywhere (190.1.1-14, re-checked here), so `img-src` needs nothing. Staging is on the Pro plan, and the render endpoint answered `200:10` there on 2026-12-02 (190.1.1-14).

The load test does not fit the harness as it stands, in three places:
1. **Data hosts.** The harness admits a data request only to `https://<ref>.supabase.co`, so a **local** candidate dry run cannot reach the local Supabase. It needs one new rule: `http://host.docker.internal:54321` when the base is local.
2. **Linux Docker.** On Linux Docker (this container), `host.docker.internal` does not resolve inside the k6 container unless `docker run` gets `--add-host host.docker.internal:host-gateway` (verified: it then resolves to `172.17.0.1` and reaches `:54321`). The dev server must also listen on an address the bridge can reach, not `127.0.0.1`.
3. **Sign-in.** A candidate signs in through the **frontend's form action** (`POST /contestant/login/email`; the server calls `signInWithPassword`). So the k6 journey never needs `/auth/v1/`, and the refusal of that path can stay as it is. k6 posts the form, keeps the `sb-<ref>-auth-token` cookie in its jar, and decodes the access token from that cookie for the direct RPC saves (`upsert_answers`), as the browser does.

**The likely limit.** Because sign-in is server-side, every candidate's sign-in reaches Supabase Auth from the ECS task's own public IP (`assign_public_ip = true`, one task at the floor). The repository's own authentication guide already flags this as an unverified risk: "the email sign-in, made by the frontend server, likely shares the frontend server's budget", with a default of 30 sign-ins per 5 minutes per address. D-83's peak minute is 50 sign-ins (5,000 × 20 % / 60 × 3), that is 250 per 5 minutes. So the most likely LOAD-06 finding is the auth sign-in budget, and its mitigation is a hosted setting through Terraform (`auth_rate_limits.rate_limit_otp` in `infra/envs/staging/supabase`).

The local stack does **not** enforce that limit: 175 wrong-password grants in about a minute gave 175 × `400`, no `429`. So the local dry run cannot predict it. Only the staging run can.

**Primary recommendation.** Ship the rendition and cache change, the autosave fix, the harness extensions and a candidate journey with its seeding and teardown tooling, all proven locally. Then hand session 1 a single scripted sitting:
1. deploy;
2. measure headers and egress;
3. create the load project and its accounts;
4. hand-apply `environment_overrides={PUBLIC_PROJECT_ID=<load project>}`;
5. run the candidate steps;
6. restore and tear down;
7. walk the 202 column.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Rendition URL building | API adapter (`apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.ts`) | — | The bucket URL layout is Supabase Storage's; the adapter already owns it |
| Choosing the thumbnail when rendering | Browser / client (`Avatar` → `Image` → `getImageUrl`) | — | Already wired; no change needed beyond an optional fallback |
| Resizing and format negotiation | Supabase Storage (imgproxy) + Smart CDN | — | Hosted service; never hand-rolled |
| Browser cache lifetime | Storage object metadata (set at upload) | Frontend upload helper | The render response repeats the object's stored `Cache-Control` (measured) |
| Candidate sign-in | Frontend server (SvelteKit form action) | Supabase Auth | Server-side `signInWithPassword` sets the cookies; Auth sees the server's IP |
| Answer and profile saves | Browser → PostgREST RPC (`upsert_answers`) | Database (version guard OV007) | Client adapter calls Supabase directly with the user's JWT |
| Load generation | Operator workstation (k6 in Docker) | — | One generator IP; measures the origin, not CloudFront |
| Synthetic accounts | Operator shell, service role (dev-seed or a script) | Supabase Auth Admin API | The secret key never reaches k6 |
| Hosted limits | Terraform `infra/modules/supabase` (`auth_rate_limits`) | — | CLAUDE.md § Deployment: the single writer of hosted settings |

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

The operator chose not to discuss any area (2026-12-05). The decisions below are the agent's conservative defaults, except D-80, which carries an earlier recorded decision. The planner may refine them within their intent.

#### Portraits (PERF-04)
- **D-80: serve renditions through Supabase's render endpoint, with no CloudFront in front of storage.** This was decided in phase 190.1.1 (plan 14, D-D4, `D4_DECISION=renditions`), with its measurements in the todo below.
  - `parseStoredImage` (`apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.ts`) fills `image.formats.thumbnail`, and its dark variant, with the render URL at the size `Avatar` shows. `url` stays the original, for the full-image link.
  - Uploads get a long immutable `cacheControl` in `supabaseDataWriter.ts`. Every upload goes to a fresh UUID path, so no object changes under its URL.
  - Existing objects keep the metadata they were uploaded with. No backfill, unless research shows a safe, reversible one.
  - The render endpoint depends on the hosted plan's image transformations. The research confirms it on staging's plan, and the cost line of the todo is recorded beside it.
- **D-81: proof.**
  - **Locally:** unit tests of the URL builder and the upload option, and a browser check that a second results-page load does not refetch the thumbnails.
  - **On staging (session 1):** response headers show a browser-cache or CDN hit, and the egress per voter journey is re-measured with the existing `infra/scripts/load-check.sh` against the 188-18 figure of about 30 MB.

#### The load test (LOAD-05, LOAD-06)
- **D-82: tool.** k6, extending the existing `infra/scripts/load-check/` harness: its pinned image, its target refusals and its no-secrets rule.
  - A candidate journey is added: sign-in, profile save, and answer save at the autosave cadence of Phase 205, including Phase 199's extra `__data.json` per question move.
  - The harness's refusals stay: only staging or a local target, never a secret or service-role key, and no response bodies recorded.
  - Candidate credentials are synthetic test accounts made for the run.
- **D-83: the expected peak (assumed, to be confirmed by the operator at session 1).** 5,000 candidates. Launch-day burst: 20 % of them sign in within the first hour after the invitation mail, with a peak minute of 3× the hour's mean. Every signed-in candidate saves answers at the autosave cadence.
  - The steps are parameters, so a different peak changes arguments, not code.
  - The figures are recorded as assumptions next to the result.
- **D-84: the staging copy.** A separate project on the staging Supabase instance, seeded with 5,000 synthetic candidates and their accounts by a dev-seed template, and torn down after the run. Never production.
  - If the hosted project cannot hold a second project's seed safely, the research proposes the alternative, and the operator decides at the session.
- **D-85: recorded with each run:**
  - the stack's configuration: ECS task count and size, the Supabase plan and compute, the pool settings, and the build SHA;
  - the date;
  - the steps and the figure, in an evidence file.

  The documented command (success criterion 5) lives in `infra/scripts/load-check/README.md`, so the launch runbook (Phase 210) can call it.

#### Folded todo
- **D-86: autosave follow-up save** (`2026-12-02-205-autosave-retry-after-leaving-the-entity.md`, `resolves_phase: 207`). Folded into this phase and fixed, with a unit regression test, because this phase owns the autosave write cadence in the load model.

#### Operator sessions
- **D-87: session 1 is one sitting** covering, in order:
  1. the Terraform apply of the frontend change to staging (the change ships in the image; no CDN module change is needed);
  2. the header and egress check;
  3. the load run;
  4. Phase 202's served column walk on staging.

  The agent prepares a session script with each command and what to record.
- **D-88: session 2 and LOAD-06.** If a measured limit is below the D-83 peak, the mitigation is planned as a gap-closure round (`/gsd-plan-phase 207 --gaps`) from the session's findings, and session 2 re-runs the same test.
- **D-89: plan order.**
  1. Agent plans: renditions and cache control, the candidate journey and seed template, the autosave fix, the local dry runs and the session script.
  2. One checkpoint plan (`autonomous: false`) for session 1, which records the evidence.
  3. A conditional gap round for session 2.

### Claude's Discretion
- How the journey is recorded (from a trace, as `journey-from-trace.mjs` does, or written by hand), file names, and how plans are split within the order above.

### Deferred Ideas (OUT OF SCOPE)
None.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| PERF-04 | Candidate portraits are served with cache headers (or through the CDN) so a results page of hundreds of candidates does not refetch them | § Renditions; local render probe (200, 2,999 B JPEG / 2,198 B WebP, `Cache-Control` repeated from the object); `cacheControl: '31536000, immutable'` measured locally; staging Pro plan and `RENDER_STATUS=200:10` (190.1.1-14); browser-cache E2E design (CDP, no `route()`); session 1 header and egress steps |
| LOAD-05 | A load test drives candidate sign-in, profile save and answer save at election scale against a staging copy, with limits recorded with the stack's configuration | § Candidate journey design (form-action sign-in, cookie-decoded JWT, `upsert_answers`, `__data.json` per move); § Staging copy (second project plus a `PUBLIC_PROJECT_ID` override); § What to record; harness refusals kept |
| LOAD-06 | Any limit below the expected peak is raised or mitigated, and a re-run shows the peak served | § The likely limit (auth sign-in budget per server IP versus 250 per 5 min at D-83's peak); mitigation through `auth_rate_limits` in `infra/envs/staging/supabase/terraform.tfvars` (Terraform, the single writer); session 2 re-runs the same command |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **E2E Hard Rule.** No task completes while any E2E test fails. "Did not run" counts as a failure. A void run (exit 8, `VOID-host-suspend.txt`) is no evidence. There are no flaky exemptions.
- **Targeted runs inside a phase, a full run at its end.** Each new or rewritten test is seen red, then green, in a one-project run. After its last code commit, each plan makes one targeted green run per affected project: `tests/scripts/e2e-run.sh ... --project <p>`, one project per run, because the wrapper keeps only its last `--project`. Each plan records its project test-count deltas and title pins against the last full run. The phase's final plan, or its verification, makes one full-suite run and judges it against **`209-full-2`, 973/973 across 137 projects**, with the summed deltas.
- **Cloud environment.** Run `openvaa-stack-up` before any `yarn db:*`, `yarn dev` or E2E run. `E2E_SLOW_HOST=1` gives the suite 3 workers and a 180 s ceiling; the last full run took about 60 minutes. Use the shared lock `flock "$HOME/.openvaa-e2e-v2.lock"` (precedent: 209-full-2).
- **Hosted settings** are written only by `infra/modules/supabase` through Terraform, never in the dashboard and never with `supabase config push`. A Supabase plan that shows a destroy or a replacement is never applied (infra/README § Rules of every apply).
- **Secrets.** A secret arrives as an environment variable of one shell session and is written to no file. `terraform.tfvars` is public. Plan files, state files and raw plan or apply logs are never pasted or attached. An exit status is read on the line after the command (`echo "x_exit=$?"`), never through a pipe.
- **Comment hygiene** (applies to `apps/`, `packages/`, `tests/` and `infra/`):
  - no historical narrative;
  - no `.planning/` paths, plan numbers or `D-NN` ids in comments; only "see phase N";
  - nothing addressed to the reviewer;
  - TSDoc on exported symbols.
- **TypeScript strictly** (no `any`). WCAG 2.1 AA: `alt` stays on images. Every user-facing string is localized.
- **The Svelte 5 context rule.** Never destructure reactive accessors (`userData` is a stable reference; `userData.current` is read in place).
- **Code review checklist** in `.agents/code-review-checklist.md`.
- **Canonical package paradigm** applies only if a new `packages/<name>` is added. Do not add one.

## Standard Stack

### Core
| Library / Tool | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Supabase Storage render endpoint (`/storage/v1/render/image/public/<bucket>/<path>`) | hosted (Pro); local `imgproxy v3.26.0` + `storage-api v1.98.5` | Portrait renditions | Already decided (D-80); measured on staging (190.1.1-14) and locally (this session) [VERIFIED: local probe; CITED: 190.1.1-14 evidence] |
| `@supabase/storage-js` (via `@supabase/supabase-js`) | 2.119.2 (installed) | `upload(path, file, { cacheControl })` | In use. A `File` is sent as form data, and the field `cacheControl` becomes `max-age=<value>` on the server [VERIFIED: node_modules source + local probe] |
| k6 | 2.4.0, `grafana/k6:2.4.0@sha256:d41bb79c…7a276` | Load generation | Pinned by the existing harness; pulled in this container [VERIFIED: docker pull] |
| vitest | repo's | Unit tests (frontend, dev-seed, `infra/scripts`) | Existing |
| Playwright | 1.63 (repo pin) | E2E browser-cache check, journey-shape measurement | Existing |

No new npm package is needed. **No external package is installed by this phase.**

### Supporting
| Tool | Purpose | When to Use |
|---------|---------|-------------|
| `@openvaa/dev-seed` (`yarn db:seed --template <t> --allow-remote --project-id <uuid>`, `yarn db:seed:teardown --prefix <p> --allow-remote --project-id`) | Synthetic candidates at scale | Seeding the load project (locally and at session 1) |
| Supabase Auth Admin API (`auth.admin.createUser` with `email_confirm: true`, `deleteUser`) through the service client | Synthetic accounts | Account creation and teardown script; the pattern of `tests/tests/utils/supabaseAdminClient.ts` `registerWithGrants` |
| CDP (`page.context().newCDPSession(page)`, `Network.enable`) | Browser-cache proof in Chromium | The second results-page load check |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Second project + `PUBLIC_PROJECT_ID` override | Seed the 5,000 `load_` candidates into the **served** staging project, in their own election | No rollout needed, but the real staging project fills with 5,000 rows and accounts until teardown, and the voter app's other elections are unaffected only if the load election is separate. This is the fallback if the operator refuses the override. |
| Hand-written candidate k6 script | Trace replay through `journey-from-trace.mjs` | A trace cannot carry per-VU entity ids, versions or JWTs, and the extractor drops `/auth/v1/` and writes, by design. Use a trace only to *measure* the request shape per move (see Pattern 4). |
| `cacheControl: '31536000, immutable'` | `'31536000'` | `immutable` stops revalidation on reload in Firefox and Safari. Both forms were measured locally. If the hosted storage formats or refuses the compound value, fall back to `'31536000'` (session 1 checks a fresh upload's header). |

**Version verification:** No registry package is added. The k6 image digest was pulled and verified in this session (`Status: Downloaded newer image for grafana/k6@sha256:d41bb79cd8de…`).

## Package Legitimacy Audit

No external package is installed by this phase. The k6 image is already pinned by digest in `infra/scripts/load-check.sh`, and its digest was confirmed by `docker pull`.

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| (none added) | — | — | — | — | — | — |

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
PORTRAITS
 candidates.image {path, pathDark?} ──► parseStoredImage(stored, supabaseUrl)
        │                                   ├─ url        = …/storage/v1/object/public/public-assets/<path>   (full-image link)
        │                                   ├─ urlDark    = …/object/public/public-assets/<pathDark>
        │                                   └─ formats.thumbnail = { url: …/render/image/public/public-assets/<path>?width=100&height=100&resize=cover,
        │                                                            urlDark: …/render/…/<pathDark>?… }
        ▼
 EntityCard ─► Avatar(format="thumbnail") ─► Image ─► getImageUrl(dark) ─► <img src=render URL>
        │                                                                    │
        │                         browser HTTP cache (max-age from object) ◄─┤
        │                         Supabase Smart CDN (cf-cache-status) ◄─────┤
        │                                                    imgproxy (resize, WebP by Accept) ◄─ object
        └─ upload (contestant or admin): uploadEntityImage ─► storage.upload(path=<uuid>.<ext>, {cacheControl:'31536000, immutable'})

CANDIDATE LOAD (k6, one VU = one synthetic candidate per iteration)
 accounts file (email, entityId) + LOAD_CANDIDATE_PASSWORD (env) + publishable key (env)
   │
   ├─► GET  base/contestant/login/email                     (page; SSR)
   ├─► POST base/contestant/login/email  (form: email, password; Origin: base)
   │        └─ frontend server ─► Supabase Auth signInWithPassword (from the TASK's IP: the shared budget)
   │                           ─► claim_invitations, get_user_project_grants ─► Set-Cookie sb-<ref>-auth-token[.0/.1]
   ├─► GET  base/contestant… (follow 303; SSR; safeGetSession → Auth getUser per request)
   ├─ decode access_token from the cookie (base64- prefix, chunked) ─► Bearer for the RPCs
   ├─► profile: POST supabase/rest/v1/rpc/upsert_answers (info answers) + K autosave writes (1 s cadence)
   └─► per question i: GET base/…/questions/<q_i>/__data.json (navigation) + GET …__data.json?x-sveltekit-invalidated=… (199's refresh)
                       + POST supabase/rest/v1/rpc/upsert_answers {p_entity_type, p_entity_id, p_answers, p_expected_version}
                         └─ reply.updated_at = next expected version (read in memory, never written)
 summary.json ─► figure (per step: signin p95, save p95, page p95, errors, signin-success, dropped) ─► figure_sessions_per_minute
```

### Recommended Project Structure (new and changed files)
```
apps/frontend/src/lib/api/adapters/supabase/utils/
├── storageUrl.ts                # + thumbnail and dark thumbnail (render URL)
├── storageUrl.test.ts           # + cases
└── entityImageUpload.ts(.test)  # cacheControl constant
apps/frontend/src/lib/components/avatar/Avatar.svelte   # optional: fall back to the original when the thumbnail fails
apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.ts(.test)  # D-86
apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.ts(.test, .type.ts)  # bound saver
packages/app-shared/src/data/schemas/storedImage.schema.ts   # (suggested home) shared cache-control constant
packages/dev-seed/src/supabaseAdminClient.ts                 # uploadPortrait cacheControl; optional "no portraits"
packages/dev-seed/src/templates/load.ts (+ index, help)      # `load` template: N candidates, nominations, contestant settings
<dev-seed or infra>/load-accounts script                     # create/teardown synthetic accounts + grants + terms
infra/scripts/load-check.sh                                  # --add-host; local Supabase host; (optional) --no-relay
infra/scripts/load-check/candidate-journey.js                # new k6 script
infra/scripts/load-check/candidate-load-check.sh  (or a mode of load-check.sh)
infra/scripts/load-check/figure.mjs                          # bytes per journey; candidate figure
infra/scripts/load-check/README.md                           # SC5 documented commands
infra/scripts/load-check.test.ts                             # static tests of the new script, refusals
tests/tests/specs/voter/<new or existing>                    # browser-cache check
.planning/…/207-…/evidence/207-session-1.sh (+ selftest)     # the operator session script
```

### Pattern 1: The rendition URL in `parseStoredImage`
**What:** Add a `formats.thumbnail` built from the same path, with a fixed query.
```typescript
// Source: storageUrl.ts today + render URL measured locally and on staging
const THUMBNAIL_QUERY = 'width=100&height=100&resize=cover';
function toRenderUrl(p: string): string {
  return `${supabaseUrl}/storage/v1/render/image/public/public-assets/${p}?${THUMBNAIL_QUERY}`;
}
image.formats = { thumbnail: { url: toRenderUrl(stored.path), ...(stored.pathDark && { urlDark: toRenderUrl(stored.pathDark) }) } };
```
- **Size.** `Avatar` boxes are 50 px (`w-[3.125rem]`) and 44 px (`size="sm"`, sub-cards). One 100×100 rendition serves both at 2× DPR. Prefer one URL to two: the cost is counted per origin image, not per transformation (190.1.1-14 `RENDER_PRICE`), and one URL is one cache entry. At 3× DPR, 100 px is slightly soft. Accepting that is the decided size, so no `srcset` is needed.
- **`resize=cover`.** It matches `object-cover` in a square box. Locally it reports `resizing_type:fill` (center crop).
- **Dark variant.** `getImageUrl` reads `formatLevel.urlDark || image.urlDark`. Without a thumbnail `urlDark`, a dark-mode portrait would fall back to the **full** dark original. So `formats.thumbnail.urlDark` must be set whenever `pathDark` exists. `voter-dark-mode` exercises that path.
- **Format.** No `format` param. Supabase serves WebP to browsers that accept it (measured locally: 2,198 B WebP against 2,999 B JPEG). Quality stays at the default.
- **Where the change lands.** `parseStoredImage` also builds the `publisherLogo`, `poster`, election, question and constituency images (`parseImageColumn`). Adding `formats.thumbnail` to them is harmless: only `Avatar` asks for `thumbnail`, and nothing is transformed or billed until it is requested.
- **Unit tests.** About 26 literal URL expectations already sit in `storageUrl.test.ts`, `parseJsonbColumn.test.ts`, `supabaseDataProvider.test.ts` and `supabaseDataWriter.test.ts`. Those that `toEqual` a whole `Image` will need `formats` added. Planner: budget a task for that churn.

### Pattern 2: The upload cache lifetime
- The one upload site is `uploadEntityImage` in `apps/frontend/src/lib/api/adapters/supabase/utils/entityImageUpload.ts`, line 51: `{ cacheControl: '3600', upsert: true }`. It is used by `supabaseDataWriter` (portrait, logo, image answers) and `supabaseAdminWriter.uploadEntityImage`.
- Tests pin it at `entityImageUpload.test.ts:30` and `supabaseDataWriter.test.ts:659`.
- Change it to a named constant, e.g. `'31536000, immutable'`.
- Locally, a form-data upload with that value is served `cache-control: max-age=31536000, immutable` on `/object/public/…` **and** on `/render/image/…` [VERIFIED: local probe].
- Apply the same constant in dev-seed's `uploadPortrait` (`packages/dev-seed/src/supabaseAdminClient.ts:887`, which today takes the default `3600` through the raw-body path, `cache-control: max-age=3600`), so that a reseed of staging gets long-lived portraits.
- A shared home: `@openvaa/app-shared` beside `storedImage.schema.ts`. Both the frontend and dev-seed depend on app-shared; verify that dev-seed does before choosing.
- **No backfill.** An object's metadata changes only by re-uploading it, and a re-upload invalidates the CDN. Staging's smoke portraits (1001, seeded 2026-11-11 with `max-age=3600`) keep 1 hour. A reversible alternative exists (`db:seed:teardown --prefix smoke_` + reseed, about 15 min), but it is not needed for SC2: the CDN hit (`cf-cache-status: HIT`) is the header proof for existing objects, and a fresh upload proves the new header.

### Pattern 3: The autosave follow-up targets the staged entity (D-86)
**Root cause.** In `answerAutosave.svelte.ts`, `write()` loops `attempt(questionId)`, which calls `userData.saveAnswers([questionId])` on every pass. `saveAnswers` (`entityUserDataState.svelte.ts:464`) takes `#savedData` and `#draft` **when it is called**. The follow-up pass is called after the running write settles, so it binds to whatever entity is loaded then. Two cases follow:
- After `leaveEntity()` (the entity layout's `$effect` teardown, `[entityId=uuid]/+layout.svelte:161`), `saveAnswers` rejects with "saveAnswers called before user data loaded". The autosave reports `failed`, and the text stays only in the local draft.
- With another entity loaded, it reads that entity's draft of the question, which is usually empty. It "succeeds" with nothing sent, and the last edit is never stored.

**Minimal fix.**
1. In the store, add a bound saver that captures `saved` and `draft` now and enqueues later. For example:
   ```ts
   answerSaver = (): ((questionIds: ReadonlyArray<Id>) => Promise<SaveAnswersResult>) => {
     const saved = untrack(() => this.#savedData);
     const draft = untrack(() => this.#draft);
     return (questionIds) => saved
       ? this.#enqueue(() => this.#saveAnswersOf(saved, draft, questionIds))
       : Promise.reject(new Error('saveAnswers called before user data loaded'));
   };
   saveAnswers = (ids) => this.answerSaver()(ids);   // unchanged behaviour for every other caller
   ```
   Move the body of today's `saveAnswers` enqueue callback into `#saveAnswersOf`. It already uses `#isLoaded(key)` to merge only into a still-loaded entity, and `#removeSentUnchanged(draft, sent)` clears the captured draft's local storage, so after the fix the candidate returns to no unsaved change.
2. In the autosave, keep `targets: Map<Id, saver>`. `stage()` sets `targets.set(questionId, userData.answerSaver())` right after `userData.setAnswer`. `saveAgain()` does the same, since `handles()` already implies the loaded entity. `attempt()` calls `targets.get(questionId)!([questionId])`. Add `answerSaver` to the `Pick<…>` type and to `EntityUserDataState.type.ts`.

**Regression tests (red first).**
- `answerAutosave.svelte.test.ts`. Extend the fake with a `loaded` entity id. Its `saveAnswers` records the entity loaded *at call time*, and its `answerSaver()` records the entity loaded *at bind time*. Case: stage `q` on A, hold write 1, stage `q` again, switch `loaded` to B (and a second case to `undefined`), resolve write 1. Expect the follow-up write's entity to be A. On today's code it is B or a rejection, so the case is red.
- `entityUserDataState.svelte.test.ts`. A saver bound on A, called after `leaveEntity()` or after an `init` of B, calls `updateAnswers` with target A and A's drafted answer, and removes it from A's draft.

**Out of the minimal fix; check with a test.** The open-answer `Input` flushes its text `onDestroy`, so `stage` itself can run during the navigation. The comment on `infoChangeFor` says "the id is fixed … at the keystroke", but `setAnswer` writes into the draft loaded at `stage` time. In Svelte 5, child effects are torn down before the parent's teardown, so the page's flush is expected to run before the layout's `leaveEntity`. If a unit or E2E check shows otherwise, bind `setAnswer` in the same handle.

### Pattern 4: The candidate journey (k6), hand-written, with the request shape measured
- **Sign-in.** `POST {base}/contestant/login/email`, `Content-Type: application/x-www-form-urlencoded`, body `email=…&password=…`, header `Origin: {base}`. SvelteKit's form-action origin check refuses a post without a matching origin. The action redirects `303` to the contestant home. The k6 VU cookie jar keeps the `sb-<ref>-auth-token` cookies.
  - **Classify sign-in failures.** The action answers **400 `invalidCredentials` for any Auth error**, including a `429` rate limit (`passwordLogin.ts`: every `signInError` maps to 400). k6 therefore cannot tell throttling from bad credentials. The cause is read in the frontend log: `Contestant sign-in failed: <Auth message>`. CloudWatch on staging and the dev log locally; count the rate-limit messages.
- **Token for the RPCs.**
  - The cookie name is `sb-${new URL(PUBLIC_SUPABASE_URL).hostname.split('.')[0]}-auth-token`: `sb-cofbsatfrdysyphajsky-auth-token` on staging, `sb-127-auth-token` locally (`universal.ts`).
  - The value may be split into `.0`, `.1` chunks and carries a `base64-` prefix (base64url JSON with `access_token`) [ASSUMED: @supabase/ssr cookie encoding; verify in the local dry run].
  - Decode with `k6/encoding` `b64decode(…, 'rawurl', 's')`.
  - The token is the user's own JWT (role `authenticated`), never a service key.
- **Saves.** `POST {supabase}/rest/v1/rpc/upsert_answers` with `apikey: <publishable>`, `Authorization: Bearer <user JWT>`, and body `{ p_entity_type:'candidate', p_entity_id, p_answers:{<qid>:{value}}, p_expected_version, p_overwrite? }`.
  - Check the exact parameter list against `supabaseDataWriter.ts:711`; `p_overwrite` is passed there.
  - The reply's `updated_at` is the next `p_expected_version`. Read it with a per-request `responseType: 'text'` override (bodies stay discarded globally), and keep it in VU memory only.
  - The first version comes from `get_entity_user_data` (RPC, `supabaseDataWriter.ts:594`) or from the first reply.
  - A `changed` refusal (OV007) means a version mix-up in the script and counts as an error.
- **Profile save.** On the profile page the candidate's Save stores the info-question answers through `upsert_answers`. Long text autosaves through the same RPC, after typing pauses for `TEXTAREA_COMMIT_DELAY_MS = 1000` (`apps/frontend/src/lib/components/input/shared.ts:35`), with at most one running write and one follow-up per question. Model K autosaves per long text (e.g. 3), 1–3 s apart. The image upload is left out: a hosted Storage write per VU is not the launch-day bottleneck and would bill and leave objects.
- **Per question move.**
  - One client navigation (SvelteKit `__data.json` for the question route, if its server loads run).
  - Phase 199's extra background entity request (`…/__data.json?x-sveltekit-invalidated=…`).
  - One `upsert_answers` on Save.
  - **Measure the exact set** before writing the script. Run the `contestant-journey` path locally under Playwright with `page.on('request')`, or a trace through `journey-from-trace.mjs` just to list the URLs, and record the counts per move: `__data.json` (with and without `x-sveltekit-invalidated`), RPCs, REST reads. Commit the counts beside the script as the "journey shape", and make a static test assert the script sends that shape.
- **Think time and session.** A question every ~15 s (assumption) over the template's Q opinion questions. One iteration is one candidate session.
- **Scenarios.** `constant-arrival-rate` steps in **sign-ins per minute** (sessions per minute), like the voter script's steps.
  - D-83 peak = 5,000 × 0.20 / 60 × 3 = **50 per minute**.
  - Suggested steps: `10,25,50,75` (and a `--max-rate` cap).
  - Concurrency ≈ rate × session length: with Q = 20 at 15 s, a session lasts about 5–6 min, so about 300 VUs at 50/min. Size `preAllocatedVUs` from session length, not request count.
- **Thresholds per step (recommendations, [ASSUMED] values).**
  - sign-in (form action) p95 < 2000 ms (bcrypt + claim + grants);
  - save RPC p95 < 1000 ms;
  - page and `__data.json` p95 < 1000 ms;
  - `http_req_failed` < 1 %;
  - sign-in success (303 to the home) ≥ 99 %;
  - dropped iterations = 0.
  - The figure: the highest step that met them all with every step below it.
- **The account pool.** Each iteration takes the next account (`exec.scenario.iterationInTest` modulo N). One account signs in at most once per run unless N < total iterations. 5,000 accounts cover ≈ 50/min × 4 steps × 5 min = 1,000 sessions with room to spare.

### Pattern 5: Harness changes that keep the refusals
- **Keep:**
  - the allow-list of targets (`https://staging.openvaa.org` with `--confirm-target`, or `http://host.docker.internal:<port>`);
  - the refusal of a secret key, a service-role or unreadable JWT, and the retired `SUPABASE_ANON_KEY`;
  - "no response body or header written";
  - the existing `--out`;
  - `/auth/v1/` and `/functions/v1/` refused for **k6-direct** requests (the candidate sign-in goes through the base host's form action).
- **Add:**
  1. `--add-host host.docker.internal:host-gateway` on `docker run`. Without it, the name does not resolve inside the k6 container on Linux; with it, it resolves to `172.17.0.1` [VERIFIED here]. Docker Desktop honours the flag too [ASSUMED].
  2. For a local base only, admit **exactly** `http://host.docker.internal:54321` as the Supabase origin, both in `JOURNEY_CHECK_JS` and in the k6 scripts' host checks. Today `voter-journey.js` refuses any data request that is not `https://<ref>.supabase.co`. Add self-test cases: the local Supabase is admitted for a local base and refused for the staging base; any other port is refused.
  3. The candidate script's own allow-list:
     - base host: GET pages and `__data.json`, and a POST only to `/contestant/login/email`;
     - Supabase host: POST only to `/rest/v1/rpc/{upsert_answers,get_entity_user_data,…}` from a fixed list, and GET `/rest/v1/…` reads;
     - refused: `/auth/v1/`, `/functions/v1/`, `/storage/v1/` writes, `/api/usage`.
  4. The password reaches k6 like the key: `-e LOAD_CANDIDATE_PASSWORD` named without a value. The accounts file (emails and entity ids, generated, never committed) is mounted read-only. The wrapper refuses an accounts file inside the repository working tree, or adds `infra/scripts/load-check/*.accounts.*` to `.gitignore`.
  5. Egress per journey for PERF-04: `figure.mjs` prints `bytes_received_per_journey=<data_received.count / iterations.count>` (the 188-18 method: 11.72 GB / 387 ≈ 30.3 MB). For the portrait share, the voter script can add a k6 `Counter` of `Content-Length` on `/storage/v1/` responses (headers are readable with bodies discarded) → `storage_bytes_per_journey=`.
  6. Optional `--no-relay` for the voter script. An egress-only re-measure then needs no `ANALYTICS_PROVIDER=log` override, and no synthetic `answer` event reaches staging's PostHog.
  7. The renditions journey. Either re-record `staging-journey.json` at session 1 (the 188-18 Task 1 method: a deployed voter smoke run with `--trace on`, then `journey-from-trace.mjs`), or derive `staging-journey.json` deterministically by rewriting each `/storage/v1/object/public/public-assets/<p>` to the render URL with the same query. Recommend the agent commits the derived file (and a test that it holds 50 render URLs and no `/object/public/`), and the operator re-records at session 1 as the authoritative check. The browser sends `Accept: image/webp`; k6 does not, so k6 measures the JPEG upper bound (~3.4 KB at 100 px).

### Anti-Patterns to Avoid
- **Fronting the bucket with CloudFront.** Rejected by D-80, with its costs measured.
- **A rendition size per `Avatar` size** (88 and 100). It doubles the cache entries for no saving.
- **`page.route()` / `context.route()` in the browser-cache test.** Playwright disables the HTTP cache when routing is enabled [CITED: Playwright docs, "Enabling routing disables http cache"; ASSUMED still current]. Use CDP `Network.responseReceived` (`response.fromDiskCache` / `fromMemoryCache`) or `Network.requestServedFromCache` instead.
- **Letting k6 call `/auth/v1/token` directly.** It moves the sign-in budget to the generator's IP and measures the wrong limit.
- **Recording any response body or cookie.** The JWT is decoded in memory and never printed. Do not `console.log` responses in k6.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Image resizing / WebP | A resize Edge Function or a build step | Supabase render endpoint | Hosted, cached by Smart CDN, invalidated with the object |
| CDN invalidation for portraits | Purge logic | Fresh UUID path per upload | No object changes under its URL |
| Load generation | A Node script with `fetch` | k6 (pinned) | Open-model arrival rate, per-step thresholds, dropped-iteration metric already proven |
| User creation | SQL inserts into `auth.users` + `auth.identities` | Auth Admin API `createUser({ email, password, email_confirm: true })` | GoTrue internals (identities, NULL token columns, `seed.sql`'s own workaround) |
| Grants and terms acceptance | New SQL | The `forceRegister` path of `tests/tests/utils/supabaseAdminClient.ts` (`grantEntityToUser`, `insertTermsOfUseAcceptance`) moved or mirrored into dev-seed | Same rows the app expects |
| Hosted setting change | Dashboard edit | `auth_rate_limits` in `infra/envs/staging/supabase/terraform.tfvars` + hand plan/apply | Single writer rule |

**Key insight:** every hosted-facing piece already has a repository mechanism (the hand apply with `environment_overrides`, dev-seed `--allow-remote --project-id`, the Supabase root's `auth_rate_limits`). The phase connects them and adds no new mechanism.

## The staging copy (D-84): is a second project safe?

- **Data isolation: yes.** Every row carries `project_id`, RLS and RPCs take `p_project_id`, and storage paths begin with the project id. dev-seed seeds a named project (`--allow-remote --project-id`).
  - `ensureProject(projectId)` in `packages/dev-seed/src/supabaseAdminClient.ts:702` creates the `projects` row (on account `…0001`, which `bootstrap.sql` created on staging) and its `app_settings`. The seed CLI does **not** call it today, so the load template or the accounts script must call it.
  - An account-scope grant on account `…0001` would reach the load project; note it in the evidence.
- **The catch.** The staging frontend serves exactly one project: `PUBLIC_PROJECT_ID`, a task environment value with no fallback (CLAUDE.md). A candidate of a second project signing in at `staging.openvaa.org` would find no entity in project `…0001` (`get_user_entities(p_project_id)`), so the journey would not exercise the contestant app.
- **The way through.** `PUBLIC_PROJECT_ID` is read at runtime (`$app/env/public`; `infra/envs/staging/aws/terraform.tfvars` lists it among `environment_values`). The staging AWS root accepts it as a one-observation override:
  ```
  -var 'environment_overrides={PUBLIC_PROJECT_ID="<load project uuid>"}'
  ```
  This is the same hand-apply mechanism that 188-18 used for `ANALYTICS_PROVIDER="log"`; see `infra/envs/staging/aws/README.md` observations of 2026-11-19. During the override, staging serves the load project to everyone, and the deployed smoke gate (which expects `…0001`) fails until the restore. A plain apply with the digest alone restores it.
- **Recommendation.** Use the second project with the override, as D-84 intends: the real staging project stays clean, and the teardown is "delete users, run the prefix teardown, delete the project row". The fallback, for the operator to choose at the session, is the served project with a `load_` prefix and a separate election (no rollout; the rows are visible on staging until teardown).
- **Seeding 5,000 candidates without portraits.**
  - Writer pass 4 uploads a portrait for **every** candidate at about 2 a second (smoke: 1001 in about 15 min), so 5,000 would take about 40+ min, add 5,000 billable origin images if ever transformed, and serve no purpose in a candidate journey.
  - Add a template switch (e.g. `portraits: false`) honoured by `Writer.write` pass 4, or a CLI flag. The planner verifies the template type in `packages/dev-seed/src/template/types.ts`.
- **Accounts.**
  - `createUser({ email, password, email_confirm: true })` per candidate, then the entity `editor` grant and the terms-of-use acceptance, so the contestant app does not stop the session at the terms gate.
  - Addresses must **not** be in `openvaa.test`: `infra/scripts/check-seed.sql` fails on that domain. Use a prefix that `removeUsersByEmailPrefix` can target (≥ 8 characters), e.g. `load-207-NNNN@<domain>`.
  - The domain: a subdomain of the staging domain with no MX, or `example.org`. Whether hosted GoTrue's admin create accepts it is [ASSUMED]; create one account first and read its status.
  - `password_hibp_enabled: true` on staging: use one random strong password per run (`openssl rand -base64 24`), held in the shell only.
  - About 5,000 sequential creates at an assumed 0.2–0.5 s each is 15–40 min; use a small concurrency (4).
  - Teardown: `deleteUser` per account (grants cascade), then `db:seed:teardown --prefix load_ --allow-remote --project-id <load>`, then delete the project's `app_settings` and `projects` rows. `projects` is not in the teardown's allowed tables, so use a service-client delete or a SQL line.

## The likely limit: the sign-in budget

- **Which IP Auth sees.** Password sign-in runs on the frontend server (`passwordLoginAction.ts` → `passwordLogin.ts`). Auth sees the Fargate task's public IP (`infra/modules/frontend-service/service.tf:108 assign_public_ip = true`). There is one task at the floor (`task_floor = 1`, `task_ceiling = 2`, `cpu_target_percent` default 60).
- **The repository already names this as open.** In `apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md`: "the email sign-in, made by the frontend server, likely shares the frontend server's budget … Before a hosted project goes live, check which address its auth service counts these sign-ins under". The same doc says the header that would key the limit per client cannot be set on hosted.
- **The budget.**
  - The module's default `rate_limit_otp = 30` (`infra/modules/supabase/variables.tf:49`), documented in `hosted-settings/+page.md` as the "Auth: rate limits" row. The mapping of `config.toml`'s `sign_in_sign_ups` to the Management API's `rate_limit_otp` is [ASSUMED].
  - D-83's peak is 250 sign-ins per 5 minutes.
  - `rate_limit_token_refresh = 150` per 5 min applies to session refreshes made by the server. One refresh per candidate-hour stays under it at D-83's scale (about 83 per 5 min) [ASSUMED].
- **Local evidence.** Local GoTrue shows `GOTRUE_RATE_LIMIT_OTP=30` and `TOKEN_REFRESH=150`, but enforced nothing: 175 wrong-password grants in about a minute gave 175 × `400`, no `429`. The local dry run therefore **cannot** reveal this limit, and the plan must not claim it does.
- **The real launch path.** The launch-day first sign-in is an **invitation link** (`account-access` mail → `/auth/confirm` POST → `verifyOtp` on the server), then the set-password gate. That path spends `rate_limit_verify` (30 / 5 min), again from the server's IP. The password journey is the returning-candidate path. See Open Question 2.
- **Mitigation for LOAD-06** (session 2): raise `rate_limit_otp` (and `rate_limit_verify` if the link path is measured) in `infra/envs/staging/supabase/terraform.tfvars` as `auth_rate_limits = { rate_limit_otp = <N> }`, plan and apply that root by hand, read back through `GET /v1/projects/{ref}/config/auth` (the path `infra/scripts/probe/sources.mjs` uses), and re-run the same command. Code alternatives (more tasks, so more IPs; or browser-side sign-in) are fragile or architectural. Prefer the setting.

## Runtime State Inventory

Not a rename or refactor phase. For the hosted state the session creates, the planner needs these:

| Category | Items | Action Required |
|----------|-------|-----------------|
| Stored data | The load project (projects + app_settings rows, 5,000 `load_` candidates, nominations, grants, terms rows) on the staging database; staging's 1001 `smoke_` portraits keep `max-age=3600` | Teardown at the session's end (users → prefix teardown → project rows); no portrait backfill |
| Live service config | ECS task definition revision with `PUBLIC_PROJECT_ID` override during the run; possibly `auth_rate_limits` after session 2 | Restore by a plain hand apply with the digest; a rate-limit change stays (recorded) |
| OS-registered state | None: verified, k6 runs in a throwaway container (`--rm`) | none |
| Secrets/env vars | `SUPABASE_SECRET_KEY` (accounts and seed only), `SUPABASE_PUBLISHABLE_KEY`, `LOAD_CANDIDATE_PASSWORD` (k6), AWS SSO session | Shell-only; never written; unset after use |
| Build artifacts | The generated accounts file (emails + entity ids) | In a `mktemp -d` dir of mode 700 outside the repo; deleted at the end |

## Common Pitfalls

### Pitfall 1: The dark-mode thumbnail falls back to the full original
**What goes wrong:** `formats.thumbnail` without `urlDark` makes `getImageUrl({dark:true})` pick `image.urlDark`, the full-size original.
**How to avoid:** Set the thumbnail `urlDark` whenever `pathDark` exists, and add a unit test with `pathDark`.

### Pitfall 2: A deployment without image transformations loses every portrait
**What goes wrong:** On a Free-plan project, or a self-hosted stack with `[storage.image_transformation]` off, the render URL fails. `Avatar.handleImgError` then shows initials, with no error anywhere.
**How to avoid:** Make `Avatar` retry with the original (`format` dropped) once before falling back to initials, and add a component test. Say in the deployment docs that renditions need image transformations (Pro plan or above on hosted; `enabled = true` locally, as `config.toml:149` has it).

### Pitfall 3: The local dry run cannot reach Supabase, or the dev server
**What goes wrong:** On Linux Docker, `host.docker.internal` does not resolve without `--add-host`. A dev server bound to `127.0.0.1` is unreachable from the bridge (`172.17.0.1`). The harness refuses `http://…:54321` as a data host.
**How to avoid:** Add `--add-host host.docker.internal:host-gateway`. Start the dev server with `--host 0.0.0.0` (or `172.17.0.1`), `FRONTEND_PORT=<port>`, `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=host.docker.internal`, and `PUBLIC_PROJECT_ID=<local load project>`. Add the local Supabase-host rule.

### Pitfall 4: A rate-limited sign-in looks like bad credentials
**What goes wrong:** The form action answers 400 for every Auth error.
**How to avoid:** Add a k6 check on the 303. In the evidence, count `Contestant sign-in failed:` lines by message: CloudWatch Logs Insights on the service's log group on staging (`terraform output log_group_name`), the dev log locally. Make sign-in success a threshold.

### Pitfall 5: The CSRF origin check refuses the form post
**What goes wrong:** SvelteKit refuses a form-encoded POST whose `Origin` differs from the app's origin.
**How to avoid:** Send `Origin: <base>` on the POST. Staging's `ORIGIN` is `https://staging.openvaa.org`. Locally the origin is the `Host` the request names, `host.docker.internal:<port>` [ASSUMED for dev; verify in the dry run].

### Pitfall 6: Version-guard refusals (OV007) inflate the error rate
**What goes wrong:** `upsert_answers` refuses a stale `p_expected_version`.
**How to avoid:** Chain `updated_at` from each reply. Never run two VUs on the same account at once: take accounts from a pool by iteration index, and keep the pool larger than the concurrent sessions.

### Pitfall 7: The generator is the bound
**What goes wrong:** 188-18's generator moved about 160 Mbit/s at 40 journeys a minute, almost all of it portraits.
**How to avoid:** The candidate journey has no portraits, so this is less likely. Still record `docker stats` and `netstat -ib` each minute, as the README says. On a Linux operator machine use `ip -s link`.

### Pitfall 8: The voter egress re-measure posts relay events to PostHog
**What goes wrong:** The voter replay posts relay batches.
**How to avoid:** Use `--no-relay` for the egress-only measure, or the 188-18 `ANALYTICS_PROVIDER="log"` override.

### Pitfall 9: The browser-cache test is a false pass
**What goes wrong:** With `max-age=3600` the second load is cached too, so caching alone does not show the change. The discriminating facts are that the requests are **render** URLs (small bytes) and that the second load shows `fromDiskCache` or `fromMemoryCache`.
**How to avoid:** Assert both: every portrait request of load 1 is `/render/image/` with `content-type: image/*` and `content-length` < 20 kB, and load 2 makes zero network fetches for them (CDP). Do not install routes in that context.

### Pitfall 10: Seeding 5,000 portraits by accident
**What goes wrong:** Writer pass 4 uploads a portrait for every candidate.
**How to avoid:** The template switch (see § The staging copy).

### Pitfall 11: Account-scope grants reach the load project
**What goes wrong:** It sits on account `…0001`, so any account-scope grant there also reaches the load project.
**How to avoid:** Record it, and tear the project down after the run.

## Code Examples

### Local render probe (what this research ran; reproducible)
```bash
# upload a portrait to local public-assets with the long cache value, then read both URLs
curl -X POST "$SUPABASE_URL/storage/v1/object/public-assets/$P" -H "Authorization: Bearer $KEY" -H "apikey: $KEY" \
  -H "x-upsert: true" --form-string "cacheControl=31536000, immutable" -F "file=@portrait-17.jpg;type=image/jpeg"
curl -sD - -o /dev/null "$SUPABASE_URL/storage/v1/render/image/public/public-assets/$P?width=100&height=100&resize=cover"
# → 200, content-type image/jpeg, content-length 2999, cache-control: max-age=31536000, immutable,
#   x-transformations: height:100,width:100,resizing_type:fill ; with Accept: image/webp → 2198 B image/webp
```
The probe objects were removed afterwards (`storage.objects` count under `207-probe/` = 0).

### Local candidate dry run (command shape)
```bash
openvaa-stack-up
# seed the local load project (small N) and create its accounts (local secret key from .env)
yarn db:seed --template load --project-id <local load uuid> --seed 207
LOAD_CANDIDATE_PASSWORD=$(openssl rand -base64 24) <accounts script> create --project-id <uuid> --count 20 --out "$L/accounts.json"
FRONTEND_PORT=5275 PUBLIC_PROJECT_ID=<uuid> ANALYTICS_PROVIDER=log \
  __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=host.docker.internal \
  yarn workspace @openvaa/frontend dev --host 0.0.0.0 &
SUPABASE_PUBLISHABLE_KEY=<local publishable> LOAD_CANDIDATE_PASSWORD=… \
  infra/scripts/load-check/candidate-load-check.sh --base-url http://host.docker.internal:5275 \
  --accounts "$L/accounts.json" --steps 2,4 --step-seconds 60 --max-rate 5 --out "$L/run"
<accounts script> teardown --project-id <uuid>; yarn db:seed:teardown --prefix load_ --project-id <uuid>
```
Run it under the E2E lock (`flock "$HOME/.openvaa-e2e-v2.lock"`), so that it does not load the shared stack during another plan's E2E run. Vite dev mode measures nothing about capacity. The dry run proves the script's correctness: the 303 sign-ins, the 200 saves, version chaining, no OV007, the expected request counts, the figure printed. Optionally run the production build (`yarn workspace @openvaa/frontend build`, then `node build` with the same environment) for a closer shape.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Original portraits (~0.56 MB) in a 50 px box | 100×100 rendition (~3.4 KB JPEG, ~2.2 KB WebP) | This phase | 28.5 MB → ~0.17 MB a voter journey (190.1.1-14) |
| `max-age=3600` on uploads | `max-age=31536000, immutable` | This phase | Returning voters hit the browser cache beyond an hour (new uploads only) |
| Anonymous voter-only load check | + authenticated candidate journey | This phase | First measurement of Auth and the save RPCs under load |

**Deprecated or outdated:** `SUPABASE_ANON_KEY` (already refused by the wrapper); staging runs on publishable and secret keys (`legacy_api_keys_enabled = false`).

## Phase 202's served column walk (what the operator does on staging)

Staging is an **`en` build** (no overlay), project `00000000-0000-0000-0000-000000000001`, ref `cofbsatfrdysyphajsky`. The walk needs a `postgres` connection (the libpq `PG*` variables of the Supabase runbook, `PGPASSWORD` in the shell). Steps:
1. Read `SELECT default_locale FROM public.projects WHERE id='…0001'` (expected `en`) and `/api/health` (build SHA).
2. Insert a temporary election in project `…0001` whose `name` is `{"fi":"Kokeiluvaali FI","sv":"Provval SV"}` (no `en`), with every NOT NULL column filled and a fixed id recorded for the restore. 202-05 Task 2, step 2, has the column list.
3. Set the column to `fi`. Wait 65 s (60 s memo). `curl https://staging.openvaa.org/` twice: the HTML shows `defaultLocale:"fi"`, and `/en/` shows `Kokeiluvaali FI`. The disagreement line (`but this build's base locale is`, naming `fi` and `en`) is logged once, in CloudWatch.
4. Set the column to `sv`. Wait 65 s. `/` shows `defaultLocale:"sv"`, `/en/` shows `Provval SV`, and a new disagreement line names `sv`.
5. Set it back to `en`. Wait 65 s. `defaultLocale:"en"`, and **no** new disagreement line (the column agrees with the build).
6. Delete the election, read back both `SELECT`s, and read the deployed smoke run or `/api/health`.

Do it **outside** the `PUBLIC_PROJECT_ID` override window, against the real project. The data half and the `fi`-overlay half are already green (`202-05-column-walk.md`, `waveB-202-05-fi`). Alternative: the agent can make the **local** `fi`-overlay walk (202-05 Task 2 exactly) in this container, which removes the database writes from the operator sitting. D-87 places it on staging, so keep the staging walk unless the planner and operator agree to the local one.

## The operator session 1 script: contents

A bash script in the phase's `evidence/` directory, with a `--self-test` that stubs `aws`, `terraform`, `curl` and `docker`. It writes `key=value` record lines in the 188-18 and 190.1.1-14 style, reads every exit status on its own line, and writes no secret. In order:

| # | Step | Needs | Record |
|---|------|-------|--------|
| 0 | Preconditions: `aws sts get-caller-identity` (account `471112560111`), `terraform version` 1.17.2, k6 image pull by digest, the deploy SHA equals HEAD of the branch, no deploy run active (`gh run list --workflow deploy.yml`) | AWS SSO, `gh` | `ACCOUNT_OK`, `K6_DIGEST_OK`, `NO_RUN_ACTIVE` |
| 1 | Deploy: push the phase's commit to `deploy/staging` and approve the `staging` environment job. The pipeline builds the image and applies `envs/staging/aws` (the D-87 "Terraform apply"). Then read `/api/health` twice, 30 s apart | GitHub rights (reviewer of the `staging` environment) | `DEPLOY_RUN_ID`, `SERVED_BUILD`, `ROLLOUT=COMPLETED` (`aws ecs describe-services`) |
| 2 | Configuration: `terraform output` (cluster, service, `task_definition_arn`, `log_group_name`, `distribution_id`); `aws ecs describe-services` (desired and running count, task definition); `aws ecs describe-task-definition` (cpu 512, memory 1024, `PUBLIC_PROJECT_ID`); tfvars floor 1, ceiling 2, cpu target 60; Supabase plan (Pro, 188-09), compute add-on (dashboard, or `GET /v1/projects/{ref}/billing/addons` [ASSUMED path]), PostgREST settings (`GET /v1/projects/{ref}/postgrest`: `db_pool`, `max_rows` [db_pool field ASSUMED]), pooler (`GET /v1/projects/{ref}/config/database/pooler` [ASSUMED path]), auth rate limits (`GET /v1/projects/{ref}/config/auth`: `rate_limit_*`) | AWS SSO; `SUPABASE_ACCESS_TOKEN` (read-only use) | One line per value (D-85) |
| 3 | Headers (PERF-04): on the served results page's thumbnails (from the re-recorded or derived journey), two passes ≥ 60 s apart, curling each render URL for status, bytes, `content-type`, `cache-control`, `cf-cache-status`. Upload one fresh portrait as the smoke contestant (contestant app) and read its object and render headers | none (public reads); the smoke contestant's credentials from the keychain for the upload | `RENDER_STATUS`, `CDN_STATUS_P2=HIT:n`, `CACHE_CONTROL_NEW_UPLOAD=max-age=31536000, immutable` |
| 4 | Egress: re-record the voter journey (deployed voter smoke `--trace on` → `journey-from-trace.mjs`, 188-18 Task 1), check 50 render URLs and 0 `/object/public/`, then `load-check.sh --no-relay --steps 2 --step-seconds 120 --max-rate 40` | publishable key in the shell | `bytes_received_per_journey` and `storage_bytes_per_journey` against 30.3 MB (188-18) |
| 5 | Load project: `ensureProject`, then `yarn db:seed --template load --allow-remote --project-id <load uuid>` (no portraits), then the accounts script `create --count 5000`; one sign-in probe through the frontend is not possible yet (override not on), so read one account's existence | `SUPABASE_SECRET_KEY`, `SUPABASE_URL` exported (dev-seed reads `.env` otherwise: the Step 22 warning) | `LOAD_PROJECT_ID`, `SEED_EXIT`, `ACCOUNTS_CREATED=5000` |
| 6 | Override: `scripts/running-image-digest.sh`, then a hand plan of `envs/staging/aws` with `-var image_digest=<running> -var 'environment_overrides={PUBLIC_PROJECT_ID="<load uuid>"}'`. The plan must read only the task definition replaced and the service updated. Apply, then wait for stability | AWS SSO | `OVERRIDE_PLAN_LINE`, `OVERRIDE_TASKDEF` |
| 7 | The candidate load: `candidate-load-check.sh --base-url https://staging.openvaa.org --confirm-target … --accounts … --steps 10,25,50,75 --max-rate 75`, with the generator log each minute and the ECS CPU and memory per step (CloudWatch `aws cloudwatch get-metric-statistics`); count the `Contestant sign-in failed:` messages per step in CloudWatch Logs Insights | AWS SSO, publishable key, `LOAD_CANDIDATE_PASSWORD` | Per-step lines, `figure_sessions_per_minute`, the bound (Auth / task CPU / DB / generator), D-83 assumptions beside it |
| 8 | Restore: a plain hand apply with the digest alone, then a plan that reads `No changes`, then the deployed smoke run green | AWS SSO, smoke credentials | `RESTORE_PLAN=No changes`, `SMOKE_EXIT=0` |
| 9 | Teardown: the accounts script `teardown`, then `db:seed:teardown --prefix load_ --allow-remote --project-id`, then delete the project rows; `check-seed.sql` → 0 | secret key; `PG*` | `ACCOUNTS_REMOVED`, `TEARDOWN_EXIT`, `CHECK_SEED_EXIT=0` |
| 10 | Phase 202's column walk (above) | `PG*` (postgres) | the walk's lines |
| 11 | Decision: is `figure ≥ 50/min`? If not, name the bound for the `--gaps` round (D-88) | — | `LOAD06_NEEDED=yes|no` |

**Steps that need the operator's AWS credentials:** 0, 1 (the ECS read-back), 2, 6, 7 (CloudWatch reads), 8. GitHub environment approval: 1. A Supabase access token (read-only use): 2. The secret key: 5 and 9. A postgres connection: 9 and 10. Steps 3 and 4 need only public reads and the publishable key.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The `sign_in_sign_ups` budget is the Management API's `rate_limit_otp`, and hosted Auth keys it on the caller's IP, so the server IP is shared | The likely limit | The mitigation key is wrong; session 2 reads `/config/auth` and the log message to confirm |
| A2 | `@supabase/ssr` cookie value format (`base64-` prefix, `.0`/`.1` chunks) | Pattern 4 | The k6 token decode fails; caught in the local dry run |
| A3 | Hosted storage formats `cacheControl: '31536000, immutable'` as locally (`max-age=31536000, immutable`) | Pattern 2 | Header differs; fall back to `'31536000'`; session 1 step 3 reads it |
| A4 | Hosted GoTrue admin `createUser` accepts the chosen synthetic domain and is not rate-limited for 5,000 creates | Staging copy | Account creation stalls; create in batches; probe one first |
| A5 | Threshold values (sign-in p95 2 s, saves 1 s) and the think time (15 s a question, Q opinion questions) | Pattern 4 | The figure's meaning shifts; values are parameters, recorded beside the result |
| A6 | Management API paths for billing add-ons and the pooler, and the `db_pool` field | Session script | The operator reads them from the dashboard instead |
| A7 | Playwright disables the HTTP cache when routing is enabled (still current) | Anti-patterns | The test fails to observe the cache; CDP shows it |
| A8 | Docker Desktop accepts `--add-host host.docker.internal:host-gateway` (operator's macOS) | Pattern 5 | The operator's local dry run fails; make the flag Linux-only |
| A9 | One token refresh per candidate-hour stays under `rate_limit_token_refresh = 150` per 5 min at D-83 scale | The likely limit | Long sessions on launch day are throttled; the k6 sessions are short and do not exercise refreshes |
| A10 | SvelteKit dev reads the form-action origin from the request's `Host`, so `Origin: http://host.docker.internal:<port>` passes | Pitfall 5 | Local sign-ins are refused; set `ORIGIN` for the dev server |

## Open Questions (RESOLVED)

1. **Second project with the override, or the served project?**
   - What we know: isolation by `project_id` is sound. The frontend serves one project. The override is a proven one-observation mechanism.
   - What's unclear: the operator's appetite for two extra rollouts. (Staging is serving no real voters.)
   - Recommendation: plan the override path. Put the served-project fallback in the session script as an alternate branch, and let the operator choose at step 5.
   - **RESOLVED (planning, 2026-12-05):** the override path is primary; `--copy served` is the alternate branch of `207-session-1.sh` using the `load-served` template (no settings written) with a settings checksum; the operator picks at 207-09 Task 1.
2. **Should the first-sign-in (invitation link) path be loaded too?**
   - What we know: the launch burst is invitation-driven. `/auth/confirm` POST → `verifyOtp` from the server spends `rate_limit_verify`. Links can be minted without mail through the Admin API `generateLink` in the accounts script, with the secret key held only by that script, and handed to k6 as `token_hash` values.
   - What's unclear: whether the operator wants that scope, and whether `generateLink` on hosted sends nothing while the send-email hook is on [ASSUMED: it does not send].
   - Recommendation: build the password journey (D-82). Add an optional `--first-sign-in` variant only if cheap. In any case, record in the evidence that `rate_limit_verify` has the same per-server-IP shape, and raise it together with `rate_limit_otp` in any LOAD-06 change.
   - **RESOLVED (planning, 2026-12-05):** included as an optional, separately switchable step, off by default: `load-accounts create --link-tokens` (207-05) and `--first-sign-in` on the candidate wrapper and the session script (207-07, 207-08).
3. **Whether the peak in D-83 holds.** The operator confirms it at session 1. The steps are arguments, so a different peak changes no code.
   - **RESOLVED (planning, 2026-12-05):** parameterised (`--candidates`, `--first-hour-share`, `--peak-factor` → `PEAK_PER_MINUTE`, default 50); confirmed by the operator at 207-09 Task 1 and session step 0.
4. **The exact request set per question move** (the number of `__data.json` per move, and whether the protected layout's server load reruns). Measure it locally first (Pattern 4) and commit the counts as the journey shape.
   - **RESOLVED (planning, 2026-12-05):** 207-07 Task 1 measures it in a real browser before the k6 script is written and commits `candidate-journey-shape.json`, which the script reads.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker daemon | k6, local stack | ✓ after `openvaa-stack-up` (started in this session; it is running) | — | — |
| Local Supabase incl. imgproxy | Render proof, dry runs | ✓ | storage-api v1.98.5, imgproxy v3.26.0 | — |
| k6 image (pinned digest) | Load runs | ✓ pulled | 2.4.0 | — |
| `host.docker.internal` inside a container | Local dry run | ✓ only with `--add-host …:host-gateway` (→ 172.17.0.1) | — | `--network host` + `--add-host host.docker.internal:127.0.0.1` |
| Node 24 | Wrapper checks, figure | ✓ | /opt/node24 | — |
| AWS CLI, Terraform 1.17.2, SSO | Session 1 | ✗ here (operator machine only) | — | none; operator |
| `supabase.com` docs | Verification | ✗ (not in this session's allowed network) | — | Repository evidence (190.1.1-14) and local measurement used instead |

**Missing dependencies with no fallback:** none for the agent plans. Session 1 needs the operator's machine.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest (frontend, dev-seed, `infra/scripts` via `infra/vitest.config.ts`); Playwright 1.63 for E2E |
| Config file | `apps/frontend/vite.config.*` / `infra/vitest.config.ts` / `tests/playwright.config.ts` |
| Quick run command | `yarn workspace @openvaa/frontend vitest run <file>`; `yarn test:unit:infra`; `yarn workspace @openvaa/dev-seed test:unit`; `infra/scripts/load-check.sh --self-test` |
| Full suite command | `yarn test:unit`; the phase's full E2E run `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/207-full --no-db-reset --no-watch` |

### Phase Requirements → Test Map
| Req / SC | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| PERF-04 / SC1 | `parseStoredImage` fills thumbnail + dark thumbnail render URLs; `url` unchanged | unit | `yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase/utils/storageUrl.test.ts` | ✅ (extend) |
| PERF-04 / SC1 | Upload uses the long immutable `cacheControl` (contestant and admin paths) | unit | `… vitest run src/lib/api/adapters/supabase/utils/entityImageUpload.test.ts src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts` | ✅ (update `'3600'`) |
| PERF-04 / SC1 | dev-seed portraits carry the same `cacheControl` | unit | `yarn workspace @openvaa/dev-seed vitest run <supabaseAdminClient test>` | ❌ Wave 0 (or extend existing) |
| PERF-04 / SC1 | `Avatar` falls back to the original when the thumbnail fails (if adopted) | component | `… vitest run src/lib/components/avatar/` | ❌ Wave 0 |
| PERF-04 / SC1 | Results-page portraits are render URLs; a second load fetches none from the network (CDP) | E2E (one new test, red first against the old `storageUrl.ts`) | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/207-cache --no-db-reset --project <voter project chosen>` | ❌ Wave 0 |
| PERF-04 / SC2 | Header and CDN hit on staging; egress per journey re-measured | operator checkpoint | session 1 steps 3–4 | — |
| D-86 | Follow-up autosave targets the entity staged for, after leave or switch | unit (red first) | `… vitest run src/lib/contestant/utils/answerAutosave.svelte.test.ts src/lib/contexts/contestant/entityUserDataState.svelte.test.ts` | ✅ (extend) |
| D-86 | Autosave behaviour unchanged in the browser | E2E targeted | `--project perm-candidate-editing` (36 tests in 209-full-2) and `--project contestant-journey` (3) | ✅ |
| LOAD-05 / SC1 | The wrapper refusals still hold, plus the new ones (local Supabase host, staging refusing it, secret key, accounts file in the repo) | self-test + vitest | `infra/scripts/load-check.sh --self-test`; `yarn test:unit:infra` | ✅ (extend `load-check.test.ts`) |
| LOAD-05 / SC1 | The candidate script defines per-step thresholds, holds no literal key or password, refuses `/auth/v1/`, posts only to the allow-listed paths | static vitest (as for `voter-journey.js`) | `yarn test:unit:infra` | ❌ Wave 0 |
| LOAD-05 / SC1 | `figure.mjs` prints `bytes_received_per_journey` and the candidate figure | unit | `yarn test:unit:infra` | ✅ (extend) |
| LOAD-05 / SC1 | The derived renditions journey holds 50 render URLs, 0 `/object/public/` | unit | `yarn test:unit:infra` (the "committed journeys" describe) | ✅ (extend) |
| LOAD-05 / SC1 | The `load` template seeds N candidates with nominations, settings and no portraits; the accounts script creates and tears down N accounts | unit + local integration | `yarn workspace @openvaa/dev-seed test:unit`; the local dry run log | ❌ Wave 0 |
| LOAD-05 / SC1 | Local dry run: sign-ins 303, saves 200, no OV007, figure printed | integration (manual-run, scripted) | `candidate-load-check.sh --base-url http://host.docker.internal:<port> … --steps 2,4 --step-seconds 60` | — |
| LOAD-05 / SC3 | Staging run with the configuration recorded | operator checkpoint | session 1 steps 2, 5–9 | — |
| LOAD-06 / SC4 | A limit raised through Terraform and the re-run shows the peak served | operator checkpoint (conditional) | session 2: the same command | — |
| SC5 | The documented command exists in the README | static vitest (grep the README for the command block) | `yarn test:unit:infra` | ❌ Wave 0 |
| 202 carry | The served column walk | operator checkpoint (or local overlay walk) | session 1 step 10 | — |

### Sampling Rate
- **Per task commit:** the touched unit file(s); `load-check.sh --self-test` for infra tasks.
- **Per plan:** `yarn test:unit` and the targeted E2E projects. Candidates for the projects the change serves:
  - portraits: `voter-results-redraw` (5), `voter-journey` (2), `voter-dark-mode` (1), `voter-nominations` (1), `cold-entry-dataroot` (3), `storage-cleanup` (3), `admin-contestants` (46, admin upload path), `perm-organization-editing` (47, logo upload);
  - autosave: `perm-candidate-editing` (36), `contestant-journey` (3);
  - and the project of the new cache test.
- **Phase gate:** one full run, judged against `209-full-2` (973) plus the summed deltas (expected +1 for the cache test, +n for any other new test), before session 1. The image the operator deploys is the tree that went green.

### Wave 0 Gaps
- [ ] The browser-cache E2E test (CDP based) in a voter project, seen red on the old URL builder.
- [ ] `candidate-journey.js` static tests in `infra/scripts/load-check.test.ts`.
- [ ] dev-seed `load` template and accounts-script tests.
- [ ] `Avatar` fallback component test (if adopted).
- [ ] README command-block test (SC5).

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Synthetic accounts only. One random password per run, held in the shell only. Sign-in through the app's own form action. No service key in k6 (wrapper refusal). |
| V3 Session Management | yes | k6 holds the user cookie in its per-VU jar. The access token is decoded in memory and never written. Teardown deletes the users, and their sessions with them. |
| V4 Access Control | yes | RLS and the OV007 version guard unchanged. Entity `editor` grants are per account. An account-scope grant on `…0001` reaches the load project (recorded, torn down). |
| V5 Input Validation | yes | The upload extension whitelist unchanged (`ALLOWED_IMAGE_EXTENSIONS`). The render query is fixed, never user-supplied. |
| V6 Cryptography | no | — |
| V8 Data Protection | yes | No response body, header, cookie or token recorded. The accounts file sits outside the repo, mode 700, and is deleted. The secret key is used only by the seed and accounts tooling. |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| A secret or service key reaching the generator | Elevation | Wrapper key check (exists) + name-only `-e`; self-test cases |
| A load run against production | Tampering / DoS | Base-URL allow-list + `--confirm-target` (exists); the accounts script refuses a project id equal to the served project unless `--served-project` is named |
| A leaked synthetic credential after the run | Spoofing | Delete all `load-207-` users at teardown; record `ACCOUNTS_REMOVED`; `check-seed.sql` |
| Unbounded portrait transformation cost | DoS (cost) | One fixed size; load candidates without portraits; 5 USD per started 1,000 origin images over 100 (190.1.1-14) |
| A request forged through the form action | Tampering | SvelteKit origin check kept; k6 sends a matching `Origin`, never disables it |

## Sources

### Primary (HIGH confidence)
- Codebase:
  - `storageUrl.ts`, `image.ts`, `Avatar.svelte`, `Image.svelte`, `EntityCard.svelte`, `entityImageUpload.ts`;
  - `supabaseDataWriter.ts` (`upsert_answers` :711, `update_entity_properties` :787);
  - `answerAutosave.svelte.ts`, `entityUserDataState.svelte.ts` (:372, :464);
  - `passwordLoginAction.ts`, `passwordLogin.ts`, `universal.ts`;
  - `infra/scripts/load-check.sh`, `load-check/*`, `load-check.test.ts`;
  - `infra/modules/supabase/variables.tf`, `hosted-settings.json`;
  - `infra/envs/staging/{aws,supabase}/terraform.tfvars`, `frontend-service/service.tf`;
  - `packages/dev-seed/src/{writer.ts,supabaseAdminClient.ts,templates/smoke.ts,cli/seed.ts}`;
  - `tests/tests/utils/supabaseAdminClient.ts`, `infra/scripts/check-seed.sql`;
  - `apps/supabase/supabase/config.toml`.
- Local measurements in this session: the render endpoint and its cache headers (form-data and raw-header uploads); the WebP negotiation; `host.docker.internal` resolution with `--add-host`; GoTrue not enforcing `/token` limits locally (175 × 400).
- `.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-14-storage-cache.md`: staging render `200:10`, the Pro plan, prices read 2026-12-02, no CSP.
- `.planning/workstreams/deployment/phases/188-…/evidence/188-18-load-check.md` and `188-18-load-summary.json`: `data_received` 11,717,574,206 / 387 iterations; figure 40/min, a lower bound.
- `apps/docs/.../backend/authentication/+page.md`: the shared sign-in budget question. `apps/docs/.../deployment/hosted-settings/+page.md`: the `rate_limit_*` rows.
- `infra/envs/staging/supabase/README.md` Step 22 (the smoke seed, `--allow-remote`, the `.env` precedence warning, the smoke contestant).

### Secondary (MEDIUM confidence)
- WebSearch on Supabase image transformations: the `width`, `height`, `resize` (`cover`, `contain`, `fill`) and `quality` params; Pro plan or above; 25 MB maximum ([Storage Image Transformations](https://supabase.com/docs/guides/storage/serving/image-transformations), [Image transformations feature](https://supabase.com/features/image-transformations), [Nuxt Image Supabase provider](https://image.nuxt.com/providers/supabase), [Smart CDN blog](https://supabase.com/blog/storage-image-resizing-smart-cdn)). `supabase.com` could not be fetched from this session (the host is not in the allowed network), so the cache-header behaviour rests on the local measurement.

### Tertiary (LOW confidence)
- `rate_limit_otp` ↔ `sign_in_sign_ups` mapping and hosted keying (A1); `@supabase/ssr` cookie encoding details (A2).

## Metadata

**Confidence breakdown:**
- Renditions and cache: HIGH. Local measurement plus staging evidence; the code paths were read.
- Autosave fix: HIGH. The root cause was traced in code, and it matches the 205 verifier's warning.
- Harness extension: HIGH for the constraints (read and measured); MEDIUM for the candidate-script details until the local dry run.
- Hosted limits: LOW to MEDIUM. The sign-in budget keying is unknown by the repository's own account; session 1 is the measurement.

**Research date:** 2026-12-05
**Valid until:** 2027-01-04 (30 days; the hosted Supabase behaviour may change sooner)
