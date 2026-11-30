# Phase 211: Privacy Compliance — Consent, Pageview and Retention - Research

**Researched:** 2026-11-30
**Domain:** the app's own analytics pipeline (SvelteKit client tracking service, same-origin relay, server providers), consent storage and UI in three apps, Paraglide texts in seven locales, one Postgres retention change
**Confidence:** HIGH for the codebase map, the change points and the test surface (all read in this session, file:line cited); MEDIUM for the design recommendations (they are reasoned from the code and the locked decisions, not tested); LOW for the legal wording, which is drafted for the reviewer's sign-off (PRIV-09)

## Summary

Everything this phase changes already exists in one coherent, well-tested shape: a pure send policy (`sendPolicy.ts`), a rune shell (`trackingService.svelte.ts`) over a view tracker, a batch builder and a keepalive transport, a server relay that rebuilds every event from a closed zod vocabulary, and two providers (`log`, `posthog`). The phase is a set of **re-wirings** of that shape, not a new subsystem. No new npm package is needed.

The three load-bearing findings for the planner:

1. **A server-side count from the page request sees document loads only, not client-side navigations.** Voter routes have no per-page server load, and the root `+layout.server.ts` reads no URL and "runs once per document" (`routes/+layout.server.ts:24`); `appGates.ts:17` states that "a client-side navigation to a page with none sends no request at all". So the server's `pageview` becomes *one per page load (entry), not one per in-app view*. That is what the operator locked ("counted by the server from the page request, no script"), but the privacy text, the docs and the operator's dashboards must say so, and the duration-bearing per-view data now exists only for consenting visitors (as the new client `view` event). Counting `__data.json` requests is not a substitute: the voter app makes almost none, and preloads would inflate them.
2. **Today's client `pageview` must be split in two**: a server `pageview` (no duration, no client) and a client `view` event (params + duration) that is sent only under `maySendEvents`. Keeping the name `pageview` for both would double-count every landing page of a consenting visitor. The wire vocabulary drops `pageview` and gains `view`; the relay then refuses a client `pageview` as a failed event (which also drops stale bundles' pageviews after deploy).
3. **Stored consent has two legacy readings that must not become grants.** `contestantDataConsent` was written by an opt-out box (`TermsOfUseGate.svelte:62`), and `dataCollection` was granted under a text claiming "completely anonymously … cannot be connected to you" (`messages/en/dynamic.json`, `dynamic.privacy.dataConsentIntro.popup`), which the reviewer says is not informed consent, and it was also read by the Admin App (`sendPolicy.ts:113-115`). Recommendation: new per-app keys, read legacy `denied` as `denied` and legacy `granted` as *no choice* for **both** apps (voter visitors are asked once more under the new text). The CONTEXT locks this only for the Contestant App; the voter half is flagged in the Assumptions Log.

**Primary recommendation:** Keep the existing architecture. Add the server count as one `Handle` that lives in `lib/server/analytics/` (so `noAddressOrAgent.test.ts` guards it) and is wired last in `hooks.server.ts`'s `sequence`; release server pageviews through a per-window buffer whose timestamp is the window start (1 hour) so neither the provider's insertion time nor a CloudWatch line time re-creates the exact time; gate all client sending and the view/visibility machinery on a per-app, per-purpose consent model in `sendPolicy.ts`; and build every consent/privacy text from a pure, unit-tested `notice` builder that returns translation keys + params from the live projection.

## User Constraints (from CONTEXT.md)

<user_constraints>

### Locked Decisions

#### Q1–Q3 — the pageview (LOCKED, operator 2026-11-30)
- In gated mode the browser sends **nothing** to the analytics relay before the visitor's choice.
- The pageview is **counted by the server** from the page request: no script, no visibility timer, no duration. The record is the fixed field list of today's pageview minus anything the server cannot know without the client. It has no address, no user agent and a **coarsened timestamp** (granularity is Claude's discretion; state it in the privacy text).
- Server-side counting runs whatever the `trackEvents` setting and the consent choice are, as today's client pageview does, and **honours the Global Privacy Control signal (`Sec-GPC: 1`) as an objection**. It runs only when a provider is active.
- **Duration-bearing view events start only once consent is granted** (or in consent-free mode `free`). The visibility timer and the view tracker run only then.
- The privacy text says that pageviews are counted while tracking is off, and explains what a counted pageview holds.

#### Q4 — the Contestant App (LOCKED)
- A **separate, unticked opt-in** checkbox, independent of accepting the terms of use. Accepting the terms never implies consent, and the terms can be accepted with the box unticked.
- The stored choice from the old opt-out reading (`contestantDataConsent`) must not be read as consent. A stored value written under the old semantics is migrated to "no choice" or "denied", never to "granted". Changing the storage key is acceptable.
- Withdrawing is as easy as opting in: the setting can be changed later from a place reachable in the Contestant App.

#### Q5 — the Admin App (LOCKED; the operator chose an opt-in over the review's "no detailed events")
- The Admin App asks **its own separate, unticked opt-in** and keeps its own stored choice (a new `ConsentPreferenceKey`).
- It **never** reads the voter app's or the Contestant App's choice. Today `consentPreferenceKey()` maps every non-contestant route, admin included, to `dataCollection`; that is the defect to fix.
- Admin pageviews are counted by the server like the other apps (GPC honoured).

#### Q6 — projects whose voter app is not open (LOCKED by the review's minimisation reading)
- While the voter app is not accessible, the voter app counts no pageview, sends no events and shows no prompt.
- The Contestant App and the Admin App follow their own opt-ins (they are open before the voter app by design).

#### Q7 — linked political answers (LOCKED: path 2, accept personal data)
- Linked answers stay as they are: one visit id across a visit in gated mode, and the survey link may carry it. They are treated as **special-category personal data** (political opinions, Article 9) and collected only on **explicit consent**.
- The voter prompt is rewritten for explicit consent:
  - it names that statement answers (political opinions) are collected;
  - it either gives research and app improvement **separate choices**, or names **one** purpose only (Claude's discretion; separate choices are preferred if the send policy can carry two flags cleanly);
  - it names the controller, the processor (PostHog, EU cloud), the retention period and how to withdraw;
  - it makes **no claim of anonymity** ("completely anonymously", "cannot be connected to you") that the configuration contradicts.
- **The texts match the live configuration** (operator's explicit instruction). Prompt and privacy page are built from the running settings: whether a provider is active, `consentMode` (`gated`/`free`), `visitIdMode` (`memory`/`none`), whether the survey link is on and whether it carries the visit id, and the retention period. Each combination yields an accurate text. In `free` mode, where sensitive events carry no visit id, the text may say those answers are not linked to the visit. Unit tests cover every combination.
- The controller's identity and the retention period come from settings (static or deployment). When the controller is not configured, the app shows no prompt and sends no consented events. Planner to confirm the fail-closed shape.

#### Q8 — prominence and withdrawal (LOCKED)
- Agree and refuse (or decline) are **equally prominent**: same component variant, size and position weight. Dismissing counts as refusal and is not re-prompted (unchanged).
- A privacy page is reachable from **every page** of the Voter, Contestant and Admin Apps (footer or menu). Withdrawal there takes one step.

#### Q9 — retention and transfers (LOCKED for code; paperwork is operator)
- The analytics **retention period** is a deployment setting (days). The texts state it, and the operator matches PostHog's project retention to it (PRIV-09).
- The privacy page lists processors and regions: PostHog EU cloud, with US remote access under the 2021 SCCs; AWS and CloudFront edges. This text is drafted for the legal reviewer's sign-off.

#### Outside the questions — feedback rate-limit addresses (LOCKED)
- `private.feedback_rate_limits` keeps `ip_address` with no expiry. Rows whose window has passed are removed in an **appended migration**. The approach is Claude's discretion: delete stale rows inside the rate-limit trigger, or a scheduled `pg_cron` job if it is available locally and on hosted Supabase. A pgTAP test shows a row older than its window is gone. The baseline schema file is also updated per the migration convention.

### Claude's Discretion
- Where the server-side pageview is emitted (`hooks.server.ts` `handle` versus the layout server load), and how a document request is told apart from data, asset and API requests; the coarsening granularity.
- Exact setting names and where they live (`StaticSettings` versus deployment env read by `lib/server/analytics/config.ts`).
- The prompt's component layout, provided agree and refuse are equally prominent and the axe gate passes.
- Whether the Contestant App's and the Admin App's opt-in reuse one component.

### Deferred Ideas (OUT OF SCOPE)
- Geo-restricting CloudFront viewers (Q9): an operator decision recorded in the checklist, not built here.
- Path 1 of Q7 (anonymising linked answers): not chosen.
- The Digital Omnibus relaxation: not law; revisit if it passes.

### Specifics (from CONTEXT.md)
- Today's English popup text ("Could we collect your data completely anonymously … cannot be connected to you.") must go; the new text is built from parts chosen by configuration.
- `free` mode also gets an accurate notice; whether `free` remains lawful under 5(3) goes to the reviewer's checklist, nothing changes here.
- Write `211-OPERATOR-CHECKLIST.md` for PRIV-09: PostHog DPA, retention, DPIA, transfer record, log check, legal sign-off, and the reviewer's open questions (Working Life Act on admin consent, Finnish research exemption, `free` mode under 5(3), geo-restriction).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| PRIV-01 | Gated mode: no analytics request before the choice; pageview counted by the server from the page request, no duration/address/agent, coarsened timestamp | § Server pageview (Pattern 1, 2); § Client pipeline changes (remove `maySendPageview`, `takePageview`); Pitfalls 1–5; unit test on the record; E2E "zero relay requests before the choice" |
| PRIV-02 | Duration-bearing view events only after consent (or `free`) | § Client pipeline (Pattern 3: `view` event, view tracker started only under `maySendEvents`, lifecycle listeners gated); tests per consent state |
| PRIV-03 | Contestant: separate unticked opt-in, terms acceptance independent, old opt-out not read as consent | § Consent storage (Pattern 4, migration table); `TrackingOptOut` → opt-in; `TermsOfUseGate.svelte:52,62` changes |
| PRIV-04 | Admin: own opt-in, never inherits | § Consent storage (`adminConsent`, `consentKeyOf(app)` returning `undefined` outside the three apps); admin privacy route + prompt; test grants voter consent and observes no admin events |
| PRIV-05 | Voter app not open: no voter analytics, no prompt | § Voter-open gate: client (`appSettings.access.voterApp` into the policy input) and server (`voterAppOpen` cached anon lookup) |
| PRIV-06 | Explicit Art. 9 voter prompt, purposes, controller/processor/retention/withdrawal, no anonymity claim, built from live config, all combos × 7 locales, equal prominence | § Notice text assembly (Pattern 5); DataConsent button variants fix (`DataConsent.svelte:63-76`); combination × locale test design |
| PRIV-07 | Privacy page on every page of all 3 apps; live config; pageview-when-off; processors/regions/transfers; one-step withdrawal | § Privacy pages and navigation: voter and contestant exist and are in their menus; **admin has none** (`AdminNav.svelte`); add `AdminAppPrivacy` |
| PRIV-08 | Retention a deployment setting in texts; feedback rate-limit addresses expire (pgTAP, appended migration) | § Configuration (`ANALYTICS_RETENTION_DAYS`); § Feedback retention (in-trigger delete, precedent `access_caller_take`) |
| PRIV-09 | Operator: DPA, retention, DPIA, transfer record, log check, legal sign-off | § Infrastructure facts (no CloudFront/ALB access logs, WAF sampled requests off); `211-OPERATOR-CHECKLIST.md` contents |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **Cardinal E2E rule.** No failing, flaky or "did not run" test. Within a phase: targeted `tests/scripts/e2e-run.sh … --project <p>` runs (one per project; the wrapper keeps only its last `--project`), each new or rewritten test seen red then green, plus one targeted green run after a plan's last code commit; each plan records project test-count deltas and title pins against the last full run. The phase's final plan (or verification) makes one full run, which also waits for Phase 197 (PERF-05) per the roadmap's standing rule. A void run (exit 8) is not evidence.
- **E2E preflight** cannot be skipped; the wrapper starts the dev server on the suite's project. Docker is not started at boot: `openvaa-stack-up` first (user's environment note). Do not start Docker during research (instruction honoured).
- **Comment hygiene** in `apps/`, `packages/`, `tests/`, `infra/`: no historical narrative ("previously the pageview was sent by the client"), no planning references beyond `see phase 211`, nothing addressed to the reviewer. Many current comments describe the client pageview (`routes/+layout.svelte:66`, `trackingService.type.ts`, `modes.ts:1`, `sendPolicy.ts:145`, `relay.ts:12`, the privacy page docblocks) and must be rewritten to describe the new state, not the change.
- **Context destructuring rule.** `analyticsPolicy`, `appSettings`, `userPreferences.current` are read off the context (`ctx.analyticsPolicy.current`), never destructured; existing code already follows it (`(voters)/+layout.svelte:41`, `TermsOfUseGate.svelte:49-52`). New per-purpose consent getters must stay on the handle.
- **Localization:** every new string in all seven locales `da, en, et, fi, fr, lb, sv`; only fi/sv/en native-reviewed this milestone (I18N-10 in Phase 206, which waits for 211's candidate strings). `translations.test.ts:798` fails when another locale's string equals the English one unless allow-listed, so da/et/fr/lb need real translations.
- **WCAG 2.1 AA axe gate** on every new or changed surface (authenticated scan family for contestant/admin).
- **Negative controls:** every guard or test the phase adds must be seen failing.
- **Schema change = appended numbered migration** (`00006_…`; baseline frozen), `schema/` edited in the same commit, manifest sha256 line, `yarn db:types`, `yarn db:lint:sql`, pgTAP. Commit tag `[db]`.
- **TypeScript strictly, no `any`.** No hard-coded default locale (checklist item).
- **Never commit `.env`.** `.env.example`, task-environment list and tfvars are tracked and must change together (gated by `taskEnvironment.test.ts` and `environmentReference.test.ts`).
- **Code review checklist** `.agents/code-review-checklist.md`, incl. "tracking events enabled for new user functions" and docs in the Developers'/Publishers' guides.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Pageview count (PRIV-01, PRIV-04 admin, PRIV-05 voter) | Frontend Server (SvelteKit `handle`) | Database (anon read of `project_open_for_voters` + `app_settings.access.voterApp`) | Must run without client script; only the SSR server sees the document request |
| Timestamp coarsening and release window | Frontend Server (`lib/server/analytics`) | — | Server owns time stamping (relay already stamps `time`, `relay.ts:102`) |
| Consent choice storage and migration | Browser (localStorage `appContext-userPreferences`) | — | Choice is per browser today (`appContext.svelte.ts:91`); no server record exists |
| Send policy (who may send what) | Browser (`sendPolicy.ts`, pure) | Frontend Server (relay re-checks visit-id rules, `relay.ts:190-203`) | Consent lives in the browser; relay cannot verify it but re-applies mode rules |
| Duration-bearing `view` events | Browser (view tracker) | Frontend Server (relay rebuilds and coarsens duration) | Duration needs the visibility API |
| Voter-app-open gate | Browser (appSettings.access.voterApp in policy) | Frontend Server (cached anon lookup for the count) | Both send paths must honour it |
| Live-config notice texts | Browser (pure builder + components) | Frontend Server (projection of config into the root load) | Texts render client and SSR from the projection |
| Controller / retention / processor config | Frontend Server env (`config.ts`) | Browser via projection | Fail-closed resolution already lives in `resolveAnalyticsConfig` |
| Feedback rate-limit expiry | Database (trigger + appended migration) | — | Table is `private`, only a SECURITY DEFINER trigger touches it |
| Access-log posture | Infra (Terraform) | Operator (PRIV-09) | Verified absent in code; hosted check is operator's |

## Standard Stack

No new library. Everything is built on what the repo already uses.

### Core (already installed; verified in this session)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@sveltejs/kit` | 2.70.3 (`node_modules/@sveltejs/kit/package.json`) | `handle` hook, `RequestEvent.isDataRequest` / `isSubRequest` / `isRemoteRequest` (types/index.d.ts:1605-1628) | The hook already sequences four handles |
| Svelte 5 runes | (frontend) | rune shell over pure tracking modules | Existing pattern of `trackingService.svelte.ts` |
| `zod` | (frontend) | closed event vocabulary `EventSchema` (`events.schema.ts:131`) | The relay and the browser both parse with it |
| `@inlang/paraglide-js` | ^2.15.0 (`apps/frontend/package.json:54`) | message catalogues, 7 locales | Project i18n |
| `@supabase/supabase-js` | (frontend) | `createSupabaseAnonClient` (`lib/supabase/anon.ts:17`) for the server's voter-open lookup | Existing named anonymous client |
| vitest / Playwright / pgTAP | (repo) | unit, E2E, DB tests | Project test stack |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Server count in `hooks.server.ts` handle | Count in root `+layout.server.ts` load | The load runs on data requests too and cannot see the final response status (redirects/404/500 not yet decided); hook after `resolve` sees the status. Recommend the hook. |
| In-trigger deletion of stale rate-limit rows | `pg_cron` job | pg_cron needs an extension enabled on both stacks, a job row the schema-equivalence check may not compare, and a job pgTAP cannot run on frozen `now()`. In-trigger deletion has a verified in-repo precedent (`access_caller_take`, `506-invitation-rpcs.sql:772-780`). Residue: the last window's rows stay until the next insert (see Pitfall 9). |
| Two voter purposes split by `SENSITIVE_EVENTS` | One purpose | One purpose is simpler UI, but the split maps exactly onto the existing sensitive set (`events.schema.ts:283-290`) and onto Article 9 (only sensitive events are political opinions), so the policy stays a pure function of (event sensitivity, two flags). Recommend two. |
| Env vars for controller/retention | `StaticSettings` | Static settings are edited per instance in a fork and have no "unset" state; retention must match a per-deployment PostHog project; env sits inside the existing fail-closed resolver and startup rule. Recommend env. |

**Installation:** none.

## Package Legitimacy Audit

No external package is installed by this phase. slopcheck was not run because there is nothing to check.

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| (none) | — | — | — | — | — | — |

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## The analytics pipeline as built (evidence)

| Step | Where | What happens today |
|------|-------|--------------------|
| Projection to the browser | `routes/+layout.server.ts:42` returns `analytics: analyticsProjection`; `lib/server/analytics/env.ts:19`; `config.ts:106-108` | `{ active, consentMode, visitIdMode }` only |
| Policy input | `trackingService.svelte.ts:104-109` | `$derived({ projection, globalPrivacyControl, trackEvents, consent: userPreferences[consentPreferenceKey(routeId)]?.consent })` |
| Consent key | `sendPolicy.ts:113-115` | `contestant` → `contestantDataConsent`, **every other route incl. admin and `null`** → `dataCollection` (the Q5 defect) |
| View start | `routes/+layout.svelte:170-171` `afterNavigate` → `startPageview(page.route.id, page.params)`; bfcache `pageshow` `:193-194` | View tracker started on **every** navigation regardless of consent (`viewTracker.ts:226-237` records `visibleSince` immediately) |
| Visibility timer | `routes/+layout.svelte:177-202` | Listeners registered whenever `projection.active`, regardless of consent |
| Flush | `+layout.svelte:152-153` `onNavigate`, `:165` `onDestroy`, `:184-191` hidden/pagehide | `submitAllEvents()` |
| Pageview send | `trackingService.svelte.ts:149` `maySendPageview(input) ? takePageview()` | Sent whenever relay usable (`sendPolicy.ts:146-148`) — **before any choice** (PRIV-01 violation) |
| Event send | `trackingService.svelte.ts:150-155`; `sendPolicy.ts:151-155` | Events only if `trackEvents && (free || granted)`; others discarded at flush |
| Batch | `batchBuilder.ts:34-76` | Pageview first (`ago` 0, no visit id), events with `ago`, caps 50 events / 16 KiB |
| Transport | `relayTransport.ts:102-114` | `fetch(RELAY_PATH = /api/usage, { keepalive, credentials: 'omit' })` |
| Relay | `relay.ts:69-106`, `routes/api/usage/+server.ts` | Drops on provider `none` and any `sec-gpc`; same-origin, JSON, size; zod batch; `appOfRoute(batch.routeId)`; rebuilds pageview from envelope + coarse duration (`:161-175`, 100 ms steps, 6 h cap) |
| Queue | `queue.ts:243-297` | Cap 1000, flush every `ANALYTICS_FLUSH_INTERVAL_MS` (2 s default), shutdown flush |
| Providers | `providers/posthog.ts:42-58` (pageview gets fresh `distinct_id`, `$process_person_profile:false`, `$geoip_disable:true`); `providers/log.ts` (one JSON line to stdout via `toLogRecord`) | |
| Invariant | `noAddressOrAgent.test.ts:26-31,46-57` | Scans `lib/server/analytics`, `lib/analytics`, `lib/contexts/app/tracking`, `routes/api/usage` for `getClientAddress`, `user-agent`, forwarded-address headers and hashing |

Voter prompt: queued once on mount in `(voters)/+layout.svelte:67-78` via `shouldShowVoterPrompt({...policy, voterAppAccessible: appSettings.access.voterApp})` (`sendPolicy.ts:158-166`). Q6's "no prompt" already holds; Q6's "no events, no pageview" does not (the root layout starts views and the `maintenance_shown` event exists).

## Architecture Patterns

### System Architecture Diagram

```
Browser document GET (navigate, Sec-Fetch-Dest: document)
        │
        ▼
hooks.server.ts  sequence(inFlight → supabase → logoutDeadline → paraglide(locale) → appGate(redirects) → serverPageview)
        │                                                                                   │
        │                                                              resolve(event) ─► SSR response
        │                                                                                   │
        │                              ┌────────────────────────────────────────────────────┘
        ▼                              ▼
  serverPageview decides: provider active? GET? !isDataRequest/!isSubRequest/!isRemoteRequest?
        route.id ∈ PAGEVIEW_ROUTES? status 200 + text/html? Sec-GPC absent? no Sec-Purpose prefetch?
        app = appOfRoute(route.id) ──voter──► voterAppOpen() (cached anon RPC; fail-closed) ──closed──► drop
        │yes
        ▼
  pageviewWindow.add({routeId, locale, params (allow-listed), app})   ← no time, no address, no agent
        │  (hour boundary or shutdown)
        ▼
  release: events stamped time = window start, order not by arrival  ──► provider (log | posthog)

Browser after hydration
  root +layout: afterNavigate ──► tracking.startView(route, params)  ── only if maySendEvents(app, purpose 'usage')
  user choice (prompt / opt-in / privacy page) ──► userPreferences[voterConsent|contestantConsent|adminConsent]
  track(name) ──► buffer ──► flush (navigate / hidden / pagehide)
        policy: relayUsable ∧ trackEvents ∧ appOpen ∧ (free ∨ granted(purposeOf(name)))
        │ allowed                                  │ not allowed
        ▼                                          ▼
  buildBatch(view event + events) ─► /api/usage    discard (nothing leaves the browser)
        ▼
  relay: zod (no client 'pageview' any more; 'view' admitted) ─► rebuild ─► queue ─► provider
```

### Recommended file structure (new and changed)

```
apps/frontend/src/
├── hooks.server.ts                         # one import + one entry at the END of sequence(...)
├── lib/server/analytics/
│   ├── config.ts                           # + ANALYTICS_RETENTION_DAYS, ANALYTICS_CONTROLLER_NAME, ANALYTICS_CONTROLLER_CONTACT; processor class; projection fields
│   ├── serverPageview.ts        (new)      # pure: shouldCount(request facts) + buildPageviewKey(); the Handle factory
│   ├── pageviewWindow.ts        (new)      # per-window aggregation + release at window start time; shutdown release
│   ├── voterAppOpen.ts          (new)      # cached anon lookup, fail-closed
│   ├── runtime.ts                          # builds the window beside the queue; exports the handle
│   └── relay.ts                            # 'view' instead of 'pageview'
├── lib/analytics/
│   ├── events.schema.ts                    # 'pageview' member → 'view' (params, duration, COMMON)
│   ├── constants.ts                        # PAGEVIEW_TIME_WINDOW_MS (single source; texts read it)
│   ├── modes.ts                            # AnalyticsProjection + retentionDays, controller, processor
│   └── notice/                  (new)      # pure text model: buildVoterPrompt(), buildPrivacySections(), types
├── lib/contexts/app/
│   ├── userPreferences.type.ts             # voterConsent {usage, research}, contestantConsent, adminConsent
│   ├── consentMigration.ts      (new)      # legacy → new (denied→denied, granted→no choice)
│   ├── appContext.svelte.ts                # setConsent per app/purpose; migration at init
│   └── tracking/{sendPolicy,trackingService.svelte,viewTracker,batchBuilder}.ts
├── lib/dynamic-components/dataConsent/     # equal-prominence choice control; voter prompt with 2 purposes
├── lib/contestant/components/termsOfUse/   # TrackingOptOut → UsageDataOptIn (unticked); TermsOfUse usage section
├── lib/contestant/gates/TermsOfUseGate.svelte
├── lib/dynamic-components/navigation/admin/AdminNav.svelte   # + Privacy item, both states
├── lib/routes/route.ts                     # + AdminAppPrivacy: `${ADMIN}/privacy`
├── routes/+layout.svelte                   # view start + lifecycle listeners gated by the policy
├── routes/(voters)/+layout.svelte, routes/(voters)/privacy/+page.svelte
├── routes/contestant/privacy/+page.svelte
└── routes/admin/privacy/+page.svelte       (new, outside (protected))
apps/supabase/supabase/
├── schema/107-feedback.sql                 # trigger deletes expired rows
├── migrations/00006_feedback_rate_limit_expiry.sql (new) + migrations.manifest.json line
└── tests/database/60-feedback-rate-limit-expiry.test.sql (new)
```

### Pattern 1: Server-side pageview as the last handle

**What:** a `Handle` that calls `resolve(event)` first and then decides whether the finished response was a counted document view. Lives in `lib/server/analytics/serverPageview.ts`, wired as the last element of `sequence(...)` in `hooks.server.ts:148-154`, after `paraglideHandle` (sets `event.locals.currentLocale`, `hooks.server.ts:103`) and `appGateHandle` (whose `redirect()` throws before our handle runs, so a gated redirect is never counted).

**Decision rule (all must hold):**
1. `analyticsConfig.provider !== 'none'` (config fail-closed covers missing controller/retention, see Pattern 6).
2. `event.request.method === 'GET'`.
3. `!event.isDataRequest && !event.isSubRequest && !event.isRemoteRequest` (`__data.json`, internal fetches, remote functions). [VERIFIED: `@sveltejs/kit/types/index.d.ts:1605-1628`]
4. `event.route.id !== null && isPageviewRoute(event.route.id)` (`pageviewRoutes.ts:305`) — excludes API routes, `+server.ts` endpoints, `/auth/confirm` (`PAGES_WITHOUT_PAGEVIEW`), 404s.
5. `response.status === 200` and `content-type` starts with `text/html` (redirects from loads, 404, 500 and the paraglide locale redirect are not counted).
6. `request.headers.get('sec-gpc') === null` — mirror the relay's rule (`relay.ts:77`), which treats any presence as the signal.
7. Navigation-shaped request: `sec-fetch-mode === 'navigate'` and `sec-fetch-dest === 'document'`, and no `sec-purpose` header (Chromium sends `Sec-Purpose: prefetch` / `prefetch;prerender` for speculative loads, and `Sec-Fetch-Dest` is empty for prefetches). [CITED: MDN Sec-Purpose / Speculation Rules pages via search summary; MEDIUM] This is the only bot filter available without reading the user agent (which is forbidden); requests from clients that send no `Sec-Fetch-*` headers (old browsers, most crawlers, curl, uptime probes) are not counted — the count is a lower bound, as the relay already documents (`constants.ts:72`).
8. `app = appOfRoute(route.id)`; for `voter`, `await voterAppOpen()` must be true (Pattern 2).

**Record (the fixed field list of today's pageview minus duration):** `{ name: 'pageview', app, time: <window start>, attributes: { routeId, locale: event.locals.currentLocale, params: allowedPageviewParams(routeId, event.params) } }`. No `visitId` member. `posthog.ts:43` already gives a `pageview` a fresh `distinct_id`.

**Never block the response:** do the voter-open lookup and the add *after* `resolve`, inside `void (async () => { try {...} catch {} })()`, and return the response immediately. A failure is swallowed (a lost count), as `relayTransport.ts` does.

```ts
// Sketch (lib/server/analytics/serverPageview.ts) — shape only
export function createServerPageviewHandle(deps: {
  active: () => boolean;
  voterAppOpen: () => Promise<boolean>;
  add: (key: PageviewKey) => void;
}): Handle {
  return async ({ event, resolve }) => {
    const response = await resolve(event);
    const key = pageviewKeyOf(event, response);     // pure; undefined when rules 1–7 fail
    if (key && deps.active()) {
      void (async () => {
        try {
          if (key.app === 'voter' && !(await deps.voterAppOpen())) return;
          deps.add(key);
        } catch { /* a lost count */ }
      })();
    }
    return response;
  };
}
```

### Pattern 2: Coarsened time with a release window (Q2 linkability)

**What:** `pageviewWindow.ts` holds `Map<serialisedKey, count>` for the current window (recommend **1 hour**, constant `PAGEVIEW_TIME_WINDOW_MS` in `lib/analytics/constants.ts` so the notice text reads the same value). At the window boundary (an `unref`'d timer, like `queue.ts:283-289`) and at `sveltekit:shutdown` (like `registerShutdownFlush`, `queue.ts:305-310`), it expands each key into `count` individual `pageview` events stamped `time = windowStart` and hands them to the provider in slices.

**Why not stamp a coarse time and enqueue immediately:** the provider stores a row at insertion time and the `log` provider writes a stdout line that CloudWatch stamps on arrival; both would re-create the exact second and sit beside the same visitor's consented events in the same 2-second batch — exactly the Q2 "receive timestamp" linkage. Releasing at the window boundary in key order removes both.

**Why aggregate in memory:** bounded memory (keys = routes × locales × allowed params, a few thousand at most) instead of one object per request at election peak; and the shared queue's cap of 1000 (`queue.ts:210`) must not see a burst of 100k events at the hour — release by slicing straight to `provider.capture` (as `queue.flush` does with `batchSize` 100), or through a second queue with its own cap. Record the dropped count only, never content, as the queue does.

**Trade-off (state in the text):** pageview times are "to the hour"; counts appear in PostHog up to an hour late; a crash (not a graceful stop) loses the current window. If the operator prefers a finer granularity, change the one constant; the texts follow.

### Pattern 3: Duration-bearing `view` events only under consent

- `events.schema.ts`: replace the `pageview` member (`:133-141`) with `view`: `{ name: 'view', ...COMMON, attributes: { params, duration } }`. It is **not** sensitive (its params never carry an entity id, `pageviewRoutes.ts:245-250`), so under gated + `memory` it carries the visit id — this is consented data.
- `relay.ts:161-175`: build `view` from the envelope (route id, locale), `allowedPageviewParams`, `coarseDuration`; keep visit id via `keptVisitId`. A client `pageview` now fails the vocabulary and is dropped (counted at debug, `relay.ts:99`).
- `viewTracker.ts`: unchanged logic, but `trackingService.startView(...)` creates a view only when `maySendEvents(policy, 'usage')` is true at that moment; `setConsent(granted)` starts a view for the current route (duration counted from consent, not from page load).
- `routes/+layout.svelte:177-202`: the `$effect` registering `visibilitychange`/`pagehide`/`pageshow` becomes conditional on the policy allowing usage events (not merely `projection.active`), so no visibility timer runs before consent.
- `submitAllEvents`: no pageview; with no events and no view, `buildBatch` returns `undefined` and nothing is sent (already true, `batchBuilder.ts:73-74`).
- Rename across the surface: `startPageview` → `startView`, `PageviewDraft` → `ViewDraft`, `PAGEVIEW_DURATION_*` → `VIEW_DURATION_*`. The forwarded member lists in `appContext.svelte.ts:271-278`, `adminContext`, `contestantContext`, `voterContext` change with it.

### Pattern 4: Consent model — per app, voter per purpose

```ts
// userPreferences.type.ts (shape recommendation)
export type ConsentChoice = { consent: ConsentStatus; date: string };
export type VoterConsentChoice = { usage: ConsentStatus; research: ConsentStatus; date: string };
export type UserPreferences = {
  voterConsent?: VoterConsentChoice;
  contestantConsent?: ConsentChoice;
  adminConsent?: ConsentChoice;
  feedback: {...}; survey: {...};
};
export type ConsentApp = AnalyticsApp;          // 'voter' | 'contestant' | 'admin'
export type ConsentPurpose = 'usage' | 'research';
```

- `consentAppOf(routeId)` = `appOfRoute(routeId)`; `undefined` for `null`/`/auth/confirm`/endpoints → **no consent, no events** (fail-closed; today `null` falls to the voter choice).
- Purpose of an event: `isSensitiveEvent(name) ? 'research' : 'usage'` in the voter app; contestant and admin have one purpose (`usage`) — they emit no sensitive event (the only `track('answer'…)` is `contexts/voter/answerState.svelte.ts`).
- `maySendEvent(input, name)` = `relayUsable ∧ trackEvents ∧ appOpen ∧ (free ∨ granted(app, purposeOf(name)))`. `batchBuilder` receives the allowed subset; the service filters per event.
- `mayFillVisitId` (survey link) requires `research` granted (or `free`), since the survey join is the research use.
- `dataConsent_granted` stays a non-sensitive `usage` event (or gains a `purposes` attribute — optional).

**Migration (on read, at `appContext` construction in the browser, then written back once):**

| Legacy member | Value | New value | Rationale |
|---------------|-------|-----------|-----------|
| `contestantDataConsent` | `granted` | (none) | written by an opt-out box — not an affirmative act (locked Q4) |
| `contestantDataConsent` | `denied` | `contestantConsent: denied` | conservative, not re-asked |
| `dataCollection` | `granted` | (none) → voter re-prompted once | given under an inaccurate "anonymous" text; not informed (Q7) [ASSUMED — see A1] |
| `dataCollection` | `denied` | `voterConsent: { usage: denied, research: denied }` | dismissals are not re-prompted (Q8) |
| `dataCollection` | any | never copied to `adminConsent` | Q5 |
| any `indetermined` | — | (none) | |

Delete the legacy members after migrating. Do **not** bump `staticSettings.appVersion.requireUserDataVersion` — that would wipe the voter's stored answers (`persistedState.svelte.ts:203-210`). Update `tests/tests/utils/privacyAllowlists.ts:109-114` (`ALLOWED_PREFERENCE_MEMBERS`).

### Pattern 5: Notice text assembly from the live configuration

**What:** a pure module `lib/analytics/notice/` that maps a `NoticeConfig` to an ordered list of `{ key: TranslationKey; params?: Record<string, unknown> }` parts, or `undefined` when nothing may be shown. Components render parts with `t(part.key, part.params)`. No string is assembled in code, so every combination stays translatable and testable.

```ts
export type NoticeConfig = {
  app: AnalyticsApp;
  active: boolean;                 // provider configured
  consentMode: ConsentMode;
  visitIdMode: VisitIdMode;
  trackEvents: boolean;
  survey: 'off' | 'on' | 'onWithVisitId';   // appSettings.survey + linkTemplateCarriesVisitId (survey.svelte.ts:10)
  retentionDays: number;
  controller: { name: string; contact: string };
  processor: 'posthog-eu' | 'posthog-us' | 'posthog-other' | 'log';
  pageviewWindow: 'hour';          // from PAGEVIEW_TIME_WINDOW_MS
};
export function buildVoterPrompt(c: NoticeConfig): NoticePart[] | undefined;   // undefined ⇒ no prompt
export function buildPrivacySections(c: NoticeConfig): NoticeSection[];        // always (hosting/AWS section even when inactive)
```

**Parts the texts need (keys new under e.g. `privacy.notice.*`):** what is collected (usage events; for voter research: statement answers = political opinions, results viewed); per-purpose description (usage = improving the app; research = research on voters' opinions); linking (gated+memory: "joined within one visit by an identifier kept only in page memory"; visitIdMode `none`: "events are not joined"; free: "answers are not linked to the visit, other events are"); survey (`onWithVisitId` + research: the visit id travels in the survey link); legal basis (explicit consent Art. 6(1)(a)+9(2)(a); pageview count: legitimate interests Art. 6(1)(f) with GPC as objection) [ASSUMED for reviewer]; controller name + contact; processor + region (PostHog EU cloud, Germany; US remote access under 2021 SCCs; or the deployment's own server log on AWS for `log`); hosting (AWS, CloudFront edges incl. outside the EU) — always shown; retention `{retentionDays}`; withdrawal ("on the privacy page, one click"); pageview count when off ("one count per page load: page type, language, allowed page parameters, app, time to the hour; no duration, no address, no browser identification"; not when GPC); GPC; local storage (answers stay on device). **No part may contain** "anonymous"/"cannot be connected to you" in any configuration with a visit id or with linked answers.

**Fail-closed:** `buildVoterPrompt` returns `undefined` when `!active ∨ !trackEvents ∨ consentMode==='free' ∨ !voterAppOpen ∨ controller missing`; the policy independently refuses consented events when the controller is missing (Pattern 6 makes that a config problem, so `active` is false anyway).

**Overrides:** `t()` checks runtime `translationOverrides` from `appCustomization` first (`i18n/wrapper.ts:19-22`; README says arbitrary keys may be overridden). An override of a notice part would let a deployment re-introduce text that contradicts the live configuration. Recommend refusing overrides for the `privacy.notice.` prefix in `overrides.ts` (setOverrides drops them, with a unit test and a negative control), and retire `dynamic.privacy.dataConsentIntro.popup` and `common.privacy.dataCollection.content` (old anonymity claims) from all 7 locales so stored overrides of them become inert.

**Tests (PRIV-06 "each combination in all seven locales"):**
1. Pure combination test: enumerate `active × consentMode × visitIdMode × trackEvents × survey(3) × app(3)` (= 144 configs) with fixed controller/retention; assert an invariants table per config (e.g. `gated ∧ memory ⇒ 'linked within visit' part ∧ ¬'not linked' part`; `free ⇒ ¬prompt ∧ 'not linked' answers part`; `survey=onWithVisitId ∧ research possible ⇒ survey part`; `survey≠onWithVisitId ⇒ ¬survey part`; prompt parts include controller, processor, retention, withdrawal, political-opinion parts).
2. Locale test: for each config × 7 locales, render parts with the **compiled** Paraglide index by file path (pattern of `i18n/tests/compiledMessages.test.ts`, which needs `yarn workspace @openvaa/frontend paraglide:compile`; vitest aliases `$lib/paraglide/messages` to a stub, so `t()` proves nothing there — `translations.test.ts:8-10`); assert no part returns its own key, no `{placeholder}` remains, the controller name and the retention number appear, and the text matches no anonymity stem `/anonym|anonyym|anonüüm/i` (covers en, sv, da, fr, lb `anonym*`, fi `anonyymi`, et `anonüümne`) in configurations that link data. Negative control: plant an anonymity sentence or drop a locale's key and see red.

### Pattern 6: Configuration (deployment env, fail-closed)

Add to `ANALYTICS_ENV` (`config.ts:11-18`): `ANALYTICS_RETENTION_DAYS` (integer 1–3650), `ANALYTICS_CONTROLLER_NAME` (non-empty, length-capped), `ANALYTICS_CONTROLLER_CONTACT` (an email or an https URL). When `provider !== 'none'` and any is missing/invalid, record a problem — the resolver then resolves the provider to `none` (`config.ts:91`), which stops the server count, the relay and the prompt at once. Never put the raw values into `provided` for the free-text ones (mirror the key/host rule, `config.ts:52`). Derive `processor` from `provider` + `posthog.host` (`eu.i.posthog.com` → `posthog-eu`, `us.i.posthog.com` → `posthog-us`, other → `posthog-other`; `log` → `log`). Extend `toProjection` and `AnalyticsProjection`/`INACTIVE_PROJECTION` (`modes.ts:20-30`) with `retentionDays`, `controller`, `processor` — all public information, and the hydration payload already carries the projection.

**Consequences the planner must schedule (gated by existing tests):**
- `taskEnvironment.test.ts` requires every `ANALYTICS_ENV` name in `infra/modules/frontend-service/task-environment.json`, in the root `.env.example`, and set in every AWS root's `terraform.tfvars` `environment_values` (`infra/envs/example/aws/terraform.tfvars:50-54`, `infra/envs/staging/aws/terraform.tfvars:38-42` — **staging runs `posthog`**).
- `environmentReference.test.ts` requires each name in `apps/docs/.../configuration/environmental-variables/+page.md`.
- `analyticsStartupProblems` is a production startup rule (`requiredEnv.ts:18-23`): a missing value refuses production start. The deploy workflow applies the same commit's Terraform (`.github/workflows/deploy.yml:549`), so staging stays consistent if the tfvars change lands with the code; the downstream `nuorten-2027` instance must add the values at its sync (operator checklist). See A3 for the softer alternative.
- The local `.env` was copied from `.env.example` once (`openvaa-stack-up:19` copies only when absent) — after this change the existing `.env` lacks the new variables, the dev server resolves provider `none`, and every analytics E2E spec fails. Each executor must add the three lines to `.env` before targeted runs (Environment Availability).

### Pattern 7: Voter-app-open server lookup

`voterAppOpen.ts`: with `createSupabaseAnonClient({ fetch })` (no session, so a grant holder's preview of a closed project is not counted), call `rpc('project_open_for_voters', { p_project_id })` (`301-auth-functions.sql:358-370`, granted to anon) and, when open, select `app_settings.settings` for the project and read `access.voterApp !== false` (anon may read the row of an open project; the client adapter does the same, `supabaseDataProvider.ts:106-160`). Cache the boolean per process for a short TTL (recommend 60 s) with single-flight; any error → `false` (no count). This adds no round trip to the request path because it runs after the response (Pattern 1). Optionally also treat `access.underMaintenance` as closed.

Client side: add `appOpen` to the policy input — for voter routes `appSettings.access.voterApp`, for contestant/admin `true` (their own gates render MaintenancePage; Q6 governs voter only).

### Anti-Patterns to Avoid
- **Keeping the name `pageview` for the client event** — double counts consenting visitors' landing pages and makes the relay unable to refuse stale client pageviews.
- **Counting `isDataRequest` requests** — inflated by `data-sveltekit-preload-data` hover preloads and absent on voter navigations.
- **Reading the client address or user agent to filter bots** — forbidden by `noAddressOrAgent.test.ts`; use `Sec-Fetch-*` instead.
- **Stamping the coarse time but enqueueing at once** — the provider's insertion time and the log line time re-create the exact time.
- **Putting the handle's logic in `hooks.server.ts`** — that file is not in the scanned roots of `noAddressOrAgent.test.ts`; keep the logic in `lib/server/analytics/`.
- **Writing consent when the terms are accepted** — Q4 requires independence; let the box itself be the control (write on change), or write nothing when unticked.
- **Bumping `requireUserDataVersion` to drop legacy consent** — wipes the voter's answers.
- **Assembling sentences in code** — breaks translation and the combination test; return keys + params.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Which routes produce a pageview and which params travel | a new route list | `isPageviewRoute` / `allowedPageviewParams` (`pageviewRoutes.ts:305-329`) | Already walked by a route-tree test; validators strip entity ids |
| Route → app | string prefix checks | `appOfRoute` (`appOfRoute.ts:42-47`) | Segment-exact, route-id based |
| Anonymous DB read | a new client factory | `createSupabaseAnonClient` (`lib/supabase/anon.ts:17`) | Named, grep-able, no session |
| Release on shutdown | process signal handling | `SHUTDOWN_EVENT` + `registerShutdownFlush` pattern (`queue.ts:305-310`) | adapter-node emits `sveltekit:shutdown` |
| Env validation | ad-hoc reads | `resolveAnalyticsConfig` + `readValue`/`readVocabulary` (`config.ts:67-173`) | Fail-closed, never logs secrets |
| Stale-row cleanup | a new scheduler | the `access_caller_take` delete-on-take pattern with `FOR UPDATE SKIP LOCKED` (`506-invitation-rpcs.sql:772-780`) | Verified precedent with pgTAP (`59-access-caller-limit.test.sql:393`) |
| Per-locale key parity | ad-hoc checks | `translations.test.ts` (parity, generated union, not-English) and `compiledMessages.test.ts` | Already enforced |
| GPC detection in the browser | new code | `isGlobalPrivacyControlSet` (`sendPolicy.ts:136-138`) | |

## Runtime State Inventory

| Category | Items Found | Action Required |
|----------|-------------|-----------------|
| Stored data | Visitors' browsers: `localStorage['appContext-userPreferences']` envelope with `data.dataCollection` and `data.contestantDataConsent` (`userPreferences.type.ts:4-21`, `appContext.svelte.ts:91`). Database: `private.feedback_rate_limits` rows with clear addresses (`107-feedback.sql:19-26`). | Client-side read-time migration (Pattern 4 table) + write back; DB: the migration deletes expired rows once at apply time and the trigger keeps doing it. |
| Live service config | (a) PostHog project retention — set in PostHog UI, not in git (PRIV-09). (b) Possible `translationOverrides` in deployments' `app_customization` for `dynamic.privacy.dataConsentIntro.popup` / `common.privacy.dataCollection.content` (not in the repo's seeds — `grep` found no reference outside code/messages). (c) Downstream instance `deploy-nuortenvaalikone` env and its own `staticSettings`. | (a) operator; (b) retiring the keys makes such overrides inert — note in checklist; (c) operator adds the 3 env vars at sync. |
| OS-registered state | None — no scheduled jobs; the frontend runs in ECS (verified `infra/modules/frontend-service/*.tf`). pg_cron not used. | None. |
| Secrets/env vars | New non-secret env: `ANALYTICS_RETENTION_DAYS`, `ANALYTICS_CONTROLLER_NAME`, `ANALYTICS_CONTROLLER_CONTACT`; local `.env` (not tracked) lacks them; staging tfvars sets analytics values (`staging/aws/terraform.tfvars:38-42`). | Add to `.env.example`, task-environment.json (`source: value`, `required: false`), example + staging tfvars, docs env page; executors add to local `.env`. |
| Build artifacts | `apps/frontend/src/lib/paraglide/` (generated, gitignored) and `src/lib/types/generated/translationKey.ts` (tracked, generated). Clients holding an old bundle after deploy keep sending client `pageview`. | `paraglide:compile` + `generate:translation-key-type` after message edits (`translations.test.ts:889` gates the union); the relay drops stale client pageviews by vocabulary. |

## Common Pitfalls

### Pitfall 1: The server count only sees entries
**What goes wrong:** Counts drop sharply versus today (one per page load, not per view); dashboards look broken. **Why:** client navigations make no document request. **How to avoid:** state it in the privacy text, the docs (`developers-guide/configuration/analytics`) and the operator checklist; per-view data exists only for consenting visitors (`view` events). **Warning signs:** a test expecting a server pageview after a client navigation.

### Pitfall 2: Prefetch, prerender and bots inflate counts
**How to avoid:** rule 7 of Pattern 1 (`Sec-Fetch-Mode: navigate`, `Sec-Fetch-Dest: document`, no `Sec-Purpose`); unit tests per header combination with negative controls.

### Pitfall 3: Counting redirects and errors
**How to avoid:** count after `resolve`, only `200` + `text/html`; `appGateHandle` redirects throw before an inner handle runs, so the count must be the innermost (last) handle.

### Pitfall 4: Q2 time linkage survives coarsening
**What goes wrong:** coarse `time` but insertion/log time still exact. **How to avoid:** Pattern 2 release window. **Warning sign:** server pageviews enqueued into the same queue in the request path.

### Pitfall 5: Visibility timer before consent
**What goes wrong:** `routes/+layout.svelte:177` registers listeners whenever a provider is active; `afterNavigate` starts a view immediately. **How to avoid:** gate both on the policy; test with consent `undefined` that no listener is registered and no view exists (spy `document.addEventListener`).

### Pitfall 6: Admin inherits through `null`/unknown routes
**What goes wrong:** `consentPreferenceKey(null)` returns `dataCollection` today; any route outside the three apps reads the voter choice. **How to avoid:** `consentAppOf` returns `undefined` → no events; unit test for `null`, `/auth/confirm`, admin routes with voter consent granted.

### Pitfall 7: Unequal prominence
**What goes wrong:** today agree is `variant="main"` and refuse is a plain `color="warning"` button (`DataConsent.svelte:63-76`). **How to avoid:** same `variant`, same size, neutral colour for both (no warning red on refuse), same order weight; a component test asserting identical variant/class sets (and an axe pass).

### Pitfall 8: E2E helpers keyed to the old labels
**What goes wrong:** the voter walk's consent guard matches `/agree to share my data/i` (`tests/tests/fixtures/voter/voter-journey.fixture.ts:93`), the consent fixture exports `CONSENT_PROMPT`, `GRANTED_BUTTON`, `DECLINED_BUTTON` (`consentPrompt.fixture.ts:26-35`), the deployed smoke declines by `DECLINED_BUTTON` (`tests/tests/deployed/voter.smoke.ts:22`), and test ids `terms-tracking-opt-out`, `voter-consent-prompt` (`tests/tests/utils/testIds.ts:361,408`). **How to avoid:** update fixture regexes and test ids together with the labels, in the same plan as the UI.

### Pitfall 9: In-trigger cleanup leaves the last window's rows
**What goes wrong:** rows are deleted only when another feedback insert happens; after the last feedback ever, up to (distinct callers in the last 5 min) rows persist. **How to avoid:** accept and state it (bounded, tiny) or add a scheduled purge later; the migration's one-time `DELETE … WHERE window_start + interval '5 minutes' <= now()` clears the backlog at apply time. The same residue exists for `private.access_throttle` `caller:` rows (`506-invitation-rpcs.sql:625`) — record both in the checklist. [VERIFIED by reading; pg_cron availability on local/hosted: ASSUMED, not checked — Docker not started]

### Pitfall 10: The startup rule turns a missing env var into an outage
See Pattern 6 and A3. Schedule tfvars + `.env.example` + docs in the same plan as the config change.

### Pitfall 11: Overrides re-introduce inaccurate text
See Pattern 5 "Overrides".

### Pitfall 12: Phase 198 and 204 share `hooks.server.ts`
198 changes the session round trip (supabase handle); 204 adds client error reporting. 211 should own only one import and one `sequence` element; plans name the lines. 211 depends on 198 (roadmap).

## Code Examples

### Rate-limit trigger with expiry (shape; follows `access_caller_take`)
```sql
-- Source pattern: apps/supabase/supabase/schema/506-invitation-rpcs.sql:772-780
-- inside public.check_feedback_rate_limit(), after the upsert of p_client_ip:
DELETE FROM private.feedback_rate_limits r
WHERE r.ip_address IN (
  SELECT x.ip_address
  FROM private.feedback_rate_limits x
  WHERE x.ip_address <> p_client_ip
    AND x.window_start + p_window_secs <= now()
  FOR UPDATE SKIP LOCKED
);
```
Migration `00006_feedback_rate_limit_expiry.sql`: `WHAT IT CHANGES.` / `WHAT IT LEAVES.` paragraphs (README convention), `CREATE OR REPLACE FUNCTION public.check_feedback_rate_limit()` identical to the edited `schema/107-feedback.sql`, a one-time cleanup `DELETE`, manifest line with `shasum -a 256`. pgTAP (new file `60-feedback-rate-limit-expiry.test.sql`, or extend `35-…`): BEGIN/plan/`create_test_data()`; insert a rate-limit row for TEST-NET-2 address, `UPDATE … SET window_start = now() - interval '6 minutes'` (now() is frozen per transaction, README:296-300), insert feedback from another address as anon with `request.headers`, assert the old row is gone and the new row exists, plus a control that a row inside its window survives; ROLLBACK.

### Equal-prominence choice (shape)
```svelte
<!-- both buttons identical in variant and colour; order is the only difference -->
<Button onclick={() => choose('granted')} variant="secondary" text={t('privacy.notice.choice.accept')} />
<Button onclick={() => choose('denied')}  variant="secondary" text={t('privacy.notice.choice.decline')} />
```

## State of the Art

| Old Approach (current tree) | Current Approach (this phase) | Impact |
|--------------|------------------|--------|
| Client pageview with duration before consent | Server count per page load, hour window; client `view` only under consent | Fewer, coarser anonymous counts; per-view data from consenting visitors only |
| Contestant opt-out bundled with terms | Separate unticked opt-in | Fewer contestant events |
| Admin reads voter choice | Admin's own opt-in | Admin events only after admin opt-in |
| One voter purpose, "anonymous" text | One research purpose (CONTEXT A2; the two-purpose split first proposed here is superseded), Art. 9 explicit text from live config | No re-prompt: previous grants are kept (CONTEXT A1) |
| Rate-limit addresses kept forever | Deleted after the window | Storage limitation satisfied up to residue (Pitfall 9) |

## Infrastructure facts for PRIV-09 (verified in code)

- CloudFront distribution (`infra/modules/frontend-service/edge.tf:59`) has **no `logging_config`**; ALB `aws_lb.this` (`origin.tf:49-59`) has **no `access_logs`** block. [VERIFIED: grep for `logging|access_logs` over `infra/**/*.tf`]
- WAF rate rule on `/api/usage` (`waf.tf`) has `sampled_requests_enabled = false` (`waf.tf:64,71`) and no `aws_wafv2_web_acl_logging_configuration`; it counts viewer addresses in memory for rate limiting only.
- ECS task logs: CloudWatch with `log_retention_days` (`service.tf:7`, allowed values `variables.tf:162`). The `log` provider writes events there; its retention must equal `ANALYTICS_RETENTION_DAYS` (checklist).
- Frontend server reads a client address only in `/api/diagnostics` (`routes/api/diagnostics/+server.ts:40-59`), gated by `DEPLOYMENT_DIAGNOSTICS`, returned in the response, not logged. `handleError` logs error/status only (`hooks.server.ts:161-164`).
- `public.feedback` also stores `user_agent` and `url` with no retention (`107-feedback.sql:86-89`) — outside the locked scope; record in the checklist for the reviewer.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | SUPERSEDED by CONTEXT § Operator answers A1 (keep old voter grants; no migration). Original claim: Voter `dataCollection: granted` must be dropped (re-prompt) because it was given under an inaccurate text | Pattern 4 | If the operator wants to keep prior grants, PostHog keeps receiving linked answers from visitors who never saw the Art. 9 text — legal risk; if dropped unnecessarily, one extra prompt per returning visitor |
| A2 | SUPERSEDED by CONTEXT § Operator answers A2 (one research purpose, no two-flag model). Original claim: Two voter purposes split by `SENSITIVE_EVENTS` (usage vs research) is the right split | Pattern 4/5 | If the operator wants one purpose, the prompt and policy are simpler; the split must be confirmed at discuss/plan |
| A3 | SUPERSEDED by CONTEXT § Operator answers A3 (analytics inactive and an error logged; the server starts). Original claim: Missing controller/retention with an active provider should be a startup problem (refuse production start), consistent with `posthog` without key | Pattern 6 | Downstream instance refuses to start after sync until set; alternative is provider `none` + error log without refusal |
| A4 | Hour granularity for server pageview time and release | Pattern 2 | Too coarse for the operator's needs, or not coarse enough for the reviewer |
| A5 | `Sec-Purpose` values `prefetch` / `prefetch;prerender`, `Sec-Fetch-Dest` empty on prefetch | Pattern 1 | Search-summary sources only (MDN host unreachable in this session); a wrong rule miscounts prefetches |
| A6 | pg_cron is not needed; in-trigger deletion satisfies "addresses expire" with the stated residue | Feedback retention | Reviewer may require bounded absolute expiry → add pg_cron later |
| A7 | Legal basis wording (6(1)(a)+9(2)(a) for events; 6(1)(f) + GPC for the count), complaint to "a data protection authority" | Pattern 5 | Draft only; the reviewer signs off (PRIV-09) |
| A8 | Contestant/admin consent per browser (not per account) is acceptable | Pattern 4 | Shared computers: one candidate's opt-in applies to the next; Art. 7(1) demonstrability is weak — reviewer question |
| A9 | Processor classification by PostHog host (EU/US/other) is accurate for text | Pattern 6 | A custom host gets generic wording |

## Open Questions (RESOLVED)

1. **Re-prompt voters who granted under the old text?** Recommendation: yes (A1). Confirm with the operator before execution.
   RESOLVED: no re-prompt. CONTEXT § Operator answers, A1: stored voter `granted` values are kept (no real user has granted yet), so the voter app needs no consent-storage migration; plan 09 migrates only the Contestant App's legacy `contestantDataConsent` member, never to `granted`.
2. **Opt-in placement for existing candidates who accepted the terms already.** They will never see the gate again; they stay at "no choice" (no events) unless they visit the privacy page. Recommendation: accept; optionally a one-time, dismissible opt-in notice on the contestant home (not required by the decisions).
   RESOLVED: no existing candidates exist (CONTEXT § Operator answers, "Existing candidates"), so no migration and no one-time notice. Plan 11 adds the unticked opt-in to the terms gate and the Contestant privacy page.
3. **Admin opt-in UI.** Recommendation: the same equal-buttons control as a dismissible prompt queued once on the first `(protected)` admin page when no `adminConsent` exists, plus the control on the new admin privacy page. Dismissal = refusal. (Discretion: the Contestant gate uses an unticked checkbox; both can share the low-level choice control.)
   RESOLVED by plan 12: a prompt with equal agree/decline choices queued once on mount of the protected Admin layout when no `adminConsent` is stored (dismissal stores `denied`), plus the same control on the new `/admin/privacy` page linked from the Admin menu; the key `adminConsent` comes from plan 09.
4. **Should `access.underMaintenance` stop voter counting too?** Recommendation: yes, treat as closed in `voterAppOpen`.
   RESOLVED: yes. Plan 04's server lookup (`voterAppOpen.ts`) counts `access.underMaintenance === true` as closed, and plan 09's client predicate treats maintenance as closed the same way (no prompt, no events).
5. **Write `denied` when the contestant leaves the box unticked?** Recommendation: the box writes on change only; leaving it unticked writes nothing.
   RESOLVED by plan 11: `UsageDataOptIn` writes on change only (ticking stores `granted`, unticking `denied`); leaving it unticked writes nothing, and accepting the terms writes no consent.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | build, vitest | ✓ | v24.21.0 | — |
| Yarn | workspace scripts | ✓ | 4.18.1 | — |
| Docker | Supabase, E2E, `check:schema-equivalence` | ✓ installed, **not started** | — | run `openvaa-stack-up` before DB/E2E work |
| Supabase CLI | pgTAP, `db:types`, `db:lint:sql` | ✓ | /usr/local/bin/supabase | — |
| psql | witness, pgTAP helpers | ✓ | — | — |
| Compiled Paraglide | locale × combination test, `compiledMessages.test.ts` | ✓ (`src/lib/paraglide/` present) | — | `yarn workspace @openvaa/frontend paraglide:compile` |
| Local `.env` analytics vars | E2E analytics projects | ✗ for the 3 new vars | — | add `ANALYTICS_RETENTION_DAYS`, `ANALYTICS_CONTROLLER_NAME`, `ANALYTICS_CONTROLLER_CONTACT` to `.env` when Plan 01 lands |
| E2E host | targeted runs | 4 CPUs, `E2E_SLOW_HOST=1` | — | `--project` runs (per user note) |

**Missing dependencies with no fallback:** none.
**Missing with fallback:** the local `.env` lines (manual add).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest (frontend, tests workspace), Playwright (E2E), pgTAP via Supabase CLI |
| Config file | `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts`; `apps/supabase/supabase/tests/database/` |
| Quick run command | `yarn workspace @openvaa/frontend test:unit src/lib/contexts/app/tracking src/lib/server/analytics src/lib/analytics` |
| Full unit suite | `yarn test:unit` (root: frontend, packages, tests utils, infra) |
| DB tests | `cd apps/supabase && npx supabase test db` (stack up) |
| E2E targeted | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>` |
| E2E analytics standalone | `PLAYWRIGHT_ANALYTICS_STANDALONE=1 tests/scripts/e2e-run.sh --run-dir … --project analytics-default-standalone` and `PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free tests/scripts/e2e-run.sh --run-dir … --project analytics-consent-free` (`playwright.config.ts:983-1006, 1022`) |
| Full E2E (phase end, after 197) | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| PRIV-01 | server record: fields, no duration/visitId, window-start time, GPC/prefetch/data/redirect/404/endpoint not counted | unit | `… test:unit src/lib/server/analytics/serverPageview.test.ts src/lib/server/analytics/pageviewWindow.test.ts` | ❌ Wave 0 |
| PRIV-01 | scanned roots still clean (new modules) | unit | `… test:unit src/lib/server/analytics/noAddressOrAgent.test.ts` | ✅ |
| PRIV-01 | zero relay requests before the choice (voter, contestant, admin) | E2E | `voter-pageview-only` (rewritten: nothing sent), `analytics-default-standalone` (`analytics-gpc` control, `analytics-privacy`) | ✅ rewrite |
| PRIV-02 | `view` only when granted/free; no listeners/view before consent; view starts at grant | unit + E2E | `sendPolicy.test.ts`, `trackingService.svelte.test.ts`, `viewTracker.test.ts`, `routes/layout.tracking.svelte.test.ts`; E2E `voter-prefs-tracking`, `analytics-consent-free` | ✅ rewrite |
| PRIV-03 | unticked opt-in, acceptance independent, legacy not consent | unit + E2E | `TermsOfUseGate.svelte.test.ts`, `consentMigration.test.ts` (new), `appContext.dataConsent.svelte.test.ts`; E2E `contestant-terms-tracking` (in `voter-prefs-tracking` / standalone), `contestant-terms-gate-phone`, `contestant-a11y-scan` | ✅/❌ |
| PRIV-04 | admin own key; voter grant → no admin events | unit + E2E | `sendPolicy.test.ts`; E2E in `analytics-privacy.spec.ts` (grant voter, visit admin, no relay request); `admin-account-flows` (entry scans incl. menu) | rewrite |
| PRIV-05 | voter closed → no prompt/events/count | unit + E2E | `voterAppOpen.test.ts` (new), `sendPolicy.test.ts`; E2E `perm-access-disable` or `perm-closed-project` assert no relay request | ❌ Wave 0 for unit |
| PRIV-06 | prompt parts per combination; 7 locales; no anonymity claim; equal prominence | unit | `src/lib/analytics/notice/notice.test.ts`, `notice.locales.test.ts` (needs compiled Paraglide), `DataConsent.svelte.test.ts`, `DataConsentPopup.svelte.test.ts` | ❌ Wave 0 |
| PRIV-07 | privacy link on every page (menus), admin privacy route, one-step withdrawal | unit + E2E | `ContestantNav.svelte.test.ts`, new AdminNav test, `pageviewRoutes.test.ts` (route-tree walk fails until `AdminAppPrivacy` listed), `routeConsistency.test.ts`; E2E `a11y-smoke` (voter privacy), `admin-account-flows`, `contestant-entry-scan` | partial |
| PRIV-08 | retention env resolved and shown; rate-limit expiry | unit + pgTAP | `config.test.ts`, `taskEnvironment.test.ts`, `environmentReference.test.ts`; `npx supabase test db` (new 60-… file) | ❌ Wave 0 for pgTAP |
| PRIV-09 | operator paperwork | manual | `211-OPERATOR-CHECKLIST.md` | ❌ |

### Sampling Rate
- **Per task commit:** the quick unit command for the touched directory, plus `yarn workspace @openvaa/frontend check` for type errors.
- **Per plan close:** `yarn test:unit`, `yarn lint:check`, `yarn build`, and one targeted E2E run per project the plan touches.
- **Phase gate:** one full E2E run judged against the last full run with summed deltas (after Phase 197 is green).

### E2E projects a plan must cover in targeted runs
| Touched area | Projects |
|--------------|----------|
| Client pipeline / relay vocabulary | `voter-pageview-only`, `analytics-default-standalone` (standalone form of `voter-prefs-tracking`), `analytics-consent-free` (free mode), `voter-journey` (consent guard regex) |
| Voter prompt + privacy page | `analytics-default-standalone`, `a11y-smoke`, `voter-journey`, `voter-journey-mobile` |
| Contestant opt-in / terms / privacy | `analytics-default-standalone` (contestant-terms-tracking), `contestant-terms-gate-phone`, `contestant-a11y-scan`, `contestant-entry-scan`, `contestant-journey`, `contestant-email-registration`, `contestant-code-registration`, `contestant-identity-provider` (terms gate on the way) |
| Admin privacy + nav + prompt | `admin-account-flows`, `admin-access` |
| Voter-closed behaviour | `perm-access-disable` or `perm-closed-project` (both in the perm chain — a `--project` run pulls their setup chain; check run time) |
| Visual baselines (opt-in, CI blocking) | `visual-regression` if the prompt/privacy page is captured — check `visual-regression.spec.ts` before closing |

### Wave 0 Gaps
- [ ] `apps/frontend/src/lib/server/analytics/serverPageview.test.ts`, `pageviewWindow.test.ts`, `voterAppOpen.test.ts`
- [ ] `apps/frontend/src/lib/analytics/notice/notice.test.ts` and `notice.locales.test.ts`
- [ ] `apps/frontend/src/lib/contexts/app/consentMigration.test.ts`
- [ ] `apps/supabase/supabase/tests/database/60-feedback-rate-limit-expiry.test.sql`
- [ ] Admin privacy page + AdminNav component test

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | — |
| V3 Session Management | no (relay omits credentials, `relayTransport.ts:109`) | — |
| V4 Access Control | yes (DB) | `private` schema, SECURITY DEFINER trigger with `search_path=''`, no API role grants |
| V5 Input Validation | yes | zod `EventSchema` (relay), env resolver vocabulary/range checks, `allowedPageviewParams` validators |
| V6 Cryptography | no (no hashing — forbidden by the invariant test) | — |
| V7/V8 Error handling, Data protection | yes | no address/agent/hash in analytics code (`noAddressOrAgent.test.ts`), counts-only logging, no secret in problems |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Re-identification by joining pageview time with access logs or consented events | Information disclosure | hour window release (Pattern 2); no access logs (verified); no address/agent |
| Forged `routeId`/params in a `view` batch | Tampering | relay rebuilds from vocabulary + allowlist (`relay.ts:161-180`) |
| Inflated server counts (bots, prefetch) | Tampering (data quality) | `Sec-Fetch-*` / `Sec-Purpose` rules; lower-bound semantics |
| Deployment override contradicting live config text | Repudiation / misinformation | refuse overrides for the notice prefix |
| Rate-limit table growth / address retention | Information disclosure | in-trigger expiry + migration cleanup |

## Proposed Plan Decomposition (waves and file ownership)

| Plan | Wave | Scope (requirements) | Files owned |
|------|------|----------------------|-------------|
| 211-01 | 1 | Config + projection (PRIV-08 setting, Pattern 6) | `lib/server/analytics/config.ts(+test)`, `env.ts`, `lib/analytics/modes.ts`, `routes/+layout.server.ts` (doc only), `.env.example`, `infra/modules/frontend-service/task-environment.json`, `infra/envs/{example,staging}/aws/terraform.tfvars`, docs env-variables page |
| 211-02 | 1 | Feedback rate-limit expiry (PRIV-08) `[db]` | `schema/107-feedback.sql`, `migrations/00006_…sql`, `migrations.manifest.json`, `tests/database/60-…test.sql` (+ `yarn db:types` no-op check, `db:lint:sql`) |
| 211-03 | 2 | Server pageview (PRIV-01, PRIV-04 count, PRIV-05 server) | `lib/server/analytics/{serverPageview,pageviewWindow,voterAppOpen,runtime}.ts(+tests)`, `lib/analytics/constants.ts` (window constant), `hooks.server.ts` (one import + one sequence entry) |
| 211-04 | 2 | Client pipeline + consent model (PRIV-01 client, PRIV-02, PRIV-04/05 client) | `lib/analytics/{events.schema,events.fixtures,eventCatalogue.test}.ts`, `lib/server/analytics/relay.ts(+test)`, `lib/contexts/app/tracking/*`, `userPreferences.type.ts`, `consentMigration.ts`, `appContext.svelte.ts` (+admin/contestant/voter forwarders), `routes/+layout.svelte`, `layout.tracking.svelte.test.ts`; E2E `voter-pageview-only`, relay-capture fixture, `privacyAllowlists.ts` |
| 211-05 | 2 | Notice model + all strings, 7 locales (PRIV-06/07 text) | `lib/analytics/notice/*`, `messages/*/{privacy,common,dynamic,…}.json` (7 locales), `translationKey.ts`, `lib/i18n/overrides.ts(+test)` |
| 211-06 | 3 | Voter prompt + voter privacy page + voter-closed (PRIV-05/06/07 voter) | `dynamic-components/dataConsent/*`, `routes/(voters)/+layout.svelte`, `routes/(voters)/privacy/*`; E2E voter specs + `consentPrompt.fixture.ts`, `voter-journey.fixture.ts`, `deployed/voter.smoke.ts`, `testIds.ts` (voter ids) |
| 211-07 | 3 | Contestant opt-in + Admin opt-in + admin privacy route (PRIV-03/04/07) | `contestant/components/termsOfUse/*`, `contestant/gates/TermsOfUseGate.svelte`, `routes/contestant/privacy/+page.svelte`, `routes/admin/privacy/+page.svelte` (new), `routes/admin/(protected)/+layout.svelte` (prompt), `AdminNav.svelte`, `lib/routes/route.ts`, `lib/analytics/pageviewRoutes.ts`; E2E contestant/admin specs + fixtures, `testIds.ts` (contestant/admin ids) |
| 211-08 | 4 | Cross-app E2E, docs, operator checklist, phase-end full run (PRIV-09) | `tests/tests/specs/voter/analytics-privacy.spec.ts`, `apps/docs/…/analytics/+page.md`, publishers' app-settings page, `211-OPERATOR-CHECKLIST.md` |

Dependencies: 03 needs 01 (fail-closed provider) only for the `active` flag; 04 needs 01 (projection type); 05 needs 01 (projection fields) and 04's consent types (agree the `ConsentApp`/`ConsentPurpose` types in 01 or at the top of 04 to let 04 and 05 run in parallel); 06 needs 04+05; 07 needs 04+05; 08 needs all. `testIds.ts` is split by section between 06 and 07 — name the sections in the plans. 211 as a whole waits for Phase 198 (hooks.server.ts) and closes after Phase 197.

## Sources

### Primary (HIGH confidence — read in this session)
- `apps/frontend/src/lib/analytics/{modes,appOfRoute,analyticsEvent.type,constants,events.schema,pageviewRoutes}.ts`
- `apps/frontend/src/lib/contexts/app/tracking/{sendPolicy,trackingService.svelte,viewTracker,batchBuilder,relayTransport,visitId,trackingService.type}.ts`
- `apps/frontend/src/lib/server/analytics/{config,env,relay,queue,runtime,noAddressOrAgent.test}.ts`, `providers/{posthog,log,provider.type}.ts`
- `apps/frontend/src/hooks.server.ts`; `routes/+layout.server.ts`, `routes/+layout.svelte`, `routes/(voters)/+layout.svelte`, `routes/(voters)/privacy/+page.svelte`, `routes/contestant/privacy/+page.svelte`, `routes/admin/+layout.svelte`
- `apps/frontend/src/lib/contexts/app/{userPreferences.type,appContext.svelte,survey.svelte}.ts`, `lib/contexts/utils/persistedState.svelte.ts`
- `apps/frontend/src/lib/dynamic-components/dataConsent/*`, `lib/contestant/{gates/TermsOfUseGate,components/termsOfUse/*}.svelte`, `lib/dynamic-components/navigation/{voter,contestant,admin}/*`
- `apps/frontend/messages/en/{privacy,common,dynamic}.json`, `messages/README.md`, `src/lib/i18n/{README.md,wrapper.ts,tests/*}`
- `apps/frontend/src/lib/server/startup/requiredEnv.ts`, `taskEnvironment.test.ts`/`environmentReference.test.ts` headers
- `apps/supabase/supabase/schema/{107-feedback,109-deployment-settings,106-app-settings,301-auth-functions,506-invitation-rpcs}.sql`, `migrations/*`, `README.md`, `tests/database/{35,59}-*.sql`
- `infra/modules/frontend-service/{edge,origin,waf,service}.tf`, `task-environment.json`, `infra/envs/*/aws/terraform.tfvars`, `.github/workflows/deploy.yml`
- `tests/playwright.config.ts`, `tests/tests/fixtures/{voter/consentPrompt,voter/voter-journey,shared/relayCapture}.fixture.ts`, `tests/tests/utils/privacyAllowlists.ts`, `tests/tests/deployed/voter.smoke.ts`
- `node_modules/@sveltejs/kit/types/index.d.ts:1595-1630` (2.70.3)

### Secondary (MEDIUM)
- Sec-Purpose / speculative loading headers: [MDN Sec-Purpose](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Sec-Purpose), [MDN Speculation Rules API](https://developer.mozilla.org/en-US/docs/Web/API/Speculation_Rules_API), [http.dev sec-purpose](https://http.dev/sec-purpose), [Chromium PrerenderFallback commit](https://chromium.googlesource.com/chromium/src/+/5df53e057eec8f9dd6ae8e9feb05d7c9b259b527) — via search summary only; `developer.mozilla.org` could not be fetched from this session (host not in the allowed network domains).

### Tertiary (LOW)
- Legal framing of the texts (bases, complaint route, transfer wording): from `211-LEGAL-REVIEW.md` and training knowledge; for the reviewer.

## Metadata

**Confidence breakdown:**
- Codebase map and change points: HIGH — every claim cites a file and line read in this session.
- Architecture recommendations: MEDIUM — consistent with the code's own patterns, not prototyped.
- Pitfalls: HIGH for code-derived ones (1, 3, 5–8, 10–12); MEDIUM for 2 and 4; MEDIUM for 9 (pg_cron availability not checked).
- Legal text content: LOW by design (PRIV-09 review).

**Research date:** 2026-11-30
**Valid until:** 2026-12-30 (stable code; re-check `hooks.server.ts` after Phases 198 and 204 land)
