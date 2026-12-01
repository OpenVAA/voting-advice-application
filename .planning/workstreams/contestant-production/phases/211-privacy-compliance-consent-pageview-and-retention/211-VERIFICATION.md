---
phase: 211-privacy-compliance-consent-pageview-and-retention
verified: 2026-11-30T23:05:00Z
status: human_needed
score: 8/9 must-haves verified (SC 9 / PRIV-09 is operator paperwork, pending by design)
overrides_applied: 0
gaps: []
human_verification:
  - test: "PRIV-09 operator checklist, sections 1-7 of 211-OPERATOR-CHECKLIST.md: PostHog DPA executed, PostHog project retention set equal to ANALYTICS_RETENTION_DAYS, DPIA and transfer record written, hosted CloudFront/ALB/WAF logging and ECS task logs checked for addresses and page paths, legal reviewer sign-off of the privacy.notice.* texts"
    expected: "Every box in sections 1-7 ticked with its proof filed; then PRIV-09 is ticked in REQUIREMENTS.md"
    why_human: "Paperwork, a hosted PostHog setting, hosted AWS console state and a qualified legal reviewer; none of it is in the repository"
  - test: "Decide whether trigger-driven expiry of private.feedback_rate_limits (and the same residue in private.access_throttle) meets 'the feedback rate-limit addresses expire'"
    expected: "Either accepted (record an override) or a scheduled purge (pg_cron or equivalent) is added in a follow-up"
    why_human: "Rows whose window has passed are deleted only by the next feedback insert from another address; with no further feedback a row keeps its address indefinitely. The local DB held 3 such stale rows at verification time. CONTEXT allowed this approach, so it is a legal-adequacy judgement, not a code defect"
  - test: "Translation quality and legal adequacy of privacy.notice.* in da, et, fr and lb"
    expected: "A reviewer confirms the Article 9 consent text, controller/processor/retention/withdrawal sentences are correct in those four locales"
    why_human: "The checklist's legal sign-off (section 7) covers fi, sv and en only; the unit test proves every key renders, differs from the base locale and contains no anonymity stem, not that the wording is legally correct"
  - test: "Privacy link reachability while an app shows its maintenance page"
    expected: "Operator/reviewer accepts that under access.underMaintenance or access.contestantApp=false the Contestant and Admin maintenance views show no privacy link while the server still counts their pageviews (only voter routes consult the voter-open lookup)"
    why_human: "SC 7 says 'every page'; the maintenance page (routes/(voters)/+layout.svelte:101-104, routes/+layout.svelte:257) renders no menu and no privacy link. A scoping judgement"
  - test: "Phase close gate: Phase 197 (PERF-05) must be green before Phase 211 closes"
    expected: "Phase 197 completed; 211 then closes on its existing green full run or a re-run if the tree moved"
    why_human: "ROADMAP standing rule; Phase 197 is 'Not started' (no phase directory). Not a defect of this phase"
---

# Phase 211: Privacy Compliance — Consent, Pageview and Retention Verification Report

**Phase Goal:** Analytics and the data the app keeps meet GDPR and the ePrivacy rule (Finnish section 205) as the legal first pass of November 2026 reads them. Nothing runs in the visitor's browser for analytics before they choose. Each app asks for its own opt-in. A voter's linked answers are treated as special-category data, collected only on explicit consent, with texts built from the running configuration. Every address and event kept has a retention period.
**Verified:** 2026-11-30T23:05Z, HEAD `0a7e13a4c` (branch `feat/privacy-compliance`)
**Status:** human_needed
**Re-verification:** No (initial verification)

## Goal Achievement

### Observable Truths (ROADMAP success criteria = PRIV-01..09)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Gated mode: no analytics request before the choice; the server counts the pageview with no duration, address or UA and a coarsened time; browser test shows zero relay requests; unit test shows the record (PRIV-01) | ✓ VERIFIED | `hooks.server.ts:149-156` puts `serverPageviewHandle` last in `sequence`. `lib/server/analytics/serverPageview.ts:52-65` counts only GET document navigations (status 200 HTML, `Sec-Fetch-Mode: navigate`/`Dest: document`, no `Sec-Purpose`, any `Sec-GPC` is an objection); `factsOf` (74-93) reads no address, UA or forwarded header. `pageviewWindow.ts:90-95` stamps each event with the hour start (`PAGEVIEW_TIME_WINDOW_MS`). `runtime.ts:31-63` wires the window, and with provider `none` the handle passes through. Fail-closed when notice facts are missing: `config.ts:127-137` resolves provider to `none`, `hooks.server.ts:47` logs the problems. Client pageview removed: `events.schema.ts:12`, `relay.ts:12`, `sendPolicy.ts:8`. Tests: `serverPageview.test.ts` (27 cases, 39-260), `pageviewWindow.test.ts:70` ("stamped with the window start and nothing else of time or visit"); E2E `analytics-privacy.spec.ts:246` (Contestant, Admin and voter apps send nothing before the choice), `voter-pageview-only.spec.ts:51`, `analytics-gpc.spec.ts:103` |
| 2 | Duration-bearing `view` events only after consent or in `free` mode, a test per consent state (PRIV-02) | ✓ VERIFIED | `sendPolicy.ts:67-75` (`maySendEvents` needs `free` or `granted`); `trackingService.svelte.ts:141-187` starts and times a view only under `maySendEvents`, `refreshView` on a consent change via `appContext.svelte.ts:366-383`. Tests: `trackingService.svelte.test.ts`, `viewTracker.test.ts`; E2E undecided/denied `voter-prefs-tracking.spec.ts:272`, granted `analytics-privacy.spec.ts:258` (view with numeric duration, no pageview), free `voter-tracking-consent-free.spec.ts:211` |
| 3 | Contestant App: separate unticked opt-in, independent of the terms; terms without the box send nothing; old opt-out choice not read as consent (PRIV-03) | ✓ VERIFIED | `UsageDataOptIn.svelte:48-69` (unticked unless `contestantConsent === 'granted'`, writes only on change); `TermsOfUseGate.svelte:52-91` (acceptance never writes a consent); per-app key `sendPolicy.ts:15-30`; legacy `contestantDataConsent` dropped without copying `appContext.svelte.ts:358-364,399`. Tests: `UsageDataOptIn.svelte.test.ts`, `TermsOfUseGate.svelte.test.ts`; E2E `contestant-terms-tracking.spec.ts:205,236,278,306`, `analytics-privacy.spec.ts:334` |
| 4 | Admin App: own unticked opt-in, never reads another app's choice; test grants voter consent and sees no Admin events (PRIV-04) | ✓ VERIFIED | `adminConsent` key `userPreferences.type.ts:16,38`; `routes/admin/(protected)/+layout.svelte:37-47` queues the Admin prompt via `shouldShowAdminPrompt` (`sendPolicy.ts:97-99`). E2E `analytics-privacy.spec.ts:307` (voter grant, then Admin and Contestant pages: zero relay batches), `:398` (Admin prompt, nothing before the choice, axe, decline), `:428` (grant stores `adminConsent` alone). Note: the inheritance test visits the Admin login page, not a protected page; the policy is the same per-route function, and `sendPolicy.test.ts` covers the key mapping |
| 5 | Voter app not open: no voter analytics and no prompt (PRIV-05) | ✓ VERIFIED | Client: `trackingService.svelte.ts:116-117` (`appOpen` false for a closed voter app), `sendPolicy.ts:93`. Server: `serverPageview.ts:121` with `voterAppOpenLookup.ts:12-19` (voterApp false, underMaintenance true, closed project, error all mean closed). Tests: `voterAppOpen.test.ts`, `voterAppOpenLookup.test.ts`, `serverPageview.test.ts:224,234`; E2E `perm-access-disable.spec.ts:137` and control `:160` |
| 6 | Voter prompt: explicit Art. 9 consent naming political opinions, one purpose, controller/processor/retention/withdrawal named, no anonymity claim, built from the live config, every combination × 7 locales, agree/refuse equally prominent (PRIV-06) | ✓ VERIFIED | `analytics/notice/buildNotice.ts:117-148` (voter prompt: `prompt.voter.collected`, `purpose.research` only, `basis.explicitConsent`, linking per mode, controller, processor, retention, refusal, withdrawal, per-browser scope); config from live settings `noticeConfigOf` 216-253 / `dataConsent/noticeConfig.ts`; `privacy.notice.*` cannot be overridden (`i18n/overrides.ts` `PROTECTED_OVERRIDE_PREFIXES`). Equal prominence: `DataConsent.svelte` both buttons `variant="prominent"` in a two-column grid. Tests: `notice.locales.test.ts:65-112` (all 7 locales × every config from `notice.fixtures.ts` allNoticeConfigs, no anonymity stem, controller/contact/retention present), `notice.test.ts`; E2E `voter-prefs-tracking.spec.ts:455`. No `anonym/anonyym/anonüüm` remains in any `messages/*` file |
| 7 | Privacy page linked from every page of all three apps; states pageview counting while tracking is off, live collection, processors/regions/transfer basis; one-step withdrawal (PRIV-07) | ✓ VERIFIED (warning) | Links: `VoterNav.svelte:90`, `ContestantNav.svelte:177-180,198-201` (signed in and out), `AdminNav.svelte:60,65` (signed in and out), `TermsOfUseGate.svelte:94`. Pages: `routes/(voters)/privacy/+page.svelte`, `routes/contestant/privacy/+page.svelte`, `routes/admin/privacy/+page.svelte` (outside the protected group), sections from `buildPrivacySections` `buildNotice.ts:165-213` (pageview count, events, controller+retention, processor with region and SCC basis, hosting/CloudFront). One-step withdrawal via inline `DataConsent`. Tests: page unit tests for all three; E2E `contestant-terms-tracking.spec.ts:306`, `admin-account-flows.spec.ts:541,553`, axe scans of all three privacy pages. Warning: maintenance views carry no menu or privacy link (see human item 4) |
| 8 | Retention is a deployment setting shown in the texts; feedback rate-limit addresses expire, appended migration, pgTAP (PRIV-08) | ✓ VERIFIED (warning) | `ANALYTICS_RETENTION_DAYS` read in `config.ts:24,129-133,202-212`, rendered by `retentionPart` in prompt and page; wired in `infra/modules/frontend-service/task-environment.json`, `.env.example:347-353`, `docker-compose.dev.yml`. Migration `00006_feedback_rate_limit_expiry.sql` (in manifest) plus baseline `schema/107-feedback.sql`; the applied local function contains the delete (checked with `pg_proc`). pgTAP `tests/database/60-feedback-rate-limit-expiry.test.sql` (6 assertions). Warning: the expiry is triggered by the next insert, not by time (see human item 2). The pgTAP file was not re-run by this verifier (it needs the `supabase test db` harness on the shared stack); 211-02-SUMMARY records 3025/3025 green |
| 9 | Operator: PostHog DPA and retention, DPIA, transfer record, access-log check, legal sign-off (PRIV-09) | ? HUMAN (pending by design) | `211-OPERATOR-CHECKLIST.md` exists with sections 1-10; all boxes open. Staging leaves the three notice variables empty (`infra/envs/staging/aws/terraform.tfvars`), so staging analytics is off until the operator fills them (checklist §6) |

**Score:** 8/9 truths verified; truth 9 is operator work and pending as expected.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `apps/frontend/src/lib/server/analytics/serverPageview.ts` | server pageview decision + handle | ✓ VERIFIED | Wired through `runtime.ts` → `hooks.server.ts` last handle |
| `apps/frontend/src/lib/server/analytics/pageviewWindow.ts` | hour-coarsened aggregated release | ✓ VERIFIED | Wired in `runtime.ts:43-54`, shutdown release |
| `apps/frontend/src/lib/server/analytics/voterAppOpen.ts` + `voterAppOpenLookup.ts` | closed-voter-app check | ✓ VERIFIED | Wired in `runtime.ts:57-60` |
| `apps/frontend/src/lib/server/analytics/config.ts` | retention, controller, processor, fail-closed | ✓ VERIFIED | Projection carries `notice` only when active |
| `apps/frontend/src/lib/analytics/notice/*` | notice model from live config | ✓ VERIFIED | Used by the voter layout, Admin protected layout, `UsageDataOptIn`, `TermsOfUseGate`, three privacy pages |
| `apps/frontend/src/lib/contexts/app/tracking/sendPolicy.ts` | per-app consent, no send before choice | ✓ VERIFIED | Used by `trackingService`, layouts, privacy pages |
| `apps/frontend/src/lib/contestant/components/termsOfUse/UsageDataOptIn.svelte` | unticked opt-in | ✓ VERIFIED | Rendered by `TermsOfUseGate`; old `TrackingOptOut` deleted |
| `apps/frontend/src/routes/admin/privacy/+page.svelte`, Admin prompt in `admin/(protected)/+layout.svelte` | Admin page and prompt | ✓ VERIFIED | Linked from `AdminNav` |
| `apps/supabase/supabase/migrations/00006_feedback_rate_limit_expiry.sql` + pgTAP 60 | expiry | ✓ VERIFIED (warning) | See truth 8 |
| `211-OPERATOR-CHECKLIST.md` | PRIV-09 instrument | ✓ VERIFIED | Present, complete outline |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `hooks.server.ts` | `serverPageviewHandle` | last element of `sequence(...)` (149-156) | WIRED |
| `serverPageview` handle | PostHog/log provider | `pageviewWindow.add` → `provider.capture` (`runtime.ts:43-61`) | WIRED |
| `TrackingServiceImpl` | `maySendEvents` / `consentPreferenceKey` | `$derived` policy input (`trackingService.svelte.ts:106-120`) | WIRED |
| `setDataConsent` | `refreshView` | `appContext.svelte.ts:377` | WIRED |
| config `notice` facts | prompt and page text | `analyticsProjection` → `noticeConfigFor` → `buildConsentPrompt`/`buildPrivacySections` | WIRED |
| `env.ts` problems | server log | `hooks.server.ts:47` | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| Voter prompt / privacy pages | controller, retention, processor | `ANALYTICS_*` env → `resolveAnalyticsConfig` → projection | Yes (E2E 455 asserts the server's controller and retention appear) | ✓ FLOWING |
| Server pageview count | route, locale, params | `RequestEvent` + response | Yes | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Phase unit tests (analytics, tracking, notice, consent, terms gate, Admin nav, routes, i18n) | `npx vitest run` on those dirs in `apps/frontend` | 135 files, 11 609 tests passed | ✓ PASS |
| Test-utility unit tests | `vitest run` `analyticsEnvTemplates`, `messages`, `privacyAllowlists` | 54 passed | ✓ PASS |
| Typecheck | `yarn workspace @openvaa/frontend check` | 2501 files, 0 errors, 0 warnings | ✓ PASS |
| Migration applied locally | `pg_proc` source of `check_feedback_rate_limit` contains the `SKIP LOCKED` delete | `t` | ✓ PASS |
| Phase-end full E2E | read `tests/e2e-runs/211-13-full` | head `a3bcbc823` (only planning docs differ to HEAD), exit 0, wrapper-exit 0, no VOID marker, `results.json` stats expected 762 / unexpected 0 / flaky 0 / skipped 0, retries 0; every analytics/consent/privacy test listed above passed | ✓ PASS (not re-run, per instruction) |

### Probe Execution

Not applicable: no probes declared by the phase.

### Requirements Coverage

| Requirement | Description | Status | Evidence |
|-------------|-------------|--------|----------|
| PRIV-01 | No browser send before choice; server-side pageview | ✓ SATISFIED | Truth 1 |
| PRIV-02 | `view` only after consent / free | ✓ SATISFIED | Truth 2 |
| PRIV-03 | Contestant unticked opt-in, old opt-out ignored | ✓ SATISFIED | Truth 3 |
| PRIV-04 | Admin own opt-in, no inheritance | ✓ SATISFIED | Truth 4 |
| PRIV-05 | Closed voter app silent | ✓ SATISFIED | Truth 5 |
| PRIV-06 | Article 9 prompt, one research purpose (A2), live-config text | ✓ SATISFIED | Truth 6 |
| PRIV-07 | Privacy page in all three apps | ✓ SATISFIED (warning) | Truth 7 |
| PRIV-08 | Retention setting; feedback address expiry | ✓ SATISFIED (warning) | Truth 8 |
| PRIV-09 | Operator paperwork | ? NEEDS HUMAN | Pending, checklist ready |

No orphaned requirements: REQUIREMENTS.md maps exactly PRIV-01..09 to Phase 211, and every one is claimed by a plan.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte` | 48 | `TODO: i18n the Jobs Monitoring text` | ℹ️ Info | Comes from before this phase (commit `9722cd085`); not a TBD/FIXME/XXX marker |
| `apps/frontend/src/routes/(voters)/privacy/+page.svelte` | content block | `dynamic.privacy.content` and `privacy.cookies.content` are still overridable by a deployment and are rendered next to the protected notice | ℹ️ Info | A deployment override could reintroduce a contradicting claim outside `privacy.notice.*`. Today's strings contain no anonymity claim |
| — | — | No TBD/FIXME/XXX were added; the comment-hygiene references use only the bare `see phase 211` form | — | — |

### Human Verification Required

1. **PRIV-09 operator checklist.** Complete sections 1-7 of `211-OPERATOR-CHECKLIST.md`: DPA, PostHog retention = `ANALYTICS_RETENTION_DAYS`, DPIA, transfer record, hosted log check, legal sign-off. Expected: every box ticked with its proof, then PRIV-09 ticked. Why human: paperwork, hosted settings and a legal reviewer.
2. **Feedback rate-limit expiry is triggered by the next insert.** Test: decide whether this meets "addresses expire" (checklist §8 "Residual addresses"). Expected: accept it with an override, or add a scheduled purge. Why human: the code matches the CONTEXT-allowed approach, but a row of the last window keeps its address indefinitely if no feedback follows. The local DB held 3 such rows at verification time.
3. **da/et/fr/lb notice texts.** The legal sign-off covers fi/sv/en only. Expected: a reviewer confirms the four other locales. Why human: wording correctness.
4. **Maintenance views have no privacy link.** Test: open a Contestant or Admin route with `access.underMaintenance` on (or `access.contestantApp` off). Expected: a reviewer accepts that the maintenance page has no privacy link while those apps' server pageviews are still counted, or asks for a link. Why human: a scoping judgement on "every page".
5. **Phase close gate.** Phase 197 (PERF-05) is not started. Under the standing rule, Phase 211 cannot close until it is green.

### Gaps Summary

There are no code gaps. Every code-deliverable success criterion (1-8) is backed by implementation, wiring, unit tests that pass in this verification, and E2E tests that passed in the phase-end full run `211-13-full` (762/762, no flaky tests, no retries, no void marker, run head differing from HEAD only in planning documents). The remaining items are human or operator items: PRIV-09 paperwork (pending by design), two legal-adequacy judgements (trigger-driven rate-limit expiry, maintenance-page links), the review of four non-signed-off locales, and the ROADMAP standing rule that holds the phase's close until Phase 197 is green.

---

_Verified: 2026-11-30T23:05Z_
_Verifier: Claude (gsd-verifier)_

## Post-review full run (2026-12-01)

After the review fixes (`211-REVIEW-FIX.md`, HEAD `941365f9d`), the full suite was run again: `tests/e2e-runs/211-postfix-full`, 763 passed, 0 failed, 0 did not run (36.4 min), preflight 1/0, no void marker, `restore: ok`. 763 = 762 + the one CR-01 test. The review's critical and warning findings are fixed; IN-03, IN-04 and IN-06 stay open as info. Status remains `human_needed`: PRIV-09 (operator checklist) and the Phase 197 close rule.
