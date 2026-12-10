---
phase: 207-portrait-caching-and-election-scale-load
reviewed: 2026-12-10T07:10:41Z
depth: standard
files_reviewed: 66
files_reviewed_list:
  - .claude/skills/database/extension-patterns.md
  - .gitignore
  - apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md
  - apps/docs/src/routes/(content)/developers-guide/deployment/hosted-settings/+page.md
  - apps/docs/src/routes/(content)/developers-guide/development/seed-data/+page.md
  - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts
  - apps/frontend/src/lib/api/adapters/supabase/utils/entityImageUpload.test.ts
  - apps/frontend/src/lib/api/adapters/supabase/utils/entityImageUpload.ts
  - apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.test.ts
  - apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.ts
  - apps/frontend/src/lib/components/avatar/Avatar.svelte
  - apps/frontend/src/lib/components/avatar/Avatar.svelte.test.ts
  - apps/frontend/src/lib/contestant/utils/__tests__/AutosavedTextHarness.svelte
  - apps/frontend/src/lib/contestant/utils/__tests__/EntityLayoutHarness.svelte
  - apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.test.ts
  - apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.ts
  - apps/frontend/src/lib/contestant/utils/answerAutosave.teardown.svelte.test.ts
  - apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.test.ts
  - apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.ts
  - apps/frontend/src/lib/contexts/contestant/entityUserDataState.type.ts
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/page.svelte.test.ts
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/page.svelte.test.ts
  - infra/envs/example/supabase/terraform.tfvars
  - infra/envs/staging/supabase/README.md
  - infra/envs/staging/supabase/terraform.tfvars
  - infra/modules/supabase/tests/settings.tftest.hcl
  - infra/scripts/load-check.sh
  - infra/scripts/load-check.test.ts
  - infra/scripts/load-check/candidate-journey-shape.json
  - infra/scripts/load-check/candidate-journey.js
  - infra/scripts/load-check/candidate-load-check.sh
  - infra/scripts/load-check/common.sh
  - infra/scripts/load-check/figure.mjs
  - infra/scripts/load-check/README.md
  - infra/scripts/load-check/staging-journey.json
  - infra/scripts/load-check/voter-journey.js
  - packages/app-shared/src/data/schemas/storedImage.schema.ts
  - packages/dev-seed/package.json
  - packages/dev-seed/README.md
  - packages/dev-seed/src/bulkCalls.ts
  - packages/dev-seed/src/cli/help.ts
  - packages/dev-seed/src/cli/load-accounts-help.ts
  - packages/dev-seed/src/cli/load-accounts.ts
  - packages/dev-seed/src/cli/seed.ts
  - packages/dev-seed/src/cli/teardown-help.ts
  - packages/dev-seed/src/cli/teardown.ts
  - packages/dev-seed/src/loadAccounts.ts
  - packages/dev-seed/src/supabaseAdminClient.ts
  - packages/dev-seed/src/template/schema.ts
  - packages/dev-seed/src/template/types.ts
  - packages/dev-seed/src/templates/index.ts
  - packages/dev-seed/src/templates/load.ts
  - packages/dev-seed/src/writer.ts
  - packages/dev-seed/tests/bulkCalls.test.ts
  - packages/dev-seed/tests/cli/load-accounts.test.ts
  - packages/dev-seed/tests/cli/localityGuard.test.ts
  - packages/dev-seed/tests/cli/teardown.test.ts
  - packages/dev-seed/tests/loadAccounts.test.ts
  - packages/dev-seed/tests/supabaseAdminClient.bulkImport.test.ts
  - packages/dev-seed/tests/supabaseAdminClient.test.ts
  - packages/dev-seed/tests/template.test.ts
  - packages/dev-seed/tests/templates/built-in-templates-contestant-app.test.ts
  - packages/dev-seed/tests/templates/load.test.ts
  - packages/dev-seed/tests/writer.test.ts
  - tests/playwright.config.ts
  - tests/tests/specs/voter/voter-portrait-cache.spec.ts
findings:
  critical: 0
  warning: 6
  info: 10
  total: 16
  necessity: 2
status: issues_found
---

# Phase 207: Code Review Report

**Reviewed:** 2026-12-10T07:10:41Z
**Depth:** standard
**Files Reviewed:** 66
**Status:** issues_found

## Summary

The review covered every non-planning file that a `(207-` commit touches (80 commits). The focus was on what those commits changed. The areas were:

- the thumbnail rendition and the Avatar fallback;
- the one-year immutable upload lifetime;
- the autosave follow-up write bound to the staged entity (`answerSaver`, `#answeredVersions`);
- the voter and candidate k6 harnesses with their shell wrappers and `figure.mjs`;
- the dev-seed split of seeds and teardowns into bounded calls (`bulkCalls.ts`);
- the `load` templates and the `load-accounts` CLI with its staging-ref gate;
- the Terraform token-limit override and its test;
- the portrait-cache E2E spec and the docs.

`yarn.lock` and `packages/supabase-types/src/database.ts` were checked for sanity only: the dompurify 3.5.1 bump, and the regenerated types without the pgTAP helpers. Both are clean.

The secret handling in the load-check wrappers is sound. Keys and the password reach docker by name only. A `sb_secret_` key and a `service_role` JWT are refused. The accounts file must lie outside the repository and is written `0600` with `wx`. The staging target is pinned to the tfvars `project_ref`, and a test holds the two equal. The autosave entity-binding fix is correct: `#versionAtTurn` takes the later of the answered and the snapshot version for an entity that was left, which removes the false `changed` refusal. The split import and split teardown are ordered correctly: the structure goes first, nominations are deleted child-first, and candidates are deleted before questions.

No critical issues were found. The main concerns:

- `load-accounts teardown` deletes users by address prefix alone, across every Auth user of the target project. Its `--email-domain`, `--project-id` and `--served-project` flags look like scoping but scope nothing.
- The immutable one-year lifetime is applied to objects that the app deletes.
- The candidate harness can end sessions silently, so a run can meet its thresholds at a fraction of the load it claims.
- The candidate shape's provenance points into `.planning/`.
- One comment changed in this phase keeps a decision id, against Comment Hygiene.
- `answerAutosave` has an unreachable fallback that would reintroduce the very bug it fixes.

## Warnings

### WR-01: `load-accounts teardown` and `verify-clean` match the address prefix only; domain, project and served-project scope nothing

**File:** `packages/dev-seed/src/loadAccounts.ts:247-250`, `packages/dev-seed/src/loadAccounts.ts:360-374`, `packages/dev-seed/src/cli/load-accounts.ts:161-179`
**Issue:** `runTeardown` lists every Auth user of the target and deletes each one whose email starts with `--prefix` (`usersWithPrefix`).

- The only guard is a length of at least 8 characters. `--email-domain` is validated for teardown (line 179) but never used in the match.
- `--project-id` is required on a hosted run, and the protected-project check asks for `--served-project` before a teardown in the default or E2E project (lines 165-173). But `runTeardown` receives neither the project nor the domain. Those gates suggest a scoping that does not exist.

On staging, a prefix such as `--prefix candidate` or `--prefix kalle.jar` would delete real accounts of every project on the Supabase instance, together with their grants and terms rows. `verify-clean` counts the same unscoped set.

**Fix:** Match the exact address shape that `create` makes, and optionally require that the user holds an entity grant on a `load_` candidate of `--project-id`:

```ts
const shape = new RegExp(`^${escapeRegExp(prefix.toLowerCase())}\\d{4,}@${escapeRegExp(domain.toLowerCase())}$`);
const users = (await listAllUsers(client)).filter((u) => shape.test(u.email?.toLowerCase() ?? ''));
```

Pass `domain` (and `projectId` if the grant check is added) into `runTeardown` and `runVerifyClean`. Then drop the `--served-project` requirement for teardown, or make it real.

### WR-02: A one-year `immutable` lifetime on portraits the app deletes; removed photos stay publicly served from the CDN

**File:** `packages/app-shared/src/data/schemas/storedImage.schema.ts:8`, `apps/frontend/src/lib/api/adapters/supabase/utils/entityImageUpload.ts:51`, `packages/dev-seed/src/supabaseAdminClient.ts:912`
**Issue:** Every original and every rendition is now cacheable for a year with `immutable`. The argument for this (each upload gets a fresh UUID path, so no object changes under its URL) covers replacement but not deletion. When a candidate removes or replaces a portrait, the old object is deleted, and the URL was published on the results page.

- On a project whose CDN honours `Cache-Control` without delete-triggered invalidation (no Smart CDN), the deleted photo keeps being served at its old URL for up to a year.
- Browsers that cached it keep showing it too.
- For candidate portraits this is a personal-data retention problem: a candidate who withdraws a photo expects it gone.

The hosted-settings docs say the CDN keeps the images for a year but never mention deletion.

**Fix:** Pick one of these:

- State in the hosted-settings page that deletion is honoured only where the CDN invalidates on delete (Smart CDN, Pro and above), and that the Pro plan is already a prerequisite of the renditions.
- Use a bounded lifetime (for example `max-age=86400`) that still serves a launch day from cache.

In both cases, add a sentence to the Publishers' Guide about removing portraits.

### WR-03: The candidate journey shape cites a measurement script that exists only under `.planning/`

**File:** `infra/scripts/load-check/candidate-journey-shape.json:2-4`
**Issue:** `"method": "evidence/207-07-measure-shape.mjs, warm walk"` and `"commit": "5f97c1c42"` are the only record of how the shape was produced. That script lives at `.planning/workstreams/contestant-production/phases/207-.../evidence/207-07-measure-shape.mjs`, which is not shipped when the planning record is filtered out (gsd-pr-branch / ship-review-stack). Once a route or its `__data.json` invalidation changes, nobody can re-measure the shape from the repository. The field is also a planning reference in shipped content, which Comment Hygiene's spirit forbids. The voter side has `journey-from-trace.mjs` in the repo; the candidate side has no equivalent.
**Fix:** Commit the measuring script beside the harness (for example `infra/scripts/load-check/measure-candidate-shape.mjs`), point `method` at it, and document re-measuring in `README.md`. Alternatively, describe the browser walk in the README in enough detail to repeat it, and drop the evidence path.

### WR-04: Comment Hygiene — a comment this phase rewrote keeps a decision id

**File:** `packages/dev-seed/src/cli/teardown.ts:13`
**Issue:** Commit 097fa018c rewrote step 6b of the module doc ("Without `--project-id`, reopen the default project to voters (`open_for_voters = true`, 162.1 D-19) …"). The rewrite kept `162.1 D-19`. CLAUDE.md § Comment Hygiene forbids `D-NN` decision ids and milestone-plan references in any added or changed comment. The only allowed form is a bare `see phase N`.
**Fix:** Change it to "(`open_for_voters = true`), which undoes `perm-closed-project`." Drop the `162.1 D-19` at lines 138 and 199 in the same pass, since the file is being touched anyway.

### WR-05: Impossible-state guard — the saver fallback in `attempt` (would reintroduce the fixed bug)

**File:** `apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.ts:86`
**Category:** necessity
**Issue:** `targets.get(questionId) ?? userData.answerSaver()` can never take its right-hand side. `write()` is called only from `stage` (line 119) and `saveAgain` (line 125), and both call `targets.set(questionId, userData.answerSaver())` first (lines 116, 123). The do/while loop re-enters `attempt` only for the same question. The fallback is not just dead weight: if a future call path forgot `targets.set`, it would silently write the draft to whichever entity is loaded at the write's turn. That is exactly the cross-entity write that commit 858b527a7 fixed.
**Fix:** Make the invariant explicit instead of silently defaulting:

```ts
const save = targets.get(questionId);
if (!save) throw new Error(`Autosave of ${questionId} has no target entity`);
```

Alternatively, pass the saver into `write(questionId, save)` so the binding is impossible to skip.

### WR-06: The candidate harness ends sessions silently; a run can "meet" a step at a fraction of the load it claims

**File:** `infra/scripts/load-check/candidate-journey.js:337-347`, `:358-369`, `:388-392`, `:416-440`, `:281-292`
**Issue:** Several failure modes end a session without recording any metric:

- **Version read returns nothing.** `readVersion` returns `null` on any 200 whose body has no `updated_at`. An empty array is one case, as happens when RLS hides the row because a grant is missing. The session then `return`s right after the home page (line 418). It is still counted in `signed_in_sessions` and `signin_success`, and no save or profile request is made.
- **Save reply without a version.** `save` returns `null` on a 200 whose reply lacks a parseable version, and the loops end without a save failure being recorded.
- **Protected pages after a lost session.** `send` treats every base `__data.json` as a page sample. A protected `__data.json` for a session that was not accepted answers 200 with a redirect node, so it counts as a successful page.

The thresholds only require `saveP95` to exist. A step where most sessions stop early therefore passes with a few saves, the figure overstates capacity, and nothing in the printed lines shows it (`figure.mjs` prints no completion count).
**Fix:** Add a `session_complete` `Rate` (true only when the last question move saved). Give it a per-step threshold such as `rate>=0.99`, require it in `computeCandidateFigure`, and print it on the step line. Count a `null` version on a 200 as a failure of `save_changed`'s sibling metric (for example `save_unreadable`). Optionally, check the `__data.json` body type and fail a `redirect` node.

## Info

### IN-01: Renditions need image transformations, and nothing turns them off

**File:** `apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.ts:26-37`, `apps/frontend/src/lib/components/avatar/Avatar.svelte:114-120`
**Issue:** Every parsed image now gets a render-endpoint thumbnail. Some deployments have no image transformations: a Free-plan hosted project, or a self-hosted Supabase without imgproxy. On those, every avatar first makes a failing request, then loads the original, which doubles the image requests on a results list of hundreds of candidates. The docs accept this, but OpenVAA is a framework used by other publishers.
**Fix:** Consider a static setting (for example `staticSettings.images.renditions`) that `parseStoredImage` reads to omit `formats.thumbnail`.

### IN-02: `STORED_IMAGE_CACHE_CONTROL` is not a `Cache-Control` value

**File:** `packages/app-shared/src/data/schemas/storedImage.schema.ts:3-8`
**Issue:** The docstring calls `'31536000, immutable'` "the `Cache-Control` lifetime", but the value works only because storage-js and the Storage server prefix it with `max-age=`. Anyone who reuses it as a header (a test, an Edge Function, a CDN rule) produces an invalid header.
**Fix:** Say so in the docstring ("the `cacheControl` upload option; Storage sends `max-age=<this>`"), or rename it `STORED_IMAGE_CACHE_CONTROL_OPTION`.

### IN-03: The admitted-origin and refused-path rules are duplicated across shell and JS, and have already diverged

**File:** `infra/scripts/load-check/common.sh:16`, `infra/scripts/load-check.sh:87-89`, `infra/scripts/load-check/voter-journey.js:41-43`, `infra/scripts/load-check/candidate-journey.js:64-72`, `infra/scripts/load-check/figure.mjs:65-76`
**Issue:** These values are each written out in more than one file:

- `http://host.docker.internal:54321` appears four times.
- The step thresholds are in both the k6 scripts and `figure.mjs`.
- The voter refused-path list is in both the shell check and `voter-journey.js`.

The copies have already diverged: the shell check refuses `/_app/immutable/`, but `voter-journey.js` `REFUSED_PATHS` does not.
**Fix:** Pass `LOCAL_SUPABASE_ORIGIN` into `JOURNEY_CHECK_JS` as an argument, the way `stagingRef` already is. Keep the refused paths and thresholds in one JSON file that the k6 scripts `open()` and `figure.mjs` reads.

### IN-04: The load-check tests pin source text, not behaviour

**File:** `infra/scripts/load-check.test.ts:333-410`, `:699-714`
**Issue:** Many assertions `toContain` exact code lines, such as `"const RELAY = __ENV.RELAY !== 'off';"` and the `send(entry);\s*if (RELAY && ...` regex. A reformat breaks them, while a behaviour regression that keeps the text passes. The checklist asks for tests of behaviour, not incidentals. k6 cannot run under vitest, but its init code can.
**Fix:** Stub `k6/http`, `k6/metrics`, `k6/data`, `k6/execution` and `open` with `vi.mock`. Import the script with `__ENV` set, then assert on `options.thresholds`, `options.scenarios` and the requests the default function issues.

### IN-05: The default address prefix carries the phase number

**File:** `packages/dev-seed/src/loadAccounts.ts:16`
**Issue:** `DEFAULT_LOAD_EMAIL_PREFIX = 'load-207-'` bakes a planning artefact into a runtime default and the CLI help. Later launches will still create `load-207-` accounts.
**Fix:** Use a neutral default (for example `load-test-`). Existing staging accounts can still be torn down with an explicit `--prefix load-207-`.

### IN-06: Already-defended-elsewhere — the cookie jar is cleared explicitly on every iteration

**File:** `infra/scripts/load-check/candidate-journey.js:402`
**Category:** necessity
**Issue:** `http.cookieJar().clear(BASE_URL)` runs at the start of each iteration, but k6 already resets every VU's cookie jar between iterations unless `noCookiesReset` is set. The options at `:250-257` do not set it. This rests on k6's documented behaviour, not on anything in the repository.
**Fix:** Drop the call, or keep it with a comment that it guards against a future `noCookiesReset: true`.

### IN-07: A library module imports its type from a CLI entry module

**File:** `packages/dev-seed/src/supabaseAdminClient.ts:26`
**Issue:** `import type { TeardownTable } from './cli/teardown'` makes the admin client depend on a CLI entry point, which itself imports the admin client. It is type-only, so it is erased at runtime, but it inverts the layering.
**Fix:** Move `ALLOWED_TEARDOWN_TABLES` and `TeardownTable` to `bulkCalls.ts` (which already owns `SPLIT_DELETE_ORDER`), and import from there in both modules.

### IN-08: The first call of a split import is not bounded by `maxRows`

**File:** `packages/dev-seed/src/bulkCalls.ts:64-72`; `apps/docs/src/routes/(content)/developers-guide/development/seed-data/+page.md:80`
**Issue:** The structure collections (elections, groups, constituencies) always travel whole in call 1, whatever their size. A template with more than 1,000 constituencies, or one close to that plus unknown collections, sends one call above the bound. The docs promise "several calls of at most 1,000 rows".
**Fix:** Qualify the docs sentence ("the election structure goes whole in the first call"), or check `first`'s row count and throw a clear error when it exceeds `maxRows`.

### IN-09: The expiry of `--link-tokens` is undocumented

**File:** `packages/dev-seed/src/loadAccounts.ts:596-601`; `infra/scripts/load-check/README.md:229-230`
**Issue:** `generateLink({ type: 'magiclink' })` tokens expire after the project's OTP lifetime, an hour by default on hosted projects. A `--first-sign-in` run started later than that, or a second `create --link-tokens` for the same users, refuses every sign-in, and the figure reads as a capacity failure. The README mentions only that each token works once.
**Fix:** Document the expiry next to "each token works once", and consider recording `createdAt` in the accounts file so `candidate-load-check.sh` can refuse stale tokens.

### IN-10: `storage_bytes_per_journey` undercounts responses that carry no `Content-Length`

**File:** `infra/scripts/load-check/voter-journey.js:185-188`
**Issue:** The counter adds only a positive `Content-Length`. A response without one is skipped silently: a chunked or HTTP/2 CDN response, or an imgproxy rendition sent without a length. The per-journey Storage figure can then read low without any sign. `bytes_received_per_journey` is unaffected.
**Fix:** Count the Storage responses that had no length in a second counter, and print it next to the bytes, so that an undercount is visible.

---

_Reviewed: 2026-12-10T07:10:41Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
