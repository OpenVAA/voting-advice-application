# Phase 211: Privacy Compliance — Consent, Pageview and Retention - Context

**Gathered:** 2026-11-30
**Status:** Ready for planning
**Source:** a legal first pass (`211-LEGAL-REVIEW.md` in this directory, verbatim) plus the operator's answers to its three open forks on 2026-11-30

<domain>
## Phase Boundary

The app's analytics and the data it keeps must match the legal first pass's reading of GDPR and the ePrivacy rule (Finnish section 205, Article 5(3)). This phase covers:

- the voter app's pageview and its consent prompt;
- the Contestant App's and the Admin App's consent;
- behaviour while a project's voter app is not open;
- the privacy texts and where they are linked;
- retention of analytics events and of the feedback rate limiter's network addresses.

Paperwork (the PostHog DPA, the DPIA, the transfer record, the access-log check and the legal reviewer's sign-off) is the operator's step at the end of the phase. The phase produces the inputs for it but does not do it.

The roadmap's Requirements are PRIV-01..PRIV-09 (`../../REQUIREMENTS.md`), and its success criteria are in `../../ROADMAP.md` § Phase 211.

</domain>

<decisions>
## Implementation Decisions

### Q1–Q3 — the pageview (LOCKED, operator 2026-11-30)
- In gated mode the browser sends **nothing** to the analytics relay before the visitor's choice.
- The pageview is **counted by the server** from the page request: no script, no visibility timer, no duration. The record is the fixed field list of today's pageview minus anything the server cannot know without the client. It has no address, no user agent and a **coarsened timestamp** (granularity is Claude's discretion; state it in the privacy text).
- Server-side counting runs whatever the `trackEvents` setting and the consent choice are, as today's client pageview does, and **honours the Global Privacy Control signal (`Sec-GPC: 1`) as an objection**. It runs only when a provider is active.
- **Duration-bearing view events start only once consent is granted** (or in consent-free mode `free`). The visibility timer and the view tracker run only then.
- The privacy text says that pageviews are counted while tracking is off, and explains what a counted pageview holds.

### Q4 — the Contestant App (LOCKED)
- A **separate, unticked opt-in** checkbox, independent of accepting the terms of use. Accepting the terms never implies consent, and the terms can be accepted with the box unticked.
- The stored choice from the old opt-out reading (`contestantDataConsent`) must not be read as consent. A stored value written under the old semantics is migrated to "no choice" or "denied", never to "granted". Changing the storage key is acceptable.
- Withdrawing is as easy as opting in: the setting can be changed later from a place reachable in the Contestant App.

### Q5 — the Admin App (LOCKED; the operator chose an opt-in over the review's "no detailed events")
- The Admin App asks **its own separate, unticked opt-in** and keeps its own stored choice (a new `ConsentPreferenceKey`).
- It **never** reads the voter app's or the Contestant App's choice. Today `consentPreferenceKey()` maps every non-contestant route, admin included, to `dataCollection`; that is the defect to fix.
- Admin pageviews are counted by the server like the other apps (GPC honoured).

### Q6 — projects whose voter app is not open (LOCKED by the review's minimisation reading)
- While the voter app is not accessible, the voter app counts no pageview, sends no events and shows no prompt.
- The Contestant App and the Admin App follow their own opt-ins (they are open before the voter app by design).

### Q7 — linked political answers (LOCKED: path 2, accept personal data)
- Linked answers stay as they are: one visit id across a visit in gated mode, and the survey link may carry it. They are treated as **special-category personal data** (political opinions, Article 9) and collected only on **explicit consent**.
- The voter prompt is rewritten for explicit consent:
  - it names that statement answers (political opinions) are collected;
  - it either gives research and app improvement **separate choices**, or names **one** purpose only (Claude's discretion; separate choices are preferred if the send policy can carry two flags cleanly);
  - it names the controller, the processor (PostHog, EU cloud), the retention period and how to withdraw;
  - it makes **no claim of anonymity** ("completely anonymously", "cannot be connected to you") that the configuration contradicts.
- **The texts match the live configuration** (operator's explicit instruction). Prompt and privacy page are built from the running settings: whether a provider is active, `consentMode` (`gated`/`free`), `visitIdMode` (`memory`/`none`), whether the survey link is on and whether it carries the visit id, and the retention period. Each combination yields an accurate text. In `free` mode, where sensitive events carry no visit id, the text may say those answers are not linked to the visit. Unit tests cover every combination.
- The controller's identity and the retention period come from settings (static or deployment). When the controller is not configured, the app shows no prompt and sends no consented events. Planner to confirm the fail-closed shape.

### Q8 — prominence and withdrawal (LOCKED)
- Agree and refuse (or decline) are **equally prominent**: same component variant, size and position weight. Dismissing counts as refusal and is not re-prompted (unchanged).
- A privacy page is reachable from **every page** of the Voter, Contestant and Admin Apps (footer or menu). Withdrawal there takes one step.

### Q9 — retention and transfers (LOCKED for code; paperwork is operator)
- The analytics **retention period** is a deployment setting (days). The texts state it, and the operator matches PostHog's project retention to it (PRIV-09).
- The privacy page lists processors and regions: PostHog EU cloud, with US remote access under the 2021 SCCs; AWS and CloudFront edges. This text is drafted for the legal reviewer's sign-off.

### Outside the questions — feedback rate-limit addresses (LOCKED)
- `private.feedback_rate_limits` keeps `ip_address` with no expiry. Rows whose window has passed are removed in an **appended migration**. The approach is Claude's discretion: delete stale rows inside the rate-limit trigger, or a scheduled `pg_cron` job if it is available locally and on hosted Supabase. A pgTAP test shows a row older than its window is gone. The baseline schema file is also updated per the migration convention.

### Operator answers to the research's open questions (LOCKED, 2026-11-30)
- **A1, old voter grants:** **keep them.** No real user has given a grant yet, so stored voter `granted` values stay valid and no consent-storage migration is needed for the voter app.
- **A2, purposes:** **one research purpose.** The voter prompt asks one explicit consent, naming research only, which covers every consented event: the sensitive (linked-answer) events, the duration-bearing `view` events and the survey link's visit id. There is no second "usage" purpose and no two-flag consent model. The text must not mention app improvement as a separate purpose.
- **A3, missing controller or retention configuration while a provider is active:** **analytics off and an error logged.** The app starts. The projection reports analytics inactive (no prompt, no events, no server pageview count), and the server logs an error naming the missing variables. The variables are not added to the startup rule that fails boot.
- **Existing candidates:** **none exist.** The Contestant App's new opt-in needs no migration or one-time prompt for candidates who accepted the terms under the opt-out reading. A fresh storage key (or a plain unticked default) is enough. The same holds for the Admin App.
- A4 (time granularity) and A8 (consent per browser) are Claude's discretion. Use one hour unless research shows it breaks something, and state the per-browser scope in the privacy text.

### Claude's Discretion
- Where the server-side pageview is emitted (`hooks.server.ts` `handle` versus the layout server load), and how a document request is told apart from data, asset and API requests; the coarsening granularity.
- Exact setting names and where they live (`StaticSettings` versus deployment env read by `lib/server/analytics/config.ts`).
- The prompt's component layout, provided agree and refuse are equally prominent and the axe gate passes.
- Whether the Contestant App's and the Admin App's opt-in reuse one component.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Source of this phase
- `.planning/workstreams/contestant-production/phases/211-privacy-compliance-consent-pageview-and-retention/211-LEGAL-REVIEW.md`: the legal first pass (Q1–Q9) and the operator's decisions.
- `.planning/workstreams/contestant-production/ROADMAP.md` § Phase 211, and `REQUIREMENTS.md` PRIV-01..09.

### The analytics system as built
- `apps/frontend/src/lib/analytics/modes.ts`: consent modes, visit-id modes, apps and the server projection.
- `apps/frontend/src/lib/analytics/analyticsEvent.type.ts` and `apps/frontend/src/lib/analytics/appOfRoute*`: event shapes and the route-to-app map.
- `apps/frontend/src/lib/contexts/app/tracking/sendPolicy.ts`: every send rule (pageview, events, prompts, visit id, survey fill) and `consentPreferenceKey()`.
- `apps/frontend/src/lib/contexts/app/tracking/{trackingService.svelte.ts,viewTracker.ts,batchBuilder.ts,relayTransport.ts,visitId.ts}`: the client pipeline.
- `apps/frontend/src/lib/contexts/app/userPreferences.type.ts`: `ConsentPreferenceKey` and `ConsentStatus`.
- `apps/frontend/src/lib/server/analytics/{config.ts,env.ts,relay.ts,queue.ts,runtime.ts,providers/*}`: the server relay and providers. `noAddressOrAgent.test.ts` is the no-address invariant a server-side pageview must also keep.
- `apps/frontend/src/hooks.server.ts`: the request hook.
- `apps/frontend/src/lib/dynamic-components/dataConsent/{DataConsent.svelte,DataConsentInfoButton.svelte}`: the voter prompt.
- `apps/frontend/src/lib/contestant/components/termsOfUse/TermsOfUse.svelte` and `apps/frontend/src/lib/contestant/gates/TermsOfUseGate.svelte`: the Contestant App's bundled opt-out.
- `apps/frontend/src/lib/contexts/admin/adminContext.svelte.ts`, `contexts/app/appContext.svelte.ts`, `contexts/voter/voterContext.svelte.ts` and `contexts/contestant/contestantContext.svelte.ts`: where tracking is wired per app.
- `apps/frontend/messages/<locale>/*.json`: the strings ("dataConsent" texts with today's anonymity claims), in all seven locales.

### Feedback retention
- `apps/supabase/supabase/schema/107-feedback.sql` (`private.feedback_rate_limits`, `check_feedback_rate_limit`) and `apps/supabase/supabase/schema/109-deployment-settings.sql`.
- `apps/supabase/README.md`: migration convention (appended migration, `yarn db:types`, `yarn db:lint:sql`, pgTAP).

### Infrastructure (Q2)
- `infra/modules/frontend-service/*`: ECS task log retention (`log_retention_days`). No CloudFront or load-balancer access logging is configured in `infra/` (checked 2026-11-30). The operator confirms this at PRIV-09.

### Project rules
- `CLAUDE.md`: the cardinal E2E rule, the targeted-run ruling, comment hygiene, the context destructuring rule, and localization in all locales.
- `.agents/code-review-checklist.md`.
- `Skill("components")`: context reactivity, the axe gate, `concatClass`.
- `Skill("database")`: migrations, RLS, pgTAP.

</canonical_refs>

<specifics>
## Specific Ideas

- Today's English popup text: "Could we collect your data completely anonymously for research purposes and to improve the application? We do not use cookies, and the data cannot be connected to you." It must go. The new text is built from parts chosen by configuration.
- The `free` consent mode (no prompt, sensitive events without visit id) must also get an accurate notice. It sends no linked answers, but events still flow, so its privacy text describes that. Whether `free` mode remains lawful under Article 5(3) is a question for the legal reviewer; record it in the operator's PRIV-09 checklist and change nothing here.
- Write an operator checklist file `211-OPERATOR-CHECKLIST.md` for PRIV-09: PostHog DPA, retention, DPIA, transfer record, log check, legal sign-off, and the questions the review left to the reviewer (the Working Life Act on admin consent, the Finnish research exemption, `free` mode under 5(3), geo-restriction of viewers).

</specifics>

<deferred>
## Deferred Ideas

- Geo-restricting CloudFront viewers (Q9): an operator decision recorded in the checklist, not built here.
- Path 1 of Q7 (anonymising linked answers): not chosen.
- The Digital Omnibus relaxation: not law; revisit if it passes.

</deferred>

---

*Phase: 211-privacy-compliance-consent-pageview-and-retention*
*Context gathered: 2026-11-30 from the legal review and the operator's decisions*
