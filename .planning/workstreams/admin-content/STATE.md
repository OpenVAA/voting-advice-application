---
gsd_state_version: 1.0
milestone: v2.24
milestone_name: Admin App — Complete
current_phase: 292
current_plan: None
status: complete
stopped_at: Milestone built and cut into a review stack; it awaits the operator's review
last_updated: "2026-12-25T04:00:00.000Z"
last_activity: 2026-12-25 — nominations confirmed only under a confirmed parent; v2.18 merged in; the slices cut again
progress:
  total_phases: 13
  completed_phases: 13
  total_plans: 32
  completed_plans: 32
  percent: 100
---

# Project State

## Project Reference

See `REQUIREMENTS.md` (rulings R1–R4, assumptions A1–A8), `ROADMAP.md` § v2.24 and `DEPLOYMENT-READINESS-FIXES.md` beside this file.

**Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.
**Current focus:** the operator's review of phases 281 to 292.

## Current Position

Phase: 292 of 280–292
Plan: 292-01, complete
Status: Built, waiting for the operator's review in fifteen stacked draft pull requests, `ship/v2.24-01-db` to `ship/v2.24-15-planning`. Phases 280 to 292 are recorded in their `<phase>-SUMMARY.md`
Branch: `claude/project-thread-qscwke`, cut from `ship/v2.23-13-planning` at `05604c81f`; merged on 2026-12-24 with `akita-ship-wip` at `acfa9dcb3`, which holds v2.20 and v2.23

## Progress

**Phases Complete:** 13 of 13
**Last full run on record:** `v224-fixed` on `3caee8b84`, 2026-12-25, 1431 passed, 1 failed and 4 did not run after it, all in `admin-project-setup`. The failure was the test's own and is fixed; the project then passed alone, 14 of 14. The full suite was not repeated. Before it: `292-full3` on `26b722d16`, 1238 passed.

## The merge with v2.20 and v2.23 (2026-12-24)

- **Migrations renumbered.** Ours became `00053` to `00062`; the phase records name them `00049` to `00058`. v2.18 (`feat/v2.18-contestant-production`, #920) also holds a `00053` and a `00054`: whichever merges second renumbers. So do `00049` to `00051` of the SaaS upstream branch.
- **Settings.** The 25 settings v2.20 added have fields in `lib/admin/settings/settingsFields.ts`, in the new group `pages` and in `questions`, `matching` and `header`. The retired `headerStyle` and its `css` kind of field are gone. `testConditions` has no field, with the reason stated there.
- **Shared code.** The question format takes the base's nested localized paths, the editor form the base's leave dialog, and the branding editor is an entry of the Admin App's menu.
- **The stack.** Cut by `ship-review-stack` from one partition; each slice's pathspec is in its pull request. Fixes go to this branch first, then the slices are cut again.

## The review of the stack (2026-12-24 and 25)

`openvaa-review` ran on the 14 code slices (#997 to #1010): 298 findings, 9 of them critical. All are carried out on this branch but 5 that fell away with another fix; a second review of the fixes found 9 more, fixed too. `stack/REVIEW.md` records the operator's decisions and what they changed. Migrations are now `00053` to `00064`.

## Accumulated Context

Everything below down to § Session Continuity is v2.21's record.

### Decisions

- **Restack on `akita-ship-wip` (operator, 2026-12-13):** after Wave B closes (241-full and 244-full green) and before Phase 245 executes, this branch is rebased or merged onto `origin/akita-ship-wip` (`42560169a` or later); never mid-phase. Our migrations 00027–00029 become 00033–00035 and pgTAP 78–80 become 80–82 (akita holds its own 00027–00032 and pgTAP 78–79); akita's 00030 drops category type `default`, which the interchange format v1 must follow. The eight deferred retro-review fixes (CMP-1, I18N-2/XC-55/DSG-2/CP-1/RTE-1 remainders, `jobStore.type.ts` rename) go on top. See `.planning/todos/pending/2026-12-13-restack-on-akita-ship-wip.md`.
- Phase numbering: 240 and up are reserved for `admin-content`; 217–229 are v2.20's (`voter-production`).
- Operator rulings 2026-12-12 (D1–D7) are recorded in `REQUIREMENTS.md`: drafts on both tables; CSV + JSON with XLSX as Phase 247's final separable plan; no audit; library decided by Phase 240; choices in one JSON CSV cell; new imported questions as drafts; no rolled-back server dry run.
- Roadmap re-cut from SUMMARY's 240–247 sketch: the integrity guards (MODEL-05/06) split from drafts into Phase 243; the interchange phase (244) carries only the format, `bulk_import` link keys and dev-seed loading; all import logic (merge, preview, draft categories, all-or-nothing commit) is in Phase 247.
- [Phase 246]: ORDER_KEY_EPSILON = 1e-9 absolute gap floor: 30 inserts per gap, then the list is re-keyed evenly
- [Phase 246]: DataRoot.questions sorts by order(category) then order(question), the sortQuestions rule
- [Phase 246]: 246-03: sort_order is any finite number in the admin rows and interchange v1 (cells answer invalid_number); the editor row is the strict list row plus custom_data, allow_open and required; AdminQuestionFields excludes id, draft, external_id and updated_at
- [Phase 246]: 246-06: bounds semantic change carries the question type so ranking limits are named Fewest/Most ranked
- [Phase 246]: 246-06: choiceLabel fires on a translation filled in (UI-SPEC D1 as written); operator item open
- [Phase ?]: 246-07: createQuestion requires category_id and type (invalid otherwise); P0001/23514/22023 map to invalid via a writer-local list; saveQuestion answers not-found on no row
- [Phase 246]: ChoiceEditor and TypeSettings take an optional id base so QuestionForm's error summary links to their controls
- [Phase 246]: QuestionForm keeps the newer row of a changed reply in state until remount, so Save question again keeps the newer version after a confirm reply
- [Phase 246]: A server confirm reply opens D1 once per reply object
- [Phase 246]: 246-11: enhance refreshes data before applying the reply, so the edit page passes a changed reply on only while the question holds the version it arrived under and returns focus to Save question itself; a refusal by the admin gate reaches QuestionForm as refused/forbidden
- [Phase ?]: [246-15] D-14: @openvaa/app-shared builds as separate modules so admin-only orderKeys leaves the voter closure (246-17)
- [Phase ?]: [246-15] D-15: filling in an empty choice-label translation is not a semantic change (246-16)
- [Phase 246]: 246-16: D-15 implemented: semanticDiff counts a choice-label locale only when its stored trimmed text is non-empty; filled-in translations are not choiceLabel, changed or cleared non-empty labels still are
- [Phase 246]: 246-17: @openvaa/app-shared builds every non-test source module as a tsup entry with splitting and sideEffects:false (D-14); orderKeys and the question admin schemas left the voter closure, voter raw 2,137,463 -> 2,132,811
- [Phase ?]: 246-18: phase 246 closed on 246-full, 1114/1114 green = 245-full 1088 + 26; project-pins OK, 0 removed
- [Phase ?]: 246-18: origin/feat/multi-tenant-foundations collides on migrations 00029-00032 and pgTAP 80-89 (pre-246); operator merge-order item
- [Phase 247]: 247-01: BODY_SIZE_LIMIT=16M is a task-environment value entry with required false (adapter-node default 512K); set in both AWS roots, the module test, docker-compose.dev.yml, .env.example and the docs
- [Phase 247]: 247-01: migration 00039 and pgTAP 84 reserved; origin/feat/multi-tenant-foundations now collides on 00038-00041 and pgTAP 84-94 (operator merge-order item)
- [Phase 247]: 247-04: an import item or row with any issue is left out of the patch; its issues come back beside the accepted items
- [Phase 247]: 247-04: readQuestionTableRows gains rowIssues 'report' (default 'refuse'); only header issues, missing_version and mixed_versions then refuse the table
- [Phase 247]: 247-04: duplicate_external_id keeps params.external_id; importMessages (247-09) maps it
- [Phase 247]: 247-04: source.position is the 0-based index among the file's items of its kind, counting refused items
- [Phase 247]: 247-05: questionSafetyIssues is the one voter-safety rule (rangeEmpty, scaleFlat, choiceValueMissing, minAboveMax, rankingIdsNotText) used by the editor and the import; format checks stay in questionForm
- [Phase 247]: 247-05: the import merge leaves stored values for absent/empty patch values, merges custom_data/settings key-wise, matches choices by JSON id, leaves draft/sort_order to the planner; mergeQuestion returns MergedQuestion (type/category optional)
- [Phase 247]: 247-06: Import commit items: a create is a whole bulk_import item, an update carries external_id plus only the changed keys, a cleared key as null (ImportCommit(Category|Question)Item)
- [Phase 247]: 247-06: A question the planner's counts record lacks is uncounted (null), so a semantic change to it asks first; the server passes a count for every stored question
- [Phase 247]: 247-06: An auto-created category is { external_id, draft: true, sort_order } only, listed by its external id until edited; its category type is the database default, opinion
- [Phase 247]: 247-06: emptyOverStored is noted only for values the clear token can remove, and not for a JSON cell whose dotted columns carry the value
- [Phase 247]: 247-06: Duplicate (kind, external id) items in a posted patch make every one of them an error in the planner
- [Phase 247]: admin_import_questions completes an update item for a stored question with the stored type, category, choices and custom_data it omits, because bulk_import's INSERT ... ON CONFLICT checks NOT NULL and the BEFORE INSERT choices trigger on the proposed row first
- [Phase 247]: Every import item needs a version entry of its kind (22023); null evidence means the external id must not exist, a timestamp means exactly that updated_at (OV007); category_id/election_ids/constituency_ids/created_at keys are refused
- [Phase 247]: The answer guard and admin_question_answers_fit share private.question_change_rechecks_answers and private.answer_fits_question_change; the fits check answers true when the change re-validates nothing
- [Phase 247]: checkImport and commitImport answer 422 refusedRows, as the export does, when a stored row cannot be read in the interchange format; a failed answer-count read is 500 failed
- [Phase 247]: commitImport checks plan errors (422 invalid), nothing (400), then posted versions and acknowledgement against the server plan (409 stale { count }); OV007 at the RPC answers 409 stale { count: 0 }
- [Phase 247]: Fits candidates are update rows of answered or uncounted questions whose merged type, choices or min/maxSelections (ranking, multiple choice) differ, sent with only the changed values
- [Phase 247]: An import file's type is decided by its extension (.json/.csv), and by its MIME type only when the name has no known extension
- [Phase 247]: Import issue location: a column gives 'Column {column}:', a JSON issue without a row gives 'At {path}:' with 1-based indices, else the message alone
- [Phase 247]: Import message params are mapped per code by Record tables typed over every code; {field} params are form labels (name: category vs question label), never raw keys
- [Phase 247]: An auto-created category's meta line is its kind and external id joined by the row.meta separator, as it has no place in the file
- [Phase 247]: The import change table words a draft boolean as the status words and treats undefined, null and empty text as (empty); cleared marks only the after side
- [Phase 247]: The import's postAction answers a structural ImportActionReply declared in importSession.svelte.ts, because SvelteKit 3 exports ActionResult only from $app/forms, which the import modules must not import
- [Phase 247]: A file whose parse refused items is previewed as one error row per refused item with no commit and the server check pending; a parse issue naming no item stays on step 1 as the file field's error
- [Phase 247]: Commit replies map to banners by type and status only: stale and nothing are stale, refusedAnswers its own, refusedInvalid/invalid/refusedRows refusedInvalid, 403 forbidden, else failed
- [Phase 247]: The import summary's absent-rows sentence is left out while the server check is pending
- [Phase 247]: The import/export E2E block removes the spec's owned rows (seven catalogue locales) and seeds rows in the project's locales, since the export refuses stored text in a locale the project lacks (422 refusedRows, invalid_locale)
- [Phase 247]: Open product question for the verifier: a project holding stored text in a locale outside its own cannot be exported or import-checked at all
- [Phase 247]: 247-13: a file with a parse error previews its Errors only (UI-SPEC I2); 'the other rows still preview' is proven with the planner-level not_ready error beside a Create row
- [Phase 247]: 247-14: the import preview's section headings take the id {idPrefix}-section-{key}, so none shares an id with the acknowledgement checkbox, which had no accessible name
- [Phase 247]: 247-14: the import change table's thead takes text-base-content, as AdminTable does; DaisyUI's dimmed header failed AA contrast in the light theme
- [Phase 247]: 247-14: bumpQuestionVersion(id, locale) defaults to Danish; the import stale test and scan write a served locale (fi) until D-21 lands
- [Phase 247]: 247-17: questionInterchangeFromStoredRows gains opt-in unservedLocales: 'drop'; export and the import check leave out stored text in unserved locales and name them (Export banner, storedUnservedLocales file notice)
- [Phase 247]: 247-17: commitImport writes stored unserved-locale keys back into every localized value it replaces (withStoredUnservedText), read in the same request, never from the body
- [Phase 247]: 247-17: a non-project locale is named with Intl.DisplayNames in the UI locale; languageList is exported
- [Phase 248]: 248-01: perm-question-drafts is the first PERM_CHAIN entry; its names and choice labels are written in every supported locale so the Admin App counts its drafts ready; it serves the candidate results section alone
- [Phase 248]: 248-02: scripts/assert-admin-literals.mjs (svelte/compiler AST; markup-text, attribute-text, error-message over the Admin scope, kit included) runs in lint:check right after assert:admin-kit-markup; ALLOWED_TOKENS is empty
- [Phase 248]: 248-02: Admin question, category and contestant loads throw t('error.404') / t('error.500'); route tests pin body.message to the catalogue key
- [Phase 248]: 248-02: the front page's Jobs label reads t('adminApp.jobs.title') (379edff65), the second v2.20 front-page exception; perm-closed-project is deferred to 248-full
- [Phase 248]: 248-03: englishLeakScan treats a page string that is any value of the locale's catalogue as no leak; SEED_TEXT_ALLOWLIST stays empty (no collision observed)
- [Phase 248]: 248-03: question-info and argument-condensation show a catalogue banner when an election's questions cannot be read and log the exception; the three question page objects prefix addresses with localePath(locale)
- [Phase 248]: 248-04: checkImport answers { type, stored, counts, answersFit }; refused_invalid / refused_category and their seven-locale keys removed; the commit-time refusedInvalid banner stays
- [Phase 248]: 248-04: review/fi and review/sv sheets from translation-review:export --since 146c14b1d (673 Admin drafts); 248-HUMAN-UAT.md lists six pending human items
- [Phase 248]: 248-05: the docs describe the editor's ten question types (not eight) and the JSON envelope key `version` (`format_version` is the table column only); CLOSE-03 stays open until 248-06's skills and README pass
- [Phase 248]: 248-06: the 07-rpc-security 8d policy-only census stays 11/0/11 after 00039 (the answer-fit helpers are neither definer nor policy-only); the database skill's pgTAP counts re-measured at 92 files / 4139 planned assertions; dev-seed README re-read and left unchanged
- [Phase 248]: 248-07: no restack before the final full run (operator ruling 2026-12-16); 248-full green at aa305de4a, 1152/1152 over 143 projects, equal to 247-full + 12
- [Phase 248]: 248-07: multi-tenant-foundations (dc5ec46f8) still collides on 00038, 00039 and pgTAP 84; recommendation v2.21 merges first; nothing renumbered
- [Phase 248]: 248-07: v2.20's Branding NavItem in AdminNav.svelte (0426f2985) recorded as an observed boundary event; keep both items at merge
- [Phase 248]: 248-08: the Admin App fills the window through a full-width wrapper in its own layout; the Layout.svelte fallback was not needed and no v2.20-owned file changed
- [Phase 248]: 248-08: every protected Admin page except the v2.20-owned front page renders through the kit `AdminPage` (content full width, prose in `ingress` at 36rem); the entry pages keep their narrow form (open operator decision)
- [Phase 248]: 248-08: the narrow layout comes from `904babdd2` (DaisyUI `.drawer`, width:100%, replaced by a width-less flex root); v2.20's Layout still has `.drawer`, so at merge the operator decides which Layout wins and whether the voter and Contestant Apps need the same width fix
- [Phase 248]: 248-09: success and error `StatusBanner`s (live or alert) are dismissible by default, keyed by `dismissKey` (default: the message) and reset when the banner empties; callers whose identical text recurs pass a per-event key (AdminDialog, CopyableValue, the questions list, the contestant page, the editor and category pages already do)
- [Phase 248]: 248-09: save actions go through the kit `FormActions` (sticky Cancel + Save, capped message area above Save, `statusLive={false}` for remounted forms); languages are named in the UI locale with `localeName`/`localeNames`
- [Phase 248]: 248-10: docker-compose.dev.yml defaults PUBLIC_SUPABASE_URL to http://supabase.localhost:54321 and maps supabase.localhost to host-gateway, one address for the container and the host browser; an explicit PUBLIC_SUPABASE_URL still wins
- [Phase 248]: 248-11: question management names languages in the UI locale: projectLocaleNames(uiLocale) takes a required UI locale and every caller reads it as a $derived of ctx.locale; staticSettings.supportedLocales[].name is now only localeName's fallback; E2E expectations come from Intl.DisplayNames in the page's locale
- [Phase 248]: 248-12: LanguageSelector and AccountSummary name languages by localeName(code, ctx.locale); the contestant page's multilingual profile fields keep the shared lang.* endonym labels (Input parts serve the Contestant App), an operator exception for 248-17's Human re-check
- [Phase 248]: 248-13: the question editor's Save question is idle (aria-disabled with the No changes to save reason) while the form equals what it was mounted with, except after a conflict or when mounted with refused posted values; Cancel is a button that releases the leave guard; the error summary sits in the FormActions message area above Save
- [Phase 248]: 248-13: StatusBanner keeps its dismissed key in $state.raw, so an object dismissKey (an action reply) is compared by identity
- [Phase 248]: 248-17: the phase-end expectation includes akita-ship-wip's changes since the old base: 1169 over 144 projects (identity-provider matrix split into its own project, 14 titles moved unchanged)
- [Phase 248]: 248-17: AdminDialog's body and the import preview's rows region are positioned, because the transformed modal box is the containing block of sr-only text, which otherwise scrolls the box
- [Phase 248]: 248-17: E2E "nothing written" checks count only form-action posts (same origin, x-sveltekit-action: true)
- [Phase 248]: 248-17: 248-gaps-full-4 1169/1169 green at 3d47ac6e3; the milestone closes after the operator's re-check of UAT tests 3 and 4
- [Phase 248]: 248-14: the contestant page tags every outcome with its action; saveFields outcomes show above the fields' Save, all others in the static dismissible page-top banner; one always-mounted sr-only live region announces every outcome; a fields refusal over a newer row shows only the row's changed warning
- [Phase 248]: 248-14: the contestant fields form has no Cancel; the login error is StatusBanner mode=alert (assertive, as before); the StatusBanner Dismiss message is type=button so it never submits an enclosing form
- [Phase 248]: 248-15: every Admin dialog keeps its actions in view: AdminDialog adds flex flex-col to the box through Modal's boxClass and its body is the min-h-0 scrolling region; Modal and ModalContainer untouched
- [Phase 248]: 248-15: the import preview's rows region floor is min(10rem, its rows' full height), measured by dimension bindings; text-destructive maps to DaisyUI text-error (no new theme token); Commit's reason moves into the actions
- [Phase 248]: 248-16: Save category is idle while the form as rendered (FormData serialized after tick) equals its mount-time snapshot, except after a conflict or when mounted with refused posted values; Cancel is a link; the error summary, conflict banner and write failure sit in the FormActions message area
- [Phase 248]: 248-16: reorder mode's Save order / Discard new order is a sticky FormActions row after the list; a reorder refusal shows only in that row while reordering, in the page-top alert otherwise
- [Phase 248]: operator ruling 2026-12-17: no more targeted E2E runs in the gap plans; only 248-17's phase-end full run runs E2E
- [Phase 247]: 247-15: read-excel-file 9.3.25 and write-excel-file 4.1.9 at exact pins (operator-approved 2026-12-16), loaded only by import() in xlsx.ts and run with worker: false (no CSP worker-src change)
- [Phase 247]: 247-15: workbook cells are read as text (numbers as their file text, untrimmed); a date cell is invalid_value with row and column; a non-workbook is unsupported_format
- [Phase 247]: 247-15: Excel (XLSX) is the Export dialog's default and first format; exportBlob is async for every format; 247-16 expects admin-questions 92
- **Rebased onto `akita-ship-wip` `77965c408` (operator, 2026-12-17):** old tip `c1cc2498c` (local backup `backup/admin-content-pre-rebase`), new tip `764102c3a`. The restack merge was redone as one merge of `2837d4457` with `77965c408` (`983f3c0e4`, the earlier resolutions kept), and the 405 commits after it replayed linearly (merge `70350b921` linearised). No migration or pgTAP renumbering: akita added none since `42560169a`, ours stay 00033–00039 and pgTAP 80–84. Four fix commits on top for akita's new gates (seedDates anchor in `perm-question-drafts`, `supabase.localhost` in the dev-seed locality guard, two lint rules, an import sort). akita brings phase 250/251's E2E queue order (`LONG_SERIAL_FIRST`) and `--no-restore`; worker posture unchanged (3 on `E2E_SLOW_HOST`). `248-full` predates the rebase, so the phase-end full run judges against it plus akita's own test-count changes.

### Coordination with v2.20

- Branch base: `146c14b1d` (v2.19 tip, `feat/preference-order-question`). Record the old base tip here before each `git rebase --onto`.
- v2.20 owns the Admin front page, `Header.svelte`, `Layout.svelte` and the branding editor; this workstream adds only the AdminNav fixes (240), one nav item and one front-page card (245). The single owner of each shared file is recorded in § v2.20 ownership below (Phase 240).
- Migration numbers after `00026` collide with v2.20's; re-check before each phase closes and at CLOSE-04.

#### v2.20 ownership (recorded by Phase 240)

| File or resource | Owner | What the other workstream may do |
|---|---|---|
| `apps/frontend/src/routes/admin/(protected)/+page.svelte` (Admin front page) | v2.20 (FRONT-04) | admin-content adds one Questions card late in Phase 245, after re-checking v2.20's version of the file; nothing else. |
| same file: exception | Phase 240 removed the disabled factor-analysis `Button` (6 lines, `bc53df3f1`) | At rebase, take v2.20's version of the file and delete any `AdminAppFactorAnalysis` link it still has. Its hard-coded "Jobs Monitoring" button label is left to the owner: `t('adminApp.jobs.title')` now says "Jobs Monitoring" in all seven locales (keep the en text: E2E fixtures find the admin home by that link name). |
| same file: second exception | Phase 248 changed the Jobs button's hard-coded "Jobs Monitoring" label to t('adminApp.jobs.title') (one line, 379edff65); the English text is identical | At rebase, keep v2.20's version of the file and re-apply this one line if v2.20 still has the literal. |
| `apps/frontend/src/lib/layouts/main/Header.svelte` | v2.20 (BAR-01) | Nothing. |
| `apps/frontend/src/lib/layouts/main/Layout.svelte` | v2.20 (BAR-01) | Nothing. |
| `apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte` | admin-content (240 fixes, 245 Questions item) | v2.20 restyles it only through the shared header and navigation components; it adds no item without coordination. |
| `apps/frontend/messages/*/adminApp.common.json` | v2.20 | admin-content adds keys only in its own namespaced files (`adminApp.questions.json`, `adminApp.import.json`, a kit file). |
| Migration numbers after `00026` | whichever branch merges first | The other renumbers at merge (242 took `00027`); each phase re-checks `origin/feat/voter-production-readiness`'s `migrations/` before it closes, and CLOSE-04 after the last rebase. |
| `app_settings` keys | v2.20 (branding) | admin-content adds no key without coordination. |

### Pending Todos

- Closed at milestone completion and moved to `.planning/todos/completed/`: `2026-12-13-restack-on-akita-ship-wip.md` (restack done, its deferred fixes landed in `1b197aa66` and `1ad69b189`) and `2026-09-01-admin-factor-analysis-route-missing.md` (resolves_phase 240; links removed in 240-01, ROUTE entries in `1ad69b189`).
- Still pending, taken in part: `2026-10-08-admin-ui-first-update-the-most-crucial-admin-features.md` — v2.21 delivered its questions-and-categories item; app settings, translation overrides and contestant-user fixes remain.

### Coordination items for the operator

- **Merge order against v2.22 (PR #960):** the operator decides which merges first; whichever lands second rebases and re-runs its full suite.
- **At the v2.20 merge (`feat/voter-production-readiness`):**
  - keep v2.20's Branding `NavItem` (`0426f2985`) beside the Questions item in `AdminNav.svelte` (observed boundary event, 248-07; see `phases/248-…/evidence/248-numbers.md`);
  - decide which `Layout.svelte` wins: v2.20's still has the DaisyUI `.drawer` root, while this branch's `routes/admin/+layout.svelte` adds a full-width wrapper (248-08, deviation (b) in `phases/248-…/evidence/248-gaps-full-run.md`); decide whether that wrapper stays and whether the voter and Contestant Apps need the same width fix;
  - keep v2.20's front page and re-apply the one-line Jobs label (`379edff65`) if v2.20 still has the literal; delete any factor-analysis link it still has (§ v2.20 ownership);
  - then re-run UAT 6 of `phases/248-…/248-HUMAN-UAT.md` (one control look and the kit's colours under v2.20 branding, the Needs confirmation `text-error` heading included).
- Carry this pointer to `feat/voter-production-readiness`'s workstream STATE.md (this session pushes no other branch): "Shared-file ownership with v2.21 (admin-content) is recorded in `feat/admin-content-editing`'s `.planning/workstreams/admin-content/STATE.md` § v2.20 ownership; v2.21's Phase 240 removed the factor-analysis link from the Admin front page (resolution in that table)."
- Merge order with `origin/feat/multi-tenant-foundations` (`dc5ec46f8`, collides on `00038`, `00039` and pgTAP `84`): v2.21 merges first and multi-tenant-foundations, stacked on this branch at 246-18, renumbers after ours; whoever merges second re-checks `unservedLocales: 'drop'` against per-project locales (`00042_per_project_locales`).
- Git tag `v2.21`: not created; the operator decides tags at merge.

### Blockers/Concerns

None blocking. Resolved in the milestone: MODEL-03's "voter preview" read as the voter app viewed by a signed-in admin (pgTAP admin-equals-anonymous `get_questions`); draft reads gated on `project.edit_questions` accepted as two `SAME_PERMISSION_ALLOW` entries; the early `00027` collision with v2.18 removed by the restack's renumbering (ours are now 00033–00039, pgTAP 80–84).

## Deferred Items

Items acknowledged and deferred at milestone close on 2026-12-18 (pre-close artifact audit: 5 open items, acknowledged by the operator's pre-approval):

| Category | Item | Status |
|----------|------|--------|
| uat_gap | Phase 246: 246-HUMAN-UAT.md (2 scenarios) | carried into 248-HUMAN-UAT.md tests 1 and 3; test 3 passed the re-check, test 1 deferred |
| uat_gap | Phase 248: 248-HUMAN-UAT.md (0 pending) | partial: tests 1, 2 skipped (deferred), 6 blocked; 3, 4 re-check pass; 5 pass |
| verification_gap | Phase 246: 246-VERIFICATION.md | human_needed; human items walked through 248-HUMAN-UAT |
| verification_gap | Phase 247: 247-VERIFICATION.md | human_needed; human items walked through 248-HUMAN-UAT (tests 1, 4, 5) |
| verification_gap | Phase 248: 248-VERIFICATION.md | human_needed; re-check of UAT 3 and 4 pass 2026-12-18 |

| Category | Item | Status | Deferred At | Milestone |
|----------|------|--------|-------------|-----------|
| Localization | Native review of the fi/sv sheets and of the da, et, fr and lb drafts (248-HUMAN-UAT tests 1, 2) | Deferred by operator 2026-12-17; does not block | 2026-12-18 | v2.21 |
| Theming | One control look and the kit's colours under v2.20 branding (248-HUMAN-UAT test 6) | Blocked until v2.20 merges | 2026-12-18 | v2.21 |
| Tests | 246 review WR-06: split the oversized `adminQuestions.fixture.ts` page object, with admin-questions and admin-a11y-scan runs | Deferred | 2026-12-18 | v2.21 |
| Product | Export and import check leave out stored text in unserved locales (D-21); re-check against per-project locales at the multi-tenant merge | Open question | 2026-12-18 | v2.21 |

## Session Continuity

**Stopped At:** v2.24 built; phases 281 to 292 await the operator's review
**Resume File:** `phases/292-admin-app-end-to-end/292-SUMMARY.md`

## Operator Next Steps

- Overrule any of A1–A8 in `REQUIREMENTS.md`.
- Merge order of this stack and the deployment-readiness branch (#920).
