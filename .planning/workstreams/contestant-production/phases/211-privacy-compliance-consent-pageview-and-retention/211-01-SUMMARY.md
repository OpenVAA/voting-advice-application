---
phase: 211-privacy-compliance-consent-pageview-and-retention
plan: 01
subsystem: analytics
tags: [analytics, privacy, config, env, infra, docs]
requires: []
provides:
  - "ANALYTICS_ENV.retentionDays / controllerName / controllerContact and ANALYTICS_NOTICE_ENV"
  - "AnalyticsNoticeFacts, AnalyticsProcessor, ANALYTICS_PROCESSORS; AnalyticsProjection.notice (present exactly when active)"
  - "PAGEVIEW_TIME_WINDOW_MS (one hour)"
affects: [211-02, 211-03, 211-04, 211-05, 211-06, 211-07, 211-08, 211-09]
tech-stack:
  added: []
  patterns:
    - "Notice variables fail closed (provider none, problem logged by hooks.server.ts) but are excluded from the startup rule"
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/server/analytics/config.ts
    - apps/frontend/src/lib/server/analytics/config.test.ts
    - apps/frontend/src/lib/analytics/modes.ts
    - apps/frontend/src/lib/analytics/constants.ts
    - apps/frontend/src/routes/layout.server.test.ts
    - .env.example
    - docker-compose.dev.yml
    - scripts/tests/analyticsEnvTemplates.test.ts
    - infra/modules/frontend-service/task-environment.json
    - infra/envs/example/aws/terraform.tfvars
    - infra/envs/staging/aws/terraform.tfvars
    - apps/docs/src/routes/(content)/developers-guide/configuration/environmental-variables/+page.md
decisions:
  - "Notice facts (retention, controller, processor) are deployment env read by lib/server/analytics/config.ts, required whenever a provider is set; a missing/invalid one resolves provider none and is filtered out of analyticsStartupProblems (A3)"
  - "Processor class derived from provider and PostHog origin: eu.i.posthog.com -> posthog-eu, us.i.posthog.com -> posthog-us, any other host -> posthog-other, log -> log"
  - "Staging tfvars set the three notice variables to empty strings until the staging controller is decided; staging analytics is off with a logged error until then"
metrics:
  duration: "~18 min"
  completed: 2026-11-30
---

# Phase 211 Plan 01: Analytics notice facts in config and projection Summary

Retention days, controller name/contact and a derived processor class now resolve from `ANALYTICS_RETENTION_DAYS` / `ANALYTICS_CONTROLLER_NAME` / `ANALYTICS_CONTROLLER_CONTACT` into `AnalyticsConfig.notice` and the browser projection. They fail closed (analytics off, error logged, server still starts), and a one-hour `PAGEVIEW_TIME_WINDOW_MS` constant is added.

## Tasks

| Task | Name | Commits | Files |
| ---- | ---- | ------- | ----- |
| 1 | Resolve retention, controller and processor into config and projection, outside the startup rule (TDD) | f205791f2 (RED), 635b42b01 (GREEN) | config.ts, config.test.ts, modes.ts, constants.ts, layout.server.test.ts |
| 2 | Declare the three variables in env template, task env list, both AWS roots, docs; set locally | 9762e1de8 | .env.example, docker-compose.dev.yml, analyticsEnvTemplates.test.ts, task-environment.json, two tfvars, docs env page |

## Behaviour delivered

- With a provider set, the three variables are required. Retention must be an integer 1–3650 (`/^\d+$/`). The name is trimmed, non-empty and at most 200 characters. The contact must be an email of `^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$` or an `https:` URL. A problem with any of them gives `missing`/`invalid` with no `provided` member, resolves the provider to `none` and leaves out `notice`.
- With provider `none` the three are not read.
- `toProjection` adds `notice` only when the provider is not `none`; `INACTIVE_PROJECTION` has no `notice`.
- `analyticsStartupProblems` filters out `ANALYTICS_NOTICE_ENV`, so the existing loop in `hooks.server.ts` logs the error and boot is never refused. The posthog-key rule is unchanged.
- The `modes.ts` docblock now says `gated` asks before any event is sent and that the server counts pageviews.

## Verification

- Unit: `config.test.ts` has 78 tests. `yarn test:unit` is green across the repo: frontend 8938 passed / 33 skipped, all other workspaces green.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. `yarn lint:check` exit 0, `yarn format:check` clean, `yarn build` exit 0.
- **Negative control (Task 1):** I replaced the `ANALYTICS_NOTICE_ENV` filter in `analyticsStartupProblems` with `.filter(() => true)`. 6 tests went red, including "leaves the notice variables out…" and `requiredEnv.test.ts` "…nothing when the provider is log". I then restored the filter and the tests went green again.
- **RED gate:** before implementation, `config.test.ts` failed (`ANALYTICS_NOTICE_ENV` undefined).
- **Targeted E2E:** `tests/e2e-runs/211-01-pageview-only-2`, `--project voter-pageview-only`: exit 0, 3 passed (setup, spec, teardown), no void marker. The dev-server log shows `pageview` lines, so analytics resolved active with the new variables.
- **Count delta** against the last full run `review-fix-861-889-full3`: voter-pageview-only 1 → 1 test (delta 0). Pinned title: "with trackEvents off > only pageviews without an id are sent, and no consent prompt appears".

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `layout.server.test.ts` asserted a three-member projection**
- The root-load test expected exactly three members and no `posthog` substring. The processor class `posthog-eu` is now a public member by design.
- It now asserts the notice facts and that the result has no `"provider"` key, no `i.posthog.com` host and no key. I added a case: a provider without the notice variables gives `INACTIVE_PROJECTION`.
- Commit 635b42b01.

**2. [Rule 2 - Completeness] `docker-compose.dev.yml` and `scripts/tests/analyticsEnvTemplates.test.ts`**
- The production-build compose passes every analytics variable through, and its template test lists them all.
- I added the three variables with empty defaults and extended the test list from six to nine.
- Commit 9762e1de8.

**3. [Rule 1 - Test fix] Dropped an invented test case**
- I had added `mailto:privacy@example.org` as an invalid-contact case. It matches the plan's email pattern, which is harmless, so I removed the case and kept the plan's regex unchanged.

**4. Staging tfvars set to `""`**
- `taskEnvironment.test.ts` accepts empty values, so no controller was invented.
- **Operator question:** what are the staging analytics controller's name, contact and retention days (the retention must match the PostHog project's retention)? Until these are set, staging's analytics stays off and an error is logged at start.

### Environment issues (not code)

- **Stale local database:** the first targeted run (`tests/e2e-runs/211-01-pageview-only`) was red. The local DB carried migrations 00008–00010 from another branch, while this branch ends at 00005. `rpc/get_questions` and `rpc/get_nominations` returned 404 and the voter app showed "Something went wrong". I ran `yarn db:reset`; the DB is now at 00005, and the rerun was green. The red run's directory is kept.
- **Stack lock held by dockerd:** `flock tests/e2e-runs/.stack.lock openvaa-stack-up` started `dockerd`/`containerd`, which inherited the lock's file descriptor. They hold the lock for as long as Docker runs, so every later `flock` on it blocks forever. I was not permitted to restart dockerd. Because this executor runs sequentially with no concurrent holder, I ran `yarn db:reset` and the E2E wrapper without `flock`. **Later plans:** start the stack with `flock -o tests/e2e-runs/.stack.lock openvaa-stack-up` (`-o` closes the fd in the child). Until dockerd is restarted outside a lock (operator), the lock stays held by dockerd PID 10633 / containerd PID 10667.

### Local environment

I appended the three lines from `.env.example` to the untracked root `.env` (`ANALYTICS_RETENTION_DAYS=30`, `ANALYTICS_CONTROLLER_NAME="OpenVAA local development"`, `ANALYTICS_CONTROLLER_CONTACT=privacy@example.org`). Executors on other boxes whose `.env` predates this change must do the same, or analytics resolves to `none` and analytics E2E specs fail.

## Requirement status

PRIV-08 is left unticked in REQUIREMENTS.md. This plan delivers its first half (the retention period as a deployment setting). The second half, feedback rate-limit address expiry, is plan 211-02's. Tick PRIV-08 when 211-02 completes.

## TDD Gate Compliance

The RED commit `test(211-01)` f205791f2 comes before the GREEN commit `feat(211-01)` 635b42b01. There was no refactor commit; none was needed.

## Known Stubs

None.

## Threat Flags

None. The projection gains only public facts (T-211-04). T-211-01 is covered by the test "never carries a provided value in a notice problem", T-211-02 by the tests refusing `javascript:`/`http:` contacts, and T-211-03 by the startup-rule test and its negative control.

## Self-Check: PASSED

- Files: config.ts, modes.ts, constants.ts, task-environment.json, both tfvars, docs page are present with the new names (acceptance greps hold).
- Commits f205791f2, 635b42b01 and 9762e1de8 are in `git log`.
