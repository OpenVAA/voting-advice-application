---
gsd_state_version: 1.0
milestone: v2.18
milestone_name: Contestant App — Production Readiness for Nuorten vaalikone 2027
current_plan: 211-13
status: executing
stopped_at: Completed 211-13-PLAN.md
last_updated: "2026-11-30T23:10:00.000Z"
last_activity: "2026-11-30 — Completed 211-13 (retired texts, docs, PRIV-09 operator checklist, phase-end full run green 762/762)"
progress:
  total_phases: 16
  completed_phases: 0
  total_plans: 13
  completed_plans: 13
  percent: 100
---

# Project State

## Project Reference

See: .planning/PROJECT.md (section "Current Milestone (workstream `contestant-production`): v2.18 …", updated 2026-11-28)

**Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.
**Current focus:** Wave A — Phases 196, 197, 198, 199, 200 (no dependencies on each other)

## Current Position

Phase: 211 (Privacy Compliance — Consent, Pageview and Retention), executing on `feat/privacy-compliance`; wave A (196–200) unchanged
Plan: 211-13 complete (13 of 13 plans done); phase close waits on Phase 197 (standing rule) and the PRIV-09 operator checklist
Status: Executing phase 211
Last activity: 2026-11-30 — Completed 211-13: the superseded consent texts (privacy.analytics/dataCollection/dataConsentIntro/dataConsentLabel/trackingOptOut/usageData, common.privacy, dynamic.privacy.dataConsentIntro) retired from all seven locales; the cookies text points to the usage-data section; developers' and publishers' docs describe the server page-load count, per-app opt-ins and the live-config notice; generated docs regenerated; PRIV-06 reworded to one research purpose (A2); `211-OPERATOR-CHECKLIST.md` written; phase-end full run `tests/e2e-runs/211-13-full` green, 762/762, matching the expected 758 (full3) − 8 (base-branch difference) + 12 (phase deltas). PRIV-09 stays pending on the operator. Before that, 211-12: the Admin App asks its own unticked opt-in once, on the first protected page (`DataConsentPopup` with `app="admin"`, queued by the protected admin layout when `shouldShowAdminPrompt` holds and the Admin prompt exists; dismissal is a decline); only `adminConsent` lets it send; `/admin/privacy` (public, in the Admin menu signed in and signed out) shows `buildPrivacySections('admin')` with one-click withdrawal; E2E: nothing before the choice, nothing after a decline, a `view` after the Admin grant, axe on the open prompt and the page. PRIV-04, PRIV-07 and PRIV-08 ticked. Before that, 211-11: accepting the Contestant terms writes no consent; under the terms the gate shows the Contestant notice (`buildConsentPrompt`) and a separate unticked opt-in (`UsageDataOptIn`) that alone writes `contestantConsent`; the terms text lost its acceptance-implies-consent usage-data section; the Contestant privacy page shows `buildPrivacySections` with one-click withdrawal; E2E: an unticked acceptance stores nothing and sends nothing. PRIV-03 ticked. Before that, 211-10: the voter prompt and the voter privacy page are built from the live configuration (`buildConsentPrompt` / `buildPrivacySections`) and rendered as plain text by `ConsentNotice`; agree and decline are identical `prominent` buttons (unit class test, E2E box/style test); the prompt is queued only when `shouldShowVoterPrompt` holds and a prompt exists; one-click withdrawal on the privacy page; the prompt's nested information dialog is gone. PRIV-06 ticked. Before that, 211-09: each app reads and writes its own consent (`dataCollection` voter, `contestantConsent`, `adminConsent`); routes outside the three apps and a closed voter app (access.voterApp off or under maintenance) send nothing; the old `contestantDataConsent` is never read and is removed at init; E2E: no Admin/Contestant send after a voter grant, closed voter app silent. PRIV-05 ticked. Before that, 211-08: `pageview` is gone from the wire vocabulary and the relay's rebuild branch; a browser's pageview is dropped and counted as a failed event, so the server count is the only pageview. PRIV-01 and PRIV-02 ticked. Before that, 211-07: the browser sends no pageview and nothing before the choice; the `view` event (with its duration) and the lifecycle listeners only while `maySendEvents`; `refreshView` on a consent change; analytics E2E rewritten (zero relay requests before the choice). The plan-04 double count ends here

Progress: [██████████] 100%

## Progress

**Phases Complete:** 0 of 15
**Current Plan:** 211-13 (complete)

## Accumulated Context

### Decisions

- Phase numbering starts at 196 (181–190 are v2.17's, 191–195 the `nuorten-2027` workstream's).
- OPS-01 is executed in the `deployment` workstream (Phase 189.1.2); Phase 196 only verifies and records it. OPS-02's ticking of v2.16 Phases 178 and 179 belongs to the root record; Phase 196 verifies it.
- PERF-05 is Phase 197 because every later phase's closing full E2E run depends on it.
- Operator ruling (2026-11-28): maximise parallelism (explicit true dependencies, five waves A–E) and batch operator interventions (wave C: Phase 206 review/walk/browser sitting and Phase 207 Terraform/AWS staging sessions; wave E: Phase 210 rehearsal, production checks, approval). Terraform/AWS steps are operator-attended sessions on the operator's machine.
- Every phase except 196 and 197 closes only after PERF-05 (197) is green; their work runs in parallel with it.
- PERF-04 sits with LOAD-05/06 in Phase 207 (one staging session, PERF-04 before the load run); LOAD follows PERF-02/03 (198) and the UX work (205), and precedes the runbook (210). ADMIN-04 is Phase 208 (wave C), ADMIN-05/06 Phase 209 (wave D). OPS-04 is last (210).
- A11Y-10 sits in automated Phase 200; A11Y-13 joins the manual sitting of Phase 206 with I18N-10, I18N-11 and A11Y-08.
- Operator decisions on the privacy review (2026-11-30): linked answers are personal data collected on explicit Article 9 consent, with texts built from the live settings (Q7); pageviews are counted by the server and duration-bearing view events wait for consent (Q1–Q3); the Contestant App and the Admin App each get a separate, unticked opt-in (Q4, Q5).

- 211-01: the analytics notice facts (retention, controller name and contact, processor class) are deployment env read by `lib/server/analytics/config.ts`, required whenever a provider is set; a missing or invalid one resolves provider `none` and is logged, and is excluded from the startup rule (A3). Processor class: `eu.i.posthog.com` → `posthog-eu`, `us.i.posthog.com` → `posthog-us`, other host → `posthog-other`, `log` → `log`.
- 211-01: staging tfvars leave the three notice variables empty until the operator names the staging controller (staging analytics off, error logged); an operator question for the PRIV-09 sitting. Local `.env` files that predate 211-01 need the three lines from `.env.example`.
- 211-02: feedback rate-limit addresses expire in the trigger (in-trigger delete with FOR UPDATE SKIP LOCKED, as access_caller_take; no pg_cron); migration 00006 deletes the expired backlog once. Residue: rows of the last window stay until the next feedback insert (for the 211-13 operator checklist). PRIV-08 stays open until the retention period is shown in the texts.
- 211-03: the relay builds the client pageview and the `view` with one `viewAttributes` (batch route id and locale, allowlisted params, coarse duration); the view is not sensitive and keeps its visit id under `keptVisitId`, so PostHog links it to the visit (unlike the pageview). `track()` cannot emit `view`. PRIV-02 stays open until plans 04, 07 and 08.
- 211-04: the server counts pageviews (all three apps) in `serverPageviewHandle`, the LAST element of `hooks.server.ts`'s `sequence(...)` — Phase 198/204 merges keep it last. Counts are held in a one-hour window and released at the boundary/shutdown stamped with the window start, no duration/visit id. Voter routes count only when an anonymous `getAppSettings` says the voter app is open (60 s cache, fail closed; fresh provider per lookup). A page load is counted twice (server + client pageview) until plan 07; nothing deploys in between.
- 211-05: the browser's duration-bearing record is named a view (`startView`, `takeView`, `ViewDraft`, `MAX_VIEW_DURATION_MS`, `VIEW_DURATION_ROUNDING_MS`); the wire `pageview`, the route allowlist names and the batch field `pageview` keep theirs until plan 07 changes the behaviour.
- 211-06: notice texts are ordered `privacy.notice.*` key parts from `lib/analytics/notice` (`buildConsentPrompt`, `buildPrivacySections`, `noticeConfigOf`), a pure function of the projection, `trackEvents`, voter-app open and the survey link; absent facts = inactive. Voter: one research purpose, explicit consent Art. 9(2)(a); Contestant/Admin: improvement purpose, consent Art. 6(1)(a); pageview count and free-mode events: legitimate interests with GPC objection (drafted for the PRIV-09 reviewer). Components (plans 10–12) render parts as text via `t(part.key, part.params)`. `setOverrides` drops `privacy.notice.` keys.
- 211-07: the browser sends no pageview (only the server counts it, ending plan 04's double count). A view is timed, and its `view` event (first in the batch, with the visit id of a non-sensitive event) sent, only while `maySendEvents`; the root layout's lifecycle listeners are gated on it too. `setDataConsent` = `resetAllEvents` → `refreshView` → track the grant; `refreshView` is withheld from `AppContext` (`Omit`). E2E absence checks use `expectNoRelayRequest` (flush points + barrier request) on a hydrated page.
- 211-08: `pageview` is not in the wire vocabulary; the vocabulary refuses it, so the relay drops a browser's pageview as an invalid event (counted, content never logged). Every wire event may carry `visitId`. The server count (211-04) builds its `pageview` `AnalyticsEvent`s outside the vocabulary; the PostHog `PAGEVIEW` mapping stays. PRIV-01 and PRIV-02 ticked.
- 211-09: consent is per app — `consentPreferenceKey` maps `appOfRoute` to `dataCollection` / `contestantConsent` / `adminConsent`, `undefined` outside the apps; `SendPolicyInput` has `app` and `appOpen` and `maySendEvents` needs both; only the voter app closes (`access.voterApp !== false && access.underMaintenance !== true`, as the server lookup). `shouldShowAdminPrompt` exists for plan 12; `shouldShowVoterPrompt` still accepts `voterAppAccessible` for plan 10 to drop. The legacy `contestantDataConsent` is removed in the browser at appContext construction, never copied; `requireUserDataVersion` untouched. PRIV-03/04 stay open until the opt-in UIs (211-11, 211-12).
- 211-10: `ConsentNotice` (plain-text parts/sections) and `noticeConfigFor(app, policy, survey)` in `dynamic-components/dataConsent` are the shared surface for 211-11/12. `DataConsent` buttons are both `variant="prominent"` (class string icon-independent); inline description is `privacy.notice.choice.current.*` without a date. A consent prompt or control is shown exactly when `buildConsentPrompt(config)` is defined (control also needs `relayUsable`). `shouldShowVoterPrompt` no longer takes `voterAppAccessible`. Do not run `svelte-kit sync` (lint/check/build) during an E2E run: it reloads every page of the dev server.
- 211-11: the Contestant terms acceptance writes no consent; `UsageDataOptIn` (notice above an unticked box, `aria-describedby`) alone writes `contestantConsent`, and is shown only when `shouldShowConsentChoice` (renamed from `shouldShowContestantOptOut`) holds AND `buildConsentPrompt` is defined; otherwise, with a provider active, the gate links to the privacy page. `TermsOfUse` carries no usage-data text, and nothing in production source references `privacy.usageData.*` or `privacy.trackingOptOut.*` (plan 13 may retire them). Contestant privacy page = `TermsOfUse` + `buildPrivacySections('contestant')` + inline `DataConsent`. PRIV-03 ticked.
- 211-13: retired the superseded consent keys in all seven locales (production source read none); docs and generated docs on the shipped model; PRIV-06 = one research purpose (operator answer A2); PRIV-09 is operator work tracked in `211-OPERATOR-CHECKLIST.md`. Phase-end full run `211-13-full` green, 762/762.
- 211-12: every app's prompt is `DataConsentPopup` with an `app` prop (default voter; test id `${app}-consent-prompt`); the protected admin layout queues it once on mount when `shouldShowAdminPrompt` holds and `buildConsentPrompt('admin')` is defined (it can open over a gate view on that first page; accepted). `/admin/privacy` is public by construction (outside `(protected)`, not an entry route) and listed for pageviews. A `data-testid` on a `NavItem` replaces its `nav-menu-item` id, so menu items the shared menu reader must find carry none. PRIV-04, PRIV-07, PRIV-08 ticked.

### Roadmap Evolution

- Phase 211 added (2026-11-30): Privacy Compliance — Consent, Pageview and Retention (PRIV-01..09), wave B after Phase 198, from a legal first pass; Phase 206 now also waits for it. Developed on branch `feat/privacy-compliance` off `planning/v2.18-contestant-production`.

### Blockers / Concerns

- Phase 196 waits on v2.17 Phase 189.1.2, still open in `.planning/workstreams/deployment/ROADMAP.md`.
- Phases other than 196 and 197 cannot close until PERF-05 is fixed (cardinal E2E rule).
- Phase 211 stack lock: `tests/e2e-runs/.stack.lock` is held by dockerd/containerd in this container, which inherited the fd from `flock … openvaa-stack-up`. Every later `flock` on it blocks until dockerd is restarted outside a lock. Start the stack with `flock -o` (the child does not inherit the fd).

## Session Continuity

**Last session:** 2026-11-30
**Stopped At:** Phase 211 executed, reviewed (REVIEW-FIX applied) and verified (`human_needed`); post-fix full run `211-postfix-full` 763/763 green
**Resume File:** None
**Next:** close phase 211 once its gates clear (its close waits on Phase 197 per the standing rule, and PRIV-09 on the operator checklist); `/gsd:plan-phase 196 --ws contestant-production` (and 197–200 in parallel) remains open
