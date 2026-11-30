---
phase: 211-privacy-compliance-consent-pageview-and-retention
reviewed: 2026-11-30T00:00:00Z
depth: deep
files_reviewed: 38
files_reviewed_list:
  - apps/frontend/src/hooks.server.ts
  - apps/frontend/src/lib/server/analytics/serverPageview.ts
  - apps/frontend/src/lib/server/analytics/pageviewWindow.ts
  - apps/frontend/src/lib/server/analytics/voterAppOpen.ts
  - apps/frontend/src/lib/server/analytics/runtime.ts
  - apps/frontend/src/lib/server/analytics/relay.ts
  - apps/frontend/src/lib/server/analytics/config.ts
  - apps/frontend/src/lib/server/analytics/env.ts
  - apps/frontend/src/lib/server/analytics/providers/posthog.ts
  - apps/frontend/src/lib/api/adapters/supabase/utils/voterAppOpenLookup.ts
  - apps/frontend/src/lib/api/dataProvider.ts
  - apps/frontend/src/lib/analytics/modes.ts
  - apps/frontend/src/lib/analytics/constants.ts
  - apps/frontend/src/lib/analytics/pageviewRoutes.ts
  - apps/frontend/src/lib/analytics/events.schema.ts
  - apps/frontend/src/lib/analytics/batch.schema.ts
  - apps/frontend/src/lib/analytics/notice/buildNotice.ts
  - apps/frontend/src/lib/analytics/notice/notice.type.ts
  - apps/frontend/src/lib/contexts/app/appContext.svelte.ts
  - apps/frontend/src/lib/contexts/app/appContext.type.ts
  - apps/frontend/src/lib/contexts/app/userPreferences.type.ts
  - apps/frontend/src/lib/contexts/app/tracking/sendPolicy.ts
  - apps/frontend/src/lib/contexts/app/tracking/trackingService.svelte.ts
  - apps/frontend/src/lib/contexts/app/tracking/batchBuilder.ts
  - apps/frontend/src/lib/contexts/app/tracking/viewTracker.ts
  - apps/frontend/src/lib/contestant/components/termsOfUse/UsageDataOptIn.svelte
  - apps/frontend/src/lib/contestant/components/termsOfUse/TermsOfUse.svelte
  - apps/frontend/src/lib/contestant/gates/TermsOfUseGate.svelte
  - apps/frontend/src/lib/dynamic-components/dataConsent/ConsentNotice.svelte
  - apps/frontend/src/lib/dynamic-components/dataConsent/DataConsent.svelte
  - apps/frontend/src/lib/dynamic-components/dataConsent/DataConsentInfoButton.svelte
  - apps/frontend/src/lib/dynamic-components/dataConsent/noticeConfig.ts
  - apps/frontend/src/lib/dynamic-components/dataConsent/popup/DataConsentPopup.svelte
  - apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte
  - apps/frontend/src/lib/i18n/overrides.ts
  - apps/frontend/src/routes/+layout.svelte
  - apps/frontend/src/routes/(voters)/+layout.svelte
  - apps/frontend/src/routes/(voters)/privacy/+page.svelte
  - apps/frontend/src/routes/admin/(protected)/+layout.svelte
  - apps/frontend/src/routes/admin/privacy/+page.svelte
  - apps/frontend/src/routes/contestant/privacy/+page.svelte
  - apps/supabase/supabase/migrations/00006_feedback_rate_limit_expiry.sql
  - apps/supabase/supabase/schema/107-feedback.sql
  - apps/supabase/supabase/tests/database/60-feedback-rate-limit-expiry.test.sql
  - infra/modules/frontend-service/task-environment.json
  - infra/envs/staging/aws/terraform.tfvars
  - apps/frontend/messages/*/privacy.json
findings:
  critical: 1
  warning: 4
  info: 6
  total: 11
status: issues_found
fix_report: 211-REVIEW-FIX.md
---

# Phase 211: Code Review Report

**Reviewed:** 2026-11-30
**Depth:** deep
**Files Reviewed:** 38 source files, plus the message catalogues of all seven locales (keys and placeholders only)
**Status:** issues_found

## Summary

The review covered the server pageview count (handle, hour window, voter-open lookup), the relay and config changes, the client send policy and tracking service, the per-app consent storage, the three consent UIs (voter popup, Contestant opt-in, Admin popup) and the three privacy pages, the notice builder and its message catalogues, and the feedback rate-limit retention migration.

These parts hold up under review:

- **Pageview filter.** `pageviewKeyOf` excludes data, sub- and remote requests, non-GET requests, non-200 or non-HTML responses, any `Sec-GPC`, non-navigate or non-document fetches and `Sec-Purpose`.
- **No address or user agent.** Nothing from the request beyond those four headers is read, and the PostHog mapping still sets `$geoip_disable` and `$process_person_profile: false`.
- **Fail-closed configuration.** A missing or invalid retention or controller variable resolves the provider to `none`. The projection then carries no `notice`, so no prompt is shown, no event is sent and the pageview handle passes requests through. Each problem is logged at boot.
- **Consent gating.** `maySendEvents` gates every browser send, including the duration-bearing `view` and the survey visit id.
- **Old contestant key.** The legacy `contestantDataConsent` key is deleted, never copied.
- **Notice rendering.** Notices are rendered as escaped text. `privacy.notice.*` overrides are refused.
- **Message catalogues.** All 51 `NOTICE_KEYS` exist in all seven locales. The `{name}`, `{contact}`, `{days}` and `{hours}` placeholders are present and match the parameters `buildNotice.ts` passes; `retention` and `pageview.counted` are plural-variant messages with the right selectors.
- **Feedback trigger.** The rate-limit trigger's `FOR UPDATE SKIP LOCKED` delete cannot deadlock and cannot delete a row a concurrent upsert holds.

The one blocking defect is in the consent UI. The consent popup lives in the root layout and survives client navigation, but it records the choice under the app of the *current route*, not the app whose prompt it shows. A choice made on one app's prompt can therefore be stored as another app's consent, including the voter app's explicit Article 9 consent. The warnings concern:

- notice accuracy for the Contestant and Admin apps (their events are linked by visit id, which the notice does not say);
- the relay not enforcing the closed-voter-app rule on the server;
- the feedback rate limiter's address rows having no upper bound on retention;
- prefetch detection relying on a single header.

## Critical Issues

### CR-01: The consent popup records the choice for the app of the current route, not for the app whose prompt it shows

**File:** `apps/frontend/src/lib/dynamic-components/dataConsent/popup/DataConsentPopup.svelte:37-60,71`, `apps/frontend/src/lib/dynamic-components/dataConsent/DataConsent.svelte:44-57`, `apps/frontend/src/lib/contexts/app/appContext.svelte.ts:366-374`, `apps/frontend/src/routes/+layout.svelte:267-276`

**Issue:** The popup's `app` prop picks the prompt text: `buildConsentPrompt(noticeConfigFor(app, …))`. The choice it records does not follow that prop:

- The buttons are `DataConsent`, which derives its key from `consentPreferenceKey(page.route.id)`.
- A dismissal goes through `setDataConsent('denied')`, which also keys on `page.route.id`.

The popup is rendered by the root layout from `popupQueue`, and the root layout is never unmounted. So a queued or open popup survives a client-side navigation into another app. The browser Back button and Alt+Left work while a modal `<dialog>` is open. A popup can also wait in the queue behind a `Notification` popup whose content links elsewhere.

Concrete scenarios:

1. An administrator opens the voter front page, then goes to `/admin/login` and signs in. The Admin prompt opens on the protected page ("Usage data of the admin app … to improve the application", basis Art. 6(1)(a)). They press Back twice and reach a voter route; the dialog is still open. They click "I agree". `setDataConsent('granted')` writes `dataCollection: granted`. From then on the browser sends voter answers, which are political opinions, linked by visit id, under a "research" consent the person never saw. That defeats the explicit-consent requirement for Q7 and the "an app never reads/answers another app's choice" rule for Q5.
2. A voter prompt waits in the queue behind a notification. The visitor follows a link in the notification to `/contestant/...`. The voter prompt then shows over the Contestant App, and "I agree" writes `contestantConsent: granted`.
3. Dismissing either popup after such a navigation writes `denied` into the wrong app's member. The intended app's member stays undecided, and the wrong app is silently answered.

**Fix:** Make the popup's choice follow its `app` prop, and drop the popup when the route leaves that app.

```ts
// appContext: take the app explicitly instead of reading page.route.id
setDataConsent = (consent: UserDataCollectionConsent, app?: AnalyticsApp): void => {
  const key = app ? CONSENT_KEY_OF_APP[app] : consentPreferenceKey(page.route.id);
  …
};
```

```svelte
<!-- DataConsent: accept an `app` prop and pass it on -->
const key = $derived(app ? CONSENT_KEY_OF_APP[app] : consentPreferenceKey(page.route.id));
… setDataConsent(choice, app)

<!-- DataConsentPopup -->
<DataConsent {app} … />
function handleClose() { if (!chosen && appOfRoute(page.route.id ?? '') === app) setDataConsent('denied', app); … }
// and close without recording when the route leaves `app`:
$effect(() => { if (appOfRoute(page.route.id ?? '') !== app) { chosen = true; modalRef?.closeModal(); } });
```

Add a component test: navigate from an admin route to a voter route with the Admin popup open, click agree, and assert that `dataCollection` is unchanged.

**Outcome:** fixed in `6863584f4`. `setDataConsent(consent, app?)` and `DataConsent`'s new `app` prop take the app explicitly; `DataConsentPopup` passes its own `app`, and a route effect closes it without recording when the route is not in `app` (also when it mounts outside it). Unit cases in the popup, `DataConsent` and `appContext` tests, and the E2E case `a client navigation to the voter app while the prompt is open closes it and records no choice` in `analytics-privacy.spec.ts`, red before the fix (`tests/e2e-runs/211-fix-red-cr01-analytics-default-standalone`).

## Warnings

### WR-01: The Contestant and Admin notices hide that their events are linked by the visit id

**File:** `apps/frontend/src/lib/analytics/notice/buildNotice.ts:139-145, 151-170`

**Issue:** `voterLinkingParts` is added only for `app === 'voter'`. In the prompt (lines 139-145) and the privacy page's events section (line 153, `linking = voter ? … : []`), the Contestant and Admin texts never state the visit-id mode. Meanwhile `mayAttachVisitId` / `keptVisitId` attach the in-memory visit id to every Contestant and Admin event in `visitIdMode: 'memory'` (the default), and PostHog receives it as `distinct_id` and `$session_id`. The operator's locked instruction is that the texts match the live configuration, including `visitIdMode`. Here, a contestant consents to "which pages you open, how long you stay on them and which functions you use" without being told that these are joined into one per-visit trail. In `free` mode the same events are linked without any consent at all.

**Fix:** Add `privacy.notice.linking.withinVisit` or `privacy.notice.linking.none` (by `visitIdMode`) to the non-voter prompt and to `eventParts` for every app. Extend `notice.test.ts` so the Contestant and Admin combinations assert the linking sentence.

**Outcome:** fixed in `deb64e080`. Every app's prompt and events section now carries `privacy.notice.linking.withinVisit` (`memory`) or `privacy.notice.linking.none` (`none`). Both sentences were already app-neutral and present in all seven locales, so no key was added; `notice.test.ts` asserts the linking sentence for every app and configuration.

### WR-02: The relay does not enforce "a closed voter app sends no events", although the server pageview does

**File:** `apps/frontend/src/lib/server/analytics/relay.ts:95-104`, `apps/frontend/src/lib/contexts/app/tracking/trackingService.svelte.ts:110-118`

**Issue:** The voter-app closure (Q6) is enforced server-side only for the pageview (`createVoterAppOpen` in `runtime.ts`). For events it rests entirely on the client's `appOpen`. That value is computed from `appSettings.access`, and `appSettings` comes from the root layout's server data, which loads once per document. Failure scenario:

1. A voter loads the app while it is open and grants consent.
2. The operator closes the voter app (`access.voterApp = false`), or closes the project, e.g. after election day.
3. The open tab keeps a stale `appOpen: true` and keeps sending answers, results and view events to the relay.
4. The relay queues them, because it checks only the provider, GPC, origin and the batch.

The same holds for any client running an old bundle. The phase's own rule ("while the voter app is not accessible … sends no events") is then not true of the system, only of a freshly loaded page.

**Fix:** In `handleUsageRequest`, drop batches whose `appOfRoute(batch.routeId) === 'voter'` while the cached `voterAppOpen()` answers `false`. Reuse the same `createVoterAppOpen` instance the pageview handle uses, so the lookup stays at one per minute. Answer 204 as for GPC.

**Outcome:** fixed in `e5ca1e4cb`. `RelayDeps.voterAppOpen` is required; the runtime builds one `createVoterAppOpen` instance and hands it to both the pageview handle and the relay. A voter batch is dropped with 204 while it answers closed; Contestant and Admin batches never ask. Unit cases in `relay.test.ts`.

### WR-03: A feedback rate-limit address is kept without bound when no later feedback arrives

**File:** `apps/supabase/supabase/migrations/00006_feedback_rate_limit_expiry.sql:41-49,64-66`, `apps/supabase/supabase/schema/107-feedback.sql:133-141`

**Issue:** Expired rows are deleted only inside the trigger, that is, only when someone else inserts feedback. The migration header admits this: "a row whose window passes stays until the next feedback insert". After the feedback traffic stops (the voter app closes after the election, or a project is low-traffic), the last submitters' IP addresses stay in `private.feedback_rate_limits` indefinitely, for months. That is the exact retention defect the phase set out to remove: "keeps `ip_address` with no expiry". The pgTAP test only proves deletion when a second insert happens, so the gap is untested.

**Fix:** Bound the lifetime independently of traffic. Options:

- A `pg_cron` job, e.g. `DELETE … WHERE window_start + interval '5 minutes' <= now()` every few minutes. `pg_cron` is available on hosted Supabase and in the local CLI image once the extension is enabled.
- If cron is ruled out, run the same delete from an existing periodic path, for example a scheduled Edge Function.

Whichever path is chosen, state the worst-case lifetime in the privacy text or the operator checklist, and add a test of the bound.

**Outcome:** fixed in `603a229da` (`[db]`). `pg_cron` is preloaded and available in the local CLI image (checked: `shared_preload_libraries` and `pg_available_extensions`; `CREATE EXTENSION` and `cron.schedule` work as the non-superuser `postgres`) and is offered on hosted Supabase. Migration `00007_feedback_rate_limit_purge_job.sql` enables it, adds `private.purge_expired_feedback_rate_limits()` (owner-only EXECUTE) and schedules `purge-expired-feedback-rate-limits` every five minutes; `schema/107-feedback.sql` and `schema/301-auth-functions.sql` carry the same. Worst case: about ten minutes after the start of the last window, stated in the analytics and deployment docs and in the operator checklist (with the hosted check). pgTAP 60 asserts the job, the purge and the anon refusal (red without the job). `yarn check:schema-equivalence` EQUAL, `yarn db:lint:sql` clean, `yarn db:types` after a fresh reset produced no change (the function is in `private`).

### WR-04: Prefetch exclusion relies on `Sec-Purpose` alone

**File:** `apps/frontend/src/lib/server/analytics/serverPageview.ts:58-61,86-91`

**Issue:** Only `Sec-Purpose` is treated as a speculative-load marker. Some speculative document loads, such as Chrome's NoStatePrefetch / omnibox prerender paths and older Firefox prefetch, have been sent with the legacy `Purpose: prefetch` (or `X-Purpose: preview`, `X-moz: prefetch`) while still carrying `Sec-Fetch-Mode: navigate` / `Sec-Fetch-Dest: document`. Such a load would be counted as a pageview the visitor never saw. That breaks the module's "a prefetch or a prerender is not counted" claim, and the privacy text's description of what a count is. This could not be verified against every current browser build, so treat it as a robustness gap rather than a confirmed miscount.

**Fix:** Also read `purpose`, `x-purpose` and `x-moz`, and refuse when any of them is present. Add them to `PageviewFacts.headers` and `pageviewKeyOf`, with unit cases.

**Outcome:** fixed in `c228540d5`. `factsOf` reads the three headers and `pageviewKeyOf` counts no request carrying any of the four speculative-load headers. Unit cases per header.

## Info

### IN-01: The privacy text says "every page load is counted", but only document loads from browsers that send `Sec-Fetch-*` are counted

**File:** `apps/frontend/messages/*/privacy.json` (`privacy.notice.pageview.counted`)

**Issue:** By design, client-side navigations are not counted, and neither are requests without `Sec-Fetch-Mode/Dest` (`serverPageview.ts:6`). The text overstates the count. This is harmless to the visitor but inaccurate, and operators reading dashboards may misread "pageview" as "every view".

**Fix:** Say "each time a page of this site is loaded into your browser". Document the entry-only semantics for operators.

**Outcome:** fixed in `fa4460521`. `privacy.notice.pageview.counted` now opens with "Each time a page of this site is loaded into your browser…" and adds that a move within the site without a new page load is not counted, in all seven locales. The operator documentation (`developers-guide/configuration/analytics`) already stated the entry-only semantics.

### IN-02: In `free` mode the `view` event now carries the visit id

**File:** `apps/frontend/src/lib/contexts/app/tracking/batchBuilder.ts:48-58`, `apps/frontend/src/lib/server/analytics/relay.ts:161-169`

**Issue:** The old client `pageview` was never linked to the visit. Its replacement `view` is non-sensitive, so in `free` mode, with no consent, it keeps the visit id. A visit's per-question dwell times (`questionId` param plus duration) are then joined into one trail. This is disclosed by `linking.withinVisit`, but it is a behaviour change worth flagging to the legal reviewer alongside the existing "`free` mode under Art. 5(3)" question.

**Fix:** Add it to `211-OPERATOR-CHECKLIST.md`'s free-mode question. Alternatively, treat `view` as sensitive in `free` mode.

**Outcome:** fixed in `f61ddb515`. The `view` follows the sensitive events' rule: `isUnlinkedInFreeMode` (sensitive events and `view`) decides the visit id in the batch builder and again in the relay, so in `free` mode no `view` carries it. `SENSITIVE_EVENTS` keeps its meaning. The privacy page states it with the new `privacy.notice.linking.freeViewsUnlinked` (seven locales, `NOTICE_KEYS`). The free-mode E2E spec was rewritten accordingly, red before (`tests/e2e-runs/211-fix-red-in02-analytics-consent-free`).

### IN-03: Policy changes other than a consent change do not start a view

**File:** `apps/frontend/src/lib/contexts/app/tracking/trackingService.svelte.ts:141-154`, `apps/frontend/src/lib/contexts/app/appContext.svelte.ts:376-377`

**Issue:** `refreshView` is called only from `setDataConsent`. Suppose a settings re-merge turns `trackEvents` on, or the voter app opens, after `afterNavigate`'s `startView`. No view is timed until the next navigation, and the root layout's lifecycle listeners attach with no view. This is not a leak, because flushes recheck `maySendEvents`, but the first view is silently lost.

**Fix:** Call `refreshView()` from an effect keyed on `maySendEvents(policy)` in the root layout, which already derives `eventsAllowed`.

**Outcome:** not fixed (left open by instruction).

### IN-04: Pageview counts can land in the wrong hour or be lost at shutdown

**File:** `apps/frontend/src/lib/server/analytics/serverPageview.ts:119-126`, `apps/frontend/src/lib/server/analytics/runtime.ts:52-54`

**Issue:** For voter routes, `add` runs after an awaited `voterAppOpen()`, so a request served at 10:59:59 can be stamped 11:00. A request finishing after the shutdown `release()` opens a new window whose `unref`'d timer never fires, so that count is lost. Both are minor accuracy issues.

**Fix:** Capture `now()` before the await and pass it to `add`. Ignore `add` after release.

**Outcome:** not fixed (left open by instruction).

### IN-05: `DataConsentInfoButton` is now unreachable

**File:** `apps/frontend/src/lib/dynamic-components/dataConsent/DataConsent.svelte:82-84`, `DataConsentInfoButton.svelte`

**Issue:** Every remaining `DataConsent` caller passes `description="none"` or `"inline"`, so the default `'modal'` branch and the info button (with its key `privacy.dataConsentInfoButton`) are dead code that still has to be kept accurate.

**Fix:** Remove the `'modal'` option and the component, or use it somewhere deliberately.

**Outcome:** fixed in `6bfc7244c`. Nothing referenced either: the component, its type and export, the `'modal'` option and `privacy.dataConsentInfoButton` (seven locales) are removed and the component docs regenerated.

### IN-06: `refusal` text reads oddly under the Contestant opt-in checkbox

**File:** `apps/frontend/src/lib/analytics/notice/buildNotice.ts:122-129`, `UsageDataOptIn.svelte:45-58`

**Issue:** The shared closing parts include `privacy.notice.refusal` ("If you decline, or close this question without choosing…"). In the Contestant gate there is no question to close, only an unticked box.

**Fix:** Use an opt-in-specific refusal sentence for the checkbox UI.

**Outcome:** not fixed (left open by instruction).

---

_Reviewed: 2026-11-30_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: deep_
