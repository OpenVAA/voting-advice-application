# Phase 228: Analytics and Research Hooks — Privacy Review

**Phase:** 228-analytics-and-research-hooks (requirements ANLT-01, ANLT-02, ANLT-03)
**Date:** 2026-12-21
**Approver:** Kalle
**Method:** approved inline in the phase discussion (D-10). This file is the record of that approval; it needs no further sign-off.

The approval covers the event list (D-01..D-03), the two batch fields with `trackingId` on all events (D-07, D-08), the survey placeholders (D-09), the privacy notice lines (D-11) and the research follow-ups (D-12). The `anl-*` criteria of the openvaa-review analytics lens still apply in the quality pass; the section "Lens criteria" below says how each is met.

## Events

Common to every row:

- **Gating:** `maySendEvents` (`apps/frontend/src/lib/contexts/app/tracking/sendPolicy.ts`): a provider is active, Global Privacy Control is not sent, `analytics.trackEvents` is on, and the consent mode is `free` or the visitor granted consent.
- **Visit id** (`mayAttachVisitId`): visit-id mode `memory` attaches it, except that consent-free mode never attaches it to a sensitive event; visit-id mode `none` never attaches it.
- **Research fields:** both `testCondition` and `trackingId` are stamped by the relay onto every one of these events whenever the tab holds them (see "Batch fields").

| Event | Attributes | What it reveals | Sensitive | Visit id (memory / consent-free / none) | Research fields | Approval |
|-------|------------|-----------------|-----------|------------------------------------------|-----------------|----------|
| `answer_setWeight` (Phase 225, confirmed unchanged) | `{questionId, weight}` | how much a question matters to the voter | yes (already in `SENSITIVE_EVENTS`) | yes / no / no | `testCondition`, `trackingId` | D-01, D-10 |
| `answer_resetWeight` (Phase 225, confirmed unchanged) | `{questionId}` | that the voter removed a question's weight | yes (already in `SENSITIVE_EVENTS`) | yes / no / no | `testCondition`, `trackingId` | D-01, D-10 |
| `resultsPreview_open` | `{trigger: 'voter' \| 'auto'}` | that the live-results strip opened, by the voter's hand or by itself at the threshold | no | yes / yes / no | `testCondition`, `trackingId` | D-01, D-03 |
| `resultsPreview_close` | `{}` | that the voter collapsed the strip | no | yes / yes / no | `testCondition`, `trackingId` | D-01, D-03 |
| `resultsPreview_shown` | `{answerCount}` (a whole number) | that the strip first had results, and how many questions the voter had answered at that moment (a count, no answer) | no | yes / yes / no | `testCondition`, `trackingId` | D-01, D-03, D-12 |
| `resultsPreview_entity` | `{entityType, score}` | the type of an entity the voter opened from the strip and how well it matched them (whole-percentage match score) | yes (added to `SENSITIVE_EVENTS`) | yes / no / no | `testCondition`, `trackingId` | D-01, D-02, D-03 |

No event carries an entity name or id. `resultsPreview_entity` carries the whole-percentage match score exactly as `results_ranked_entity` does (`score: z.number().int().min(0).max(100)`), by Kalle's decision D-02. That decision changes ROADMAP criterion 1 and ANLT-01 at phase close, from "carry no entity names or scores" to "carry no entity names or ids; the entity-open event carries the match score, as `results_ranked_entity` does". No event is sent when the strip's top list changes after an answer.

### When `resultsPreview_shown` is sent

Decision D-12: `resultsPreview_shown` is sent once per page life (the visit, the same lifetime as the visit id), when the strip first has results: the minimum answers are reached and matches are shown, i.e. the strip is open (opened by the voter or by itself) and lists at least one match. Its `answerCount` is the voter's answer count at that moment. A closed strip sends nothing, and no matches are computed for the event. It is not sent when the strip first renders.

`resultsPreview_open {trigger: 'auto'}` is sent at most once per page life.

### Variant validation

Decision D-05: a test condition's variant may override any app setting. The stored settings layer with the variant merged in is validated with `StoredSettingsSchema`; if it fails, the condition is not applied and the base settings stand. A variant cannot name `testConditions` itself (the strict base schema has no such member). Per D-12 a variant reaches the page settings only; route loads that merge settings on their own (election selection, the nominations gate) keep the base settings.

## Batch fields

Both fields travel in the batch envelope beside `routeId` and `locale`, are re-checked by the relay, and are stamped by the relay onto every kept event except the pageview. They are never copied into an event's `attributes`.

| Field | What it reveals | Format | Stamping | Gating | Storage and lifetime | Approval |
|-------|-----------------|--------|----------|--------|----------------------|----------|
| `testCondition` | the research group (condition) the tab is in: a deployment-chosen label, not an opinion | one of the deployment's own condition names; a token of 1-64 characters of `[A-Za-z0-9_-]` | every kept event except the pageview, sensitive events included | sent only in a batch that carries a non-pageview event, under `maySendEvents` | sessionStorage key `appContext-testCondition`, until the tab closes; a later valid parameter replaces it; an unknown or empty name is ignored and a stored condition is kept (D-06, D-12) | D-04..D-07, D-10 |
| `trackingId` | a respondent pseudonym from the research link; links every event of the tab, sensitive ones included, across reloads in that tab | a token of 1-64 characters of `[A-Za-z0-9_-]`; anything else is ignored | every kept event except the pageview, sensitive events included | sent only in a batch that carries a non-pageview event, under `maySendEvents` | sessionStorage key `appContext-trackingId`, until the tab closes; a later valid parameter replaces it | D-08, D-10, D-12 |

### Approved exceptions (decisions)

- **trackingId also goes on sensitive events in consent-free mode (D-08, Kalle: panel research needs the whole picture per respondent).** Unlike the visit id, `mayAttachVisitId` does not apply to it.
- **trackingId is sent in visit-id mode `none` whenever events are sent (D-12); the deployer checklist says so.** The visit-id mode governs only the visit id.
- **`resultsPreview_entity` carries the match score (D-02)**, against the roadmap's original "no scores" wording.

The reasoning for the trackingId exceptions: it exists only on research deployments that hand it out; the value arrives in the visitor's own link; it is gated by the same send policy as every event; and it is disclosed on the privacy page while held. It is never used as the PostHog `distinct_id`, and no person profile is made (`$process_person_profile: false` stays).

## Survey placeholders

Decision D-09:

- `{sessionId}` is unchanged: the visit id, filled under today's `mayFillVisitId` rule (visit-id mode `memory` and `maySendEvents`), else empty.
- `{trackingId}` is new: filled with the held trackingId, or empty when none is held. It is filled whenever one is held, independently of the send policy, since it is the panel's own id going back to the panel.
- `{vaaSessionId}` is not added.

## Privacy notice

Decision D-11: the voters' privacy page (`apps/frontend/src/routes/(voters)/privacy/+page.svelte`) gains a line when a test condition is active and a line when a trackingId is held, following the existing conditional survey and visit-id notice, in all seven catalogues. The trackingId line states that it goes on events that reveal answers, which corrects the consent-free text's "no identifier shared with any other event" claim while one is held.

The contestants' privacy page (`apps/frontend/src/routes/contestant/privacy/+page.svelte`) shows a line of its own for each of the two, below the terms of use, in all seven catalogues (`contestantApp.privacy.testCondition` and `contestantApp.privacy.trackingId`), since the batch fields ride on the Contestant App's events as well. The texts say that the page-view count carries neither.

The consent texts follow `research.holdsTrackingId` too: while a trackingId is held, the consent prompt, its information dialog and the inline consent block show `dynamic.privacy.dataConsentIntro.popupTracked` and `common.privacy.dataCollection.contentTracked`, which say that the data carries the research identifier and make no claim of anonymity.

## Accepted residuals

- **Shape-only relay check.** The relay has no settings at hand (it reads no cookie and no project row), so it checks both fields by shape only (`[A-Za-z0-9_-]{1,64}`). A hostile client can send any token-shaped label, bounded like an id attribute: no spaces, no `@`, no free text. Analysts filter by the deployment's known condition names. A badly shaped field refuses the whole body (400), as a bad `routeId` does today.
- **Parameters stay in the address bar.** `testCondition` and `trackingId` are not removed from the URL, so a forwarded link carries the trackingId. The in-app share action shares the Home route without parameters. Researchers send each respondent a personal link and expect occasional forwarding.
- **A variant may override any page setting**, including `analytics.trackEvents` (silencing its own group's analytics, so no batch carries its condition) or `access.underMaintenance` (closing the app for one group). The docs warn about it.
- **No new device state without parameters.** The storage keys `appContext-testCondition` and `appContext-trackingId` are written only when a valid parameter arrives, so a visit without parameters stores nothing new and the E2E device-state allowlist is unchanged.
- **Survey fill.** The survey fills `{trackingId}` whenever one is held.
- **No person id.** trackingId is never used as the PostHog `distinct_id`, and no person profile is made.

## Lens criteria

How the openvaa-review analytics lens criteria are met:

- `anl-coverage`: the strip's three affordances (open/close, first results, entity open) each emit an event of the vocabulary through the tracking service; weights are already covered since Phase 225. The top-list change is deliberately not measured (deferred).
- `anl-schema`: each new event is a `z.strictObject` member of `EventSchema` in `apps/frontend/src/lib/analytics/events.schema.ts`, with fixtures in `events.fixtures.ts`; the envelope fields are members of the strict `BatchSchema` and the relay re-parses them with the shared `parseBatch`.
- `anl-sensitivity`: `resultsPreview_entity` (entity type and match score) is in `SENSITIVE_EVENTS`; `resultsPreview_open`, `_close` and `_shown` carry no answer, match or filter information and are not. No event carries free text, an entity name or id. The trackingId is a respondent pseudonym in the envelope, not an attribute: an approved exception (D-08), named in the lens's "Not a finding".
- `anl-gates`: every send goes through the tracking service and `maySendEvents`; the visit id still never goes on a sensitive event in consent-free mode. The trackingId on sensitive events in consent-free mode and in visit-id mode `none` is the approved exception (D-08, D-12).
- `anl-contestant-admin`: the events are voter-side; the batch fields ride on any app's events in a tab that holds them, under the same send policy, and the contestant opt-out still decides whether contestant events are sent at all. No admin event carries another user's data.

## Addendum 2026-12-22: the share event

**Approver:** Kalle, in the discussion of phase 229 (229-CONTEXT D-07). It replaces assumption A8 of phase 223, that no event is sent for a share. The section "Lens criteria" holds for it as well.

| Event | Attributes | What it reveals | Sensitive | Visit id (memory / consent-free / none) | Research fields | Approval |
|-------|------------|-----------------|-----------|------------------------------------------|-----------------|----------|
| `share` | `{method: 'sheet', outcome: 'completed' \| 'cancelled'}` or `{method: 'clipboard', outcome: 'completed'}` | that the voter pressed Share, whether through the browser's share sheet or by a copied link, and whether a share sheet was closed without sharing | no | yes / yes / no | `testCondition`, `trackingId` | 229 D-07 |

- It carries no address, page, app or recipient. The schema is strict and both attributes are closed sets, so an extra member such as `url` is refused by the browser's parse and by the relay's. The browser does not tell the page which app or recipient was chosen.
- The route id and locale of its batch say on which page the voter pressed Share, as they do for every event. The shared link itself is always the front page.
- It is not in `SENSITIVE_EVENTS`: it says nothing of an answer, a match or a filter. It follows the consent rules of every other event (`maySendEvents`).
- A failed copy sends nothing. `clipboard` with `cancelled` cannot occur, and the schema refuses it.
