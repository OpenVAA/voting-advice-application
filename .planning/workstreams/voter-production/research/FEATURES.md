# Feature Research

**Domain:** Voting Advice Application (VAA) framework, the Voter App for production release (milestone v2.20, workstream `voter-production`)
**Researched:** 2026-12-12
**Confidence:** HIGH for the fork inventory, which was read from the git diffs and checked against the tree at `d2ae16e65`. MEDIUM for the domain conventions, which come from the bpb (Wahl-O-Mat) and smartvote method pages plus domain knowledge.

This file has two parts. Part A covers how the v2.20 features behave in VAAs and in production web apps. Part B inventories the four deployment branches. The inventory table in Part B is built for scoping one row at a time.

---

## Part A: Feature Landscape

### Table Stakes (users and publishers expect these)

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Per-project brand colours with readable contrast | Every deployment so far has rebranded: DUF set `primary #D23223` and `accent #377d8e` and changed `base-200`/`base-300` in light and dark mode. Today this means editing `staticSettings.ts` and rebuilding (`d271f7d58`). | MEDIUM | Colours are written into the DaisyUI themes at build time (`staticSettings.type.ts:36`). Moving them to the database needs runtime CSS variables. Shades should be derived, not hand-picked (todo `2026-08-09-derive-base-shades...`). The app must check WCAG AA contrast, or derive a safe content colour, before applying a publisher's colour. |
| Per-project font | DUF switched to Montserrat by URL. | LOW–MEDIUM | `staticSettings.font {name,url,style}` already exists. Making it per-project means adding a runtime `<link>`. The URL allowlist and CSP need care: a font from a third-party domain is a privacy and GDPR issue in the EU, so self-hosting in Storage should be the default. |
| Logo and images per project | `publisherLogo`, `poster` and `contestantPoster` are already in `app_settings.customization` (`storedCustomization.schema.ts`). The forks also hard-coded partner logos (F9) and page hero images (D9). | MEDIUM | Extend the stored customization rather than adding a parallel store. Every image needs localized alt text. |
| Editable front page and content pages (about, info, privacy) | Each fork edited these pages in code: L10, L11, F8, D8. Publishers expect to edit text without a deploy. | MEDIUM–HIGH | Today these pages are hard-coded `.svelte` files with `dynamic.*` translation keys. `translationOverrides` already lets publishers override strings. The next step is structured blocks (heading, rich text, image, video, logo strip, steps list), not arbitrary HTML. Sanitize anything rendered as HTML (DUF used `{@html sanitizeHtml(...)}`). |
| Accessible video: captions, transcript, sizing to the video | WCAG 2.1 AA 1.2.2 requires captions. Both DUF intro videos have transcripts and captions. | MEDIUM | The current `Video.svelte` takes VTT captions, a transcript, a poster and a *declared* `aspectRatio` (default 1). DUF supplied **`.srt`** captions, which a native `<track>` does not accept. App-rendered captions should therefore parse both WebVTT and SRT. |
| Weights the voter can set, if the publisher offers them | The publisher docs already describe this feature (todo `2026-10-02`). smartvote offers 0.5× / 1× / 2× (ACT 2020 method). Wahl-O-Mat lets voters mark theses that then count double. | MEDIUM | `@openvaa/matching` already accepts `questionWeights`, but it ignores them in category submatches (GitHub #827). |
| A top bar with a stable layout and settings for each app | Header and banner follow-ups are folded into this milestone. Every fork hid nav items in code (L8). | MEDIUM | This is a settings-driven list of nav items, actions and logos. See F-share in the appendix (a share action on `deploy-kisam-vaa-2026`). |

### Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Live top results while answering (`ResultsPreview`) | Gives immediate feedback and keeps voters engaged. Luxembourg ran it as an A/B experiment with a `control` condition that turned it off, so it is a research instrument as well as a feature. | MEDIUM | Detailed in Part B (§ L2). Rare among VAAs: we found no documented mainstream VAA that does this (LOW confidence on that negative). |
| A/B test conditions (`testConditions` plus a `?testCondition=` parameter) | Lets researchers using OpenVAA compare UI variants. Election-research partners (Luxembourg/ANU) asked for it. | MEDIUM | Interacts with the strict analytics event schema and its privacy review. |
| Looping "waiting" video before play | Draws attention without autoplaying sound and replaces a static poster. | MEDIUM | It must be muted, have no audio track, honour `prefers-reduced-motion` (fall back to the poster) and stop on pause (WCAG 2.2.2: motion over 5 s needs a pause control). |
| Aspect ratio from the video's metadata | Publishers no longer have to enter `aspectRatio` by hand, which DUF did (`0.8`). | LOW–MEDIUM | Read `videoWidth/videoHeight` on `loadedmetadata`. Keep the declared ratio, or the poster's natural size, so layout does not shift before the metadata arrives. |
| Share button and Open Graph metadata | Brings in voters through social sharing. | LOW–MEDIUM | Built on `deploy-kisam-vaa-2026` (`94f52af5b`, `5223cbc8b`). Not in this milestone's four branches; see the appendix. |
| Warning when few candidates are nominated | Keeps voters from reading "top 5" as meaningful when only 3 candidates stand. | LOW | DUF D10. |

### Anti-Features

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Forcing the feedback modal to be submitted (L7, `825c417b0`: `closeOnBackdropClick={false}` and no dismissal) | The researchers wanted more responses. | A dialog the user cannot dismiss fails WCAG 2.1.2 and frustrates voters. | Keep feedback dismissible. Use the `survey` settings and the popup delay. |
| Arbitrary HTML or JS per page in the branding store | It is the quickest way to reproduce every fork's custom page. | It opens XSS and CSP holes, and pages break on upgrade. | Structured blocks with sanitized rich text. |
| Live results shown from the first answer | Instant gratification. | With 1–2 answers the ranking is noise and can anchor later answers. | Gate the preview on `resultsAvailable` (`matching.minimumAnswers`) as Luxembourg did, and leave it off by default. |
| A weight-free "skip question" that is also weight 0 | It looks tidy. | It conflates "no opinion" with "don't care", and the skipped-versus-weighted analytics become ambiguous. | Keep weights at 0.5 / 1 / 2 and keep skipping as a separate action. |
| Hard-coding the deployment's research questionnaire into the results page (L6) | It was the fastest way to run the Luxembourg study. | It is specific to one deployment and carries lottery and prize text. | The existing `survey` settings (`linkTemplate`, `showIn`, `results.showSurveyPopup`). |
| Brand colours applied without a contrast check | Publishers pick brand hex values. | Brand reds and light accents often fail 4.5:1 on white or `base-100`. | Validate on save, and derive the content colour automatically. |

## Feature Dependencies

```
Branding store (DB: colours, fonts, logos, images, page blocks)
    ├──required by──> Front-page refactor (Voter/Contestant/Admin) and top bar logos
    ├──required by──> Content pages (about/info/privacy) as blocks
    └──required by──> Per-page video (DUF intro video, D8) ──requires──> Video player work

Video audit ──precedes──> aspect-from-metadata, waiting loop, app-rendered captions (+SRT)

Voter answer-state shape change ({value, weight})
    ├──required by──> Question weights (UI + matching)
    │                   └──should include──> #827 weights in category submatches
    └──enhances──> Live results (preview re-ranks when weights change)

Live results ──requires──> voterContext matches + resultsAvailable (exists)
             ──requires──> EntityChip (new) + MatchScore size 'sm'
A/B testConditions ──enhances──> Live results (Luxembourg control group)
Analytics events (weights, preview, question_show) ──require──> events.schema.ts + relay allowlist changes
```

### Dependency Notes

- **Weights require an answer-state migration.** `answerState.svelte.ts` stores `Answers` (`{[id]: {value}}`) in browser storage. Luxembourg changed this to `VoterAnswers` (`{value?, weight?}`). Old stored answers still parse because `weight` is optional, but every reader of `answers[id]` (`countAnswers`, the entity-details opinions view, the results filters) must treat `value` as possibly absent, since a weight can be set before the answer.
- **The front page depends on branding.** If the front page is refactored before the branding store exists, it will be rewritten twice.
- **The video features depend on the audit**, by the milestone's own ordering.

## MVP Definition (for this milestone)

### Launch With

- [ ] A branding store with colours (derived shades, contrast check), font, logos and images
- [ ] Front pages and top bar driven by settings and branding (this absorbs L8, L10, F9)
- [ ] Content pages (about, info, privacy) editable per project (absorbs L11, F8, D9)
- [ ] Video: audit, aspect ratio from metadata, waiting loop, app-rendered captions with SRT support
- [ ] Question weights (L1) including #827
- [ ] Live top results (L2), off by default

### Add After Validation

- [ ] `testConditions` A/B (L3) and `trackingId` (L4): only once the analytics privacy review clears them
- [ ] Share button and Open Graph metadata (kisam): the top-bar refactor makes this cheap afterwards

### Future Consideration

- [ ] RTL and Arabic/Somali locales (kisam)
- [ ] The Strapi admin tools' equivalents in the Admin App (F7): candidate statistics, add candidate, password and registration manager

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Branding store + front pages | HIGH | HIGH | P1 |
| Content pages from DB | HIGH | MEDIUM | P1 |
| Video audit + captions/aspect/loop | HIGH (a11y) | MEDIUM | P1 |
| Question weights | HIGH | MEDIUM | P1 |
| Live top results | MEDIUM | MEDIUM | P1 (milestone target) |
| Few-candidates warning, single-election auto-select, keyboard radiogroup fix | MEDIUM | LOW | P2 |
| Distance-metric setting | LOW–MEDIUM | LOW | P2 |
| testConditions / trackingId | MEDIUM (research) | MEDIUM | P3 |

## Competitor Feature Analysis

| Feature | Wahl-O-Mat (bpb) | smartvote | Our Approach |
|---------|------------------|-----------|--------------|
| Weights | After answering every thesis, the voter marks the ones that matter most, and each marked thesis counts double. Skipped theses are excluded. | The voter marks each question −, = or +, mapped to ×0.5, ×1 or ×2, and matching uses a weighted Euclidean distance. | Luxembourg's design matches smartvote: a 0.5× / 1× / 2× toggle on each question page. Keep it, and consider a Wahl-O-Mat-style review step later. |
| Results during answering | None: results come at the end. | None documented. | A preview row that is off by default and appears only after `minimumAnswers`. |

## Sources

- bpb, Wahl-O-Mat FAQ and method: https://www.bpb.de/themen/wahl-o-mat/294576/wie-funktioniert-der-wahl-o-mat/ , https://bpb.de/187657 (MEDIUM)
- smartvote ACT 2020 positional matching method (weights 2 / 1 / 0.5, weighted Euclidean distance): https://act.smartvote.org/assets/pdf/Positional_matching_methodology_ACT.pdf ; https://smartvote.ch/en/voting-advice (MEDIUM)
- Deployment branches read with `git log` and `git show` (HIGH). The current tree at `d2ae16e65` was checked with grep (HIGH).

---

## Part B: Inventory of Deployment Branches

### Branch facts

| Branch | Merge-base with `origin/main` | Non-merge commits | Diff | Note |
|--------|-----------------------------|-------------------|------|------|
| `origin/deploy-luxemburg-vaa-2025` | `586021e5c` | 60 | 224 files, +5263/−1867 | The weights and preview features; Strapi backend, Svelte 4 stores |
| `origin/deploy-duf-vaa-2025` | `faf46701d` | 34 | 209 files, +3214/−615 | Many `fixup!` custom commits |
| `origin/deploy-duf-vaa-2026` | `9e0399286` | 20 | 80 files, +2445/−171 | Generic commits duplicated on the next branch |
| `origin/feat-improvements-from-duf-vaa-2026` | `9e0399286` | 8 | 40 files, +1701/−44 | Cherry-picks of DUF 2026's generic commits. `git patch-id` is identical for 6 of the 8; `25e7cd96a` and `3773506a4` differ slightly from `f3dbc7653` and `fd1a50c06` |

Category key: **PORT**: generally useful code to reimplement. **CONFIG**: should become a setting or per-project customization. **SKIP**: deployment-specific, or obsolete Strapi/v0.1 plumbing. **ALREADY-UPSTREAM**: the current tree has it (the evidence column cites the file).

### Inventory table

Complexity is for reimplementation on the current tree: S is under 1 plan, M is 1–2 plans, L is 3 or more plans.

| ID | Feature | Branch : commits | What the user sees | Category | Cx | Upstream evidence / dependencies |
|----|---------|------------------|--------------------|----------|----|----------------------------------|
| **L1** | **Question weights set by the voter** | luxemburg: `ddea94aa3` (setting), `0f44741a7` (Toggle `onChange`), `c03ac5320` (answer store + matching), `0024d3716` (`QuestionWeightInput`, question page, EntityOpinions), `8c1039ab5` (intro step), `bf11ea0ba` (comments) | An "Importance" toggle (0.5× / 1× / 2×) on every question page. The question flow no longer auto-advances. The voter's chosen importance appears on an entity's opinions tab. See § L1 below. | **PORT** + setting (CONFIG) | M–L | Not upstream: `grep questionWeights apps/frontend/src` is empty, and `voterContext.svelte.ts:76` builds `MatchingAlgorithm` without weights. Depends on `answerState.svelte.ts`, `countAnswers.ts`, `matchState.svelte.ts`, `Toggle`, `EntityOpinions`, `events.schema.ts`, and GitHub #827 (`matchingAlgorithm.ts:82` `createSubspace` without weights). |
| **L2** | **Live top results while answering (`ResultsPreview`)** | luxemburg: `402b149a8` (setting), `fe896a6f7` (`ResultsPreview`, `EntityChip`, MatchScore `size`), `6d943ca6b` (question route), `8c8dba9b6` (`resultsPreview_updated` event; moved outside `{#key}`) | A row of the top N avatars with party tag and score above the question, which re-ranks with animation as the voter answers. See § L2 below. | **PORT** | M | Not upstream: `resultsPreview` and `EntityChip` are absent. Depends on `voterCtx.matches`, `resultsAvailable`, `Avatar`, `EntityTag`, `MatchScore`, and the questions `+layout.svelte` (where the hero now lives). Must respect the View Transition invariants (CLAUDE.md). |
| L3 | A/B `testConditions`: deep-partial setting overrides chosen by a `?testCondition=` URL parameter, stored in session storage and attached to every event | luxemburg: `0fa6b49df`, `472be6eff`, `bb6694917` (`control` condition), `382139932` (deep merge) | Nothing visible. Researchers get variant groups (Luxembourg's `control` turned the preview off). | PORT (optional) | M | The deep-merge half is **ALREADY-UPSTREAM** (`lib/utils/settings.ts:5`: `mergeSettings` at every depth). `testCondition` and `DeepPartial` are absent. Needs an analytics schema review (`events.schema.ts` is a strict zod union). |
| L4 | `trackingId` URL parameter recorded (`trackingId_set`), and survey `linkTemplate` gains `{trackingId}` and `{vaaSessionId}` placeholders | luxemburg: `2e40e70f7`, `472be6eff` (`survey.ts`) | Nothing visible. Lets a panel survey link back to the VAA session. | CONFIG / PORT | S–M | Not upstream. The survey template accepts only `{sessionId}` (`survey.svelte.test.ts`, `dynamicSettings.type.ts:15`). Privacy: it is a cross-system identifier. |
| L5 | Extra analytics events: `question_show`, `answer.hadPreviousAnswer`, `answer.weight`, `answer_setWeight`/`answer_resetWeight`, `results_showEntity` (drawer), `results_matchingResults`, `results_hideEntity`, `resultsPreview_updated` | luxemburg: `2c66d2946`, `a41eb8c20`, `c03ac5320`, `9b5b8ff95`, `86da32bdc`, `44429ba71`, `8c8dba9b6` | Nothing visible. | PORT selectively | S each | None is in `lib/analytics/events.schema.ts`. `results_matchingResults` sends the full ranked list on every change, which is a payload and privacy concern; prefer the top N only. |
| L6 | Post-results research questionnaire ("Thank you… lottery of 100 euros", a 1–5 usefulness scale, tracked as `results_finished_answer`, shown by `startFinishedCountdown`) | luxemburg: `ea53ed094`, `6851dad10`, `5f56237ee`, `86da32bdc` | An inline questionnaire at the top of the results page. | SKIP | – | Deployment-specific. The generic need is served by the `survey` settings. |
| L7a | Feedback opens as a modal instead of a popup | luxemburg: `cd6cfd770` | A centred modal. | CONFIG | S | Upstream still queues `FeedbackPopup` (`appContext.svelte.ts:6`). |
| L7b | Feedback cannot be dismissed (`closeOnBackdropClick={false}`) | luxemburg: `825c417b0` | The voter is forced to submit. | SKIP (anti-feature) | – | WCAG 2.1.2 |
| L8 | Hide nav items and front-page links (Questions, Info, Results, Privacy) | luxemburg: `c0ff0bb0e`, `ea53ed094`, `bc0070de0` | A shorter menu and front page. | CONFIG | S–M | `VoterNav.svelte` items are hard-coded (lines 50–86). Fold into the front-page and top-bar refactor. |
| L9 | Hide text search on results (`searchProperty=""`) | luxemburg: `a08b6b8b4` | No search box above the results list. | CONFIG | S | `EntityListControls` has `searchProperty` (default `'name'`). No setting exists in `dynamicSettings.type.ts`. |
| L10 | Front page lists the steps (elections, constituencies, opinions, weights, results), and Start goes straight to Questions, skipping `/intro` | luxemburg: `ea53ed094` | One fewer page before the questions. | CONFIG | M | Upstream Start goes to `Intro` (`(voters)/+page.svelte:45`). There is no setting to skip the intro. Part of the front-page refactor. |
| L11 | About page trimmed (hero, organization-matching section and source link hidden) | luxemburg: `ea53ed094` | A simpler about page. | CONFIG | S | Solved by content pages from the DB. |
| L12 | Distance metric is Euclidean, not Manhattan | luxemburg: `62a65913c` | Different match percentages. | CONFIG (`matching.distanceMetric` setting) | S | Upstream hard-codes `DISTANCE_METRIC.Manhattan` (`voterContext.svelte.ts:77`). smartvote uses weighted Euclidean. |
| L12b | Euclidean kernel changed from `absoluteKernel` to signed `differenceKernel`, plus test edits | luxemburg: `bf11ea0ba` | Nothing. | SKIP | – | Upstream `metric.ts:132` still uses `absoluteKernel`. The change has no numeric effect because the difference is squared. |
| L13 | Luxembourgish and French locales | luxemburg: `311c52412`, `cfb232f36`, `b73fe7ddd` | – | ALREADY-UPSTREAM | – | `apps/frontend/messages/{fr,lb}` exist |
| L14 | `Image` component (format and dark variants), `hero` custom data and `Hero` component, hero in the candidate app | luxemburg: `03a44ce49`, `5b0407d30`, `2e372434c` (also duf-2025 `74e607b30`, `3b1da6947`, `50ac0bd20`) | Question and category hero images. | ALREADY-UPSTREAM | – | `lib/components/image`, `lib/components/hero`. Hero in voter `questions/+layout.svelte:228`, the category page, and the contestant question page (`hideHero` setting). |
| L15 | Alliances shown in the frontend | luxemburg: `62d244baf`, `e49710d1f` | – | ALREADY-UPSTREAM | – | `AllianceNomination` in `@openvaa/data`. Alliance card shipped in v2.8. |
| L16 | Duplicate question index removed when category tags are on | luxemburg: `01d22ebc2` (duf `df4bd40d6`) | – | ALREADY-UPSTREAM | – | `QuestionHeading.svelte:84–90` puts the index only in the CategoryTag suffix |
| L17 | Category tags wrap in flex when there are more than 6 | luxemburg: `f67f68b13` (duf `a62bceeb0`) | – | ALREADY-UPSTREAM | – | `questions/+page.svelte:146` |
| L18 | Candidate app filters questions by entity type | luxemburg: `3414e5c38` (duf `ce5deb91a`) | – | ALREADY-UPSTREAM | – | The contestant context filters by `entityType` (`contestantContext.svelte.test.ts:20–27`). MEDIUM confidence: confirmed from the tests, not from a full read. |
| L19 | Login prompt on the registration page | luxemburg: `83ca9d956` (duf `498ca7b58`) | – | ALREADY-UPSTREAM (superseded) | – | The Supabase registration modes rewrote the flow. The login page has `login-register-link`. |
| L20 | Link pill uses the question's `shortName` | luxemburg: `e76a6fc51` | – | ALREADY-UPSTREAM | – | `InfoAnswer.svelte:86` |
| L21 | Data reloads on language change | luxemburg: `83b5ad076`; duf: `cae84ace8` | – | ALREADY-UPSTREAM | – | `data-sveltekit-reload` in `navigation/languages` |
| L22 | Parent nominations with no children filtered out | luxemburg: `e5181ed8b`, `9a5a5a2ab` | – | ALREADY-UPSTREAM | – | `nominationAndQuestionState.svelte.ts:92` |
| L23 | QuestionChoices keyboard: arrow keys move the selection without committing, Enter/Space commits, `role="radiogroup"` | luxemburg: inside `c03ac5320` | Keyboard users no longer submit an answer by arrowing through the options. | PORT (verify first) | S | Upstream `QuestionChoices.svelte:291` handles only Space/Enter and has no `radiogroup` role. Native radios fire `change` on arrow keys, so the auto-advance-on-arrow bug needs an E2E check. |
| L24 | `Expander` / `QuestionOpenAnswer` on Firefox (`tick()`) | luxemburg: `344613647` | – | ALREADY-UPSTREAM | – | `QuestionOpenAnswer.svelte:34` uses `tick()` |
| L25 | Strapi and API plumbing: `UniversalAdapter.get/post`, local URL fix, export tool, `/var/data/local`, `appSettings` loading from Strapi, `answersByExternalId` import, terms translation fix, `editTranslations` and `generateTranslationKeyType` tooling, Layout top margin | luxemburg: `46f7a8ecd`, `068087c49`, `10293573e`, `bee0e6276`, `7e2836ff9`, `3b52fabe9`, `c32f6a163`, `b6facdf75`, `8ab392bda`, `5371c6d7f`, `0860e9f2d` | – | SKIP | – | Strapi, the v0.1 adapters and the translation-key generator are all replaced (Supabase, Paraglide). |
| L26 | Luxembourg settings and branding values (`render.yaml`, locales, Umami code, matching settings) | luxemburg: `3e16fa691`, `e033b97d6` | – | SKIP (values); use as **CONFIG evidence** | – | Luxembourg ran preview → organizations, 6 results, label hidden; weights `half-normal-double`; `minimumAnswers: 3`; `answersOnly`; candidate app off. |
| **D1** | `/nominations` route (all candidates) + `entities.showAllNominations` | duf-2025: `021d7f9b1` | – | ALREADY-UPSTREAM | – | `routes/(voters)/nominations/`, `dynamicSettings.type.ts:125` |
| D2 | Danish locale | duf-2025: `a8cdb4307` | – | ALREADY-UPSTREAM | – | `messages/da` |
| D3 | `instanceof` replaced by type guards | duf-2025: `cf023dcac` | – | ALREADY-UPSTREAM | – | `isObjectType(...)` is used throughout (for example `QuestionChoices.svelte:156`) |
| D4 | Localized data types centralized in app-shared | duf-2025: `6c1814e05` | – | ALREADY-UPSTREAM (superseded) | – | app-shared `LocalizedString` schemas |
| D5 | Strapi `users-permissions` emails from env vars; translation sync in pre-commit; temporary path fix | duf-2025: `50eecb1c3`, `c8b1162f3`, `21fc3f5f3` | – | SKIP | – | Strapi and the old i18n tooling |
| D6 | Recheck nominations availability after a timeout in the `(located)` layout | duf-2025: `27c076c15` | – | SKIP (superseded) | – | The `(located)` load was rewritten in v2.15 Phase 165.1. Do not reintroduce timers there (CLAUDE.md invariant). |
| **D7** | **Video on the intro page**: a per-locale JSON (`introVideo.json`: `aspectRatio` 0.8, poster, webm/mp4, title, HTML transcript, **`.srt` captions**) loaded into the layout video player; the steps list hidden | duf-2025: `33c46ee90` + fixups `cfe6447c0`, `3bb53a21b`, `dfb36f8e0`, `76e9a9b90`, `06ba55b39`; duf-2026: `669a6fcff`, `2b07ea10c` | A portrait video at the top of `/intro`, with transcript. | **CONFIG** (a video block on any content page, from branding) | M | Upstream video is only on question and category pages (customData `video`). Depends on the video work: SRT parsing for app-rendered captions, and aspect ratio from metadata. |
| D8 | Results page hero image from a custom URL, and HTML ingress (`{@html sanitizeHtml(...)}`) | duf-2025: `33c46ee90` + fixups | A branded image above the results. | CONFIG | S–M | Upstream uses `HeroEmoji` (`results/[[electionTab]]/+layout.svelte:26`). Per-page hero from branding. |
| D9 | Warning when an election has fewer than 6 candidates ("few candidates") | duf-2025: fixups of `33c46ee90` | A warning line with an icon above the results. | PORT (+ threshold setting) | S | Not upstream: `grep fewCandidates` is empty |
| D10 | Auto-select the only election that has nominations (not merely the only election) | duf-2025: `33c46ee90` | No election tab when only one election has candidates. | PORT | S | Upstream picks `elections.length === 1` (`results/[[electionTab]]/+layout.svelte:70`) |
| D11 | Overall question number (n/N) always shown, with category tags | duf-2025: `859f7517c` | "3/20" beside the category tag. | CONFIG (`questions.showQuestionNumber`) | S | Upstream shows the in-category index when tags are on (`QuestionHeading.svelte:84–90`) |
| D12 | Candidate app notes the election(s) the next questions concern when it changes | duf-2025: `4e45d73f4` | "The following questions are about {elections}". | SKIP for this milestone (contestant scope) | S–M | Route this to the contestant workstream |
| D13 | DUF settings, translations and branding values (colours, Montserrat, Danish default, `disallowSelection`) | duf-2025: `5d21a3ac3`, `2dbbd9c43` + about 8 fixups; duf-2026: `d271f7d58`, `c6a46cc5d`, `4179a4bbf` | – | SKIP (values); use as **CONFIG evidence** for branding | – | Shows the branding fields a deployment actually changes |
| **F1** | `customData.vertical` forces the vertical choice layout | duf-2026: `f97bc693b`; feat-impr: `50c1266ec` | – | ALREADY-UPSTREAM | – | `QuestionChoices.svelte:158` |
| F2 | Translation options hidden when there is only one locale | duf-2026: `f3dbc7653`, `6c66fb175`; feat-impr: `25e7cd96a` | – | ALREADY-UPSTREAM | – | `Input.svelte:989,1002` (`locales.length > 1`) |
| F3 | `QuestionArguments` (pros and cons) component | duf-2026: `fd1a50c06`; feat-impr: `3773506a4` | – | ALREADY-UPSTREAM | – | `components/questions/QuestionArguments.svelte`, used in `QuestionExtendedInfo` |
| F4 | Pros and cons shown in the *basic* (non-interactive) info too | duf-2026: `150545417` | The arguments below the info text without opening the extended-info dialog. | CONFIG (where arguments appear) | S | Upstream `QuestionBasicInfo` has no arguments |
| F5 | Registration link on the candidate login page | duf-2026: `c8a9748ed`; feat-impr: `a4901f2b9` | – | ALREADY-UPSTREAM | – | `contestant/login/+page.svelte:189–195` |
| F6 | Locale hook uses `redirect`; duplicate login check removed | duf-2026: `8f4f59f8e`; feat-impr: `1d905b7cd` | – | SKIP (superseded) | – | There is no locale route param (Paraglide `url` strategy) |
| F7 | Strapi Admin Tools: password and registration manager, Add Candidate, Candidate Statistics, `registrationKey` left unchanged for registered candidates | duf-2026: `dbf6e6938`, `f26a0d08e`, `d3685bb55`, `2208f48e9`; feat-impr: `dc385553f`, `073fe2b62`, `f97b4c710` | – | SKIP for v2.20 (Strapi; admin and contestant scope) | L | These are useful ideas for the Admin App backlog: a candidate progress table and an add-candidate form. |
| F8 | Info page hides the election date | duf-2026: `582c089d1` | – | CONFIG | S | Content pages from the DB |
| **F9** | **Partner logo strip on the front page** (per-locale "Co-funded by the EU" image plus a partner logo) | duf-2026: `d01a0134a` (also `deploy-tampere-nuva-2026` `46255d2c4`, `deploy-young-votes-mockup-vaa`) | Logos under the Start button. | **CONFIG** (front-page logo blocks with per-locale image and alt) | S–M | Recurs in 3 deployments. Part of the branding store and front page. |
| F10 | Umami analytics code | duf-2026: `a5fa80331`; luxemburg: `3e16fa691` | – | SKIP | – | Upstream analytics is its own relay and schema (`lib/analytics/`). No Umami reference remains. |

### Detailed behaviour: L1, question weights (Luxembourg)

**Setting.** `matching.questionWeights?: 'none' | 'half-normal-double'` in `DynamicSettings` (default `'none'`). The frontend maps it through `QUESTION_WEIGHTS` (`lib/utils/matching/weights.ts`):

```ts
'half-normal-double': { half: 0.5, normal: 1, double: 2 }
```

The keys are translation subkeys (`questions.weights.weightLabels.{half,normal,double}` = "0.5×", "1×", "2×", with the title "Importance"). The preset is an enum rather than free numbers, so the labels stay translatable.

**Question page UI** (`questions/[questionId]/+page.svelte`):
- When weights are enabled, a `QuestionWeightInput` sits *above* the answer options in `primaryActions`. It is a `Toggle` (a segmented control) with the three options and a small "Importance" label. The initial selection is `answers[id]?.weight || 1`.
- **Auto-advance is disabled when weights are on.** `handleAnswer` returns before `setTimeout(handleJump)`, so the voter can adjust the weight after answering. The voter moves on with Next. This is a significant change to the flow; upstream advances after `DELAY.md`.
- A weight can be set before the answer (a weight-only entry), and setting a weight does not count as an answer (`countAnswers` checks `answer?.value != null`).
- The page body is wrapped in `{#key question}` so the toggle resets per question. On the current tree, mind the View Transition and DOM-identity rules of the voter flow.

**Intro / front page.** When weights are enabled, an extra step appears: "You can also indicate how important each issue is to you" (`dynamic.intro.list.questionWeights`).

**Entity details** (`EntityOpinions`). For the voter app, when weights are on and the voter's weight is not 1, a display-mode `QuestionWeightInput` shows the voter's chosen importance above that question's answers. The "you haven't answered" and "neither has answered" branches now test `.value`.

**State.** The answer store changes from `Answers` to `VoterAnswers = Record<Id, {value, weight?} | {value?, weight}>`, persisted under the same storage key. It gains new methods `setWeight(id, w)` and `resetWeight(id)`, plus `setAnswer(id, value, {weight?})`. `deleteAnswer` removes the weight too, and `reset` clears everything.

**Matching.** `parseVoterAnswers()` splits the stored object into `answers` and `weights`. `matchStore` passes `options: { questionGroups, questionWeights: weights }` to `algorithm.match`. In `@openvaa/matching`, `MatchingSpace.fromQuestions({questions, questionWeights})` puts the weight on each question's dimension(s), and a multi-dimension question spreads its weight evenly across its subdimensions (`metric.ts` `distance`). Both distance and max-distance are weighted, so scores stay 0–100%. The same weights reach organization matching, because it is the same call. **Gap (#827):** category submatches are built with `createSubspace({questions, subset})` without weights, so a category score disagrees with the overall score once weights differ from 1. Fix this in the port. With preference-order questions (v2.19), the many pairwise subdimensions split one question's weight, which is consistent.

**Analytics.** The `answer` event gains `weight` and `hadPreviousAnswer`. There are new `answer_setWeight` and `answer_resetWeight` events. Upstream needs schema additions in `events.schema.ts` (currently `answer` = `{questionId, value}` strict) and a relay allowlist change.

**Porting notes.** Reimplement in `answerState.svelte.ts` (runes). Add the setting to the app-shared `DynamicSettings` and to the settings validation schema, the DB-stored settings and the Admin App settings editor where applicable. Keep the weight preset an enum. Consider making auto-advance a separate setting rather than tying it to weights. Make the toggle a WCAG-compliant radiogroup (the `Toggle` is a DaisyUI join; check its role and name).

### Detailed behaviour: L2, live top results (Luxembourg)

**Setting.** `questions.resultsPreview?: { enabled: boolean; entityType: EntityType; numResults?: number; hideLabel?: boolean }` (default `{enabled:false, entityType:'candidate'}`). The type doc says that with several elections the *first selected election* is used, so use it only when the questions are shared. Luxembourg ran `{enabled:true, entityType:'organization', numResults:6, hideLabel:true}`, with an A/B `control` condition that set `enabled:false`.

**When shown.** On every question page, only while `resultsAvailable` is true, which requires `matching.minimumAnswers` answers in each selected election. It slides in (`transition:slide`, `DELAY.sm`) once the threshold is reached. Commit `8c8dba9b6` placed it *outside* the `{#key question}` block so it persists across questions instead of remounting, which matters for the animation.

**What it shows.** A horizontal row (`grid-flow-col`, centred, overflow clipped and aligned to the start when it overflows) of up to `numResults` (default 5) `EntityChip`s. Each chip has:
- a small `Avatar`
- the parent nomination's `EntityTag` (small, `hideParent`) for candidates
- a small `MatchScore` with no label. MatchScore gains `size: 'sm' | 'md'`, and the score number slides when it changes inside `{#key score}`.
- a DaisyUI tooltip with the full name (`data-tip`)

An optional label "Top {count}" sits to the left of the row. The chips are **not links**.

**Motion.** When an answer changes the ranking, the chips reorder with `animate:flip` (`DELAY.md`), and entries entering or leaving crossfade, falling back to a fly-in from off-screen.

**Data.** `$matches[selectedElections[0].id][entityType]`, the same match tree as the results page. There is no extra matching cost beyond what the voter context already computes on every answer.

**Analytics.** `resultsPreview_updated` with a JSON string of `[shortName, score]` pairs whenever the list changes. Upstream needs a schema entry and should bound its size.

**Porting notes.**
- It is a dynamic component reading `voterCtx.matches` and `voterCtx.selectedElections` directly (the context destructuring rule).
- On the current tree the hero and the page shell live in `questions/+layout.svelte`, which is the natural host, so the preview survives question navigation without remounting.
- Check its interaction with document View Transitions: the chips must not carry `view-transition-name`s that leak into overlays.
- Accessibility work the fork did not do: honour `prefers-reduced-motion` (no flip or crossfade); give each chip an accessible name (name, party, score), since a tooltip is not enough; do not announce every re-rank (no assertive live region; at most a polite summary); keep a 44 px target size if the chips become links.
- Also decide whether a chip opens the entity drawer. Luxembourg's `results_showEntity` event shows the drawer pattern exists on results.

### Appendix: other `deploy-*` branches (not in scope; spot-checked only)

These branches were not requested, so they are not inventoried in full. They contain items that bear on this milestone:
- `origin/deploy-kisam-vaa-2026` (merge-base `9e0399286`, 25 commits, latest 2026-08-14):
  - `94f52af5b`: a share button in the header (Web Share API, with a fallback dialog for WhatsApp/Facebook/X/e-mail/copy-link) and a `share` top-bar action
  - `5223cbc8b`: Open Graph and Twitter metadata
  - RTL infrastructure (`3b58826e1`, `1eec0cf3a`, `fa35456d1`, `42df420e1`) and Arabic and Somali locales

  None of this is upstream: grep for `og:`, `navigator.share` and `rtl` is empty. Candidates for the top-bar phase (share) and a future i18n milestone (RTL).
- `origin/deploy-tampere-nuva-2026` (3 commits): an EU logo on the front page (`46255d2c4`), which confirms F9 as a recurring need.
- `origin/deploy-young-votes-mockup-vaa` (6 commits): an EU logo, Estonian, mockup customisations.
- Older branches on pre-2025 bases (`deploy-jyy-vaa-2025`, `deploy-vyy-vaa-2025`, `deploy-staging-duf-vaa-2025`, `deploy-openvaa-dev`, `deploy-nuorten-vaalikone-2025`, `deploy-tampere-nuva`, `deploy-vaalikone`, `deploy-nuortenvaalikone`) were not examined.

---
*Feature research for: OpenVAA v2.20 Voter App production readiness*
*Researched: 2026-12-12*
