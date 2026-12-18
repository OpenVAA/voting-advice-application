---
phase: 248-question-management-end-to-end-sign-off-and-docs
plan: 09
subsystem: admin-kit
tags: [admin-app, admin-kit, status-banner, form-actions, i18n, e2e, uat-gap, close-01]
requires: [248-08]
provides:
  - "StatusBanner: dismissible success and error messages (dismissible, dismissKey, onDismiss, focusAfterDismiss, messageId)"
  - "lib/admin/components/formActions/: FormActions, the sticky Cancel + Save row with a capped message area above it"
  - "lib/admin/utils/localeNames.ts: localeName(code, uiLocale) and localeNames(codes, uiLocale)"
  - "adminApp.kit.statusBanner.dismiss, adminApp.kit.formActions.label and adminApp.kit.formActions.unchanged in seven locales"
affects: [248-11, 248-12, 248-13, 248-14, 248-16, 248-17]
tech-stack:
  added: []
  patterns:
    - "Dismissal by key: a banner hides while its dismissKey (default: the message) equals the key it had at the press; it resets when the banner empties"
    - "Save actions: FormActions is the last child of the form or section it acts for, so sticky keeps it in view exactly while that container is"
key-files:
  created:
    - apps/frontend/src/lib/admin/components/formActions/FormActions.svelte
    - apps/frontend/src/lib/admin/components/formActions/FormActions.type.ts
    - apps/frontend/src/lib/admin/components/formActions/FormActions.svelte.test.ts
    - apps/frontend/src/lib/admin/components/formActions/index.ts
    - apps/frontend/src/lib/admin/utils/localeNames.ts
    - apps/frontend/src/lib/admin/utils/localeNames.test.ts
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/evidence/248-09-e2e.md
  modified:
    - apps/frontend/src/lib/admin/components/statusBanner/StatusBanner.svelte
    - apps/frontend/src/lib/admin/components/statusBanner/StatusBanner.type.ts
    - apps/frontend/src/lib/admin/components/statusBanner/StatusBanner.svelte.test.ts
    - apps/frontend/src/lib/admin/components/dialog/AdminDialog.svelte
    - apps/frontend/src/lib/admin/contestants/components/CopyableValue.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/categories/[categoryId=uuid]/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.kit.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
decisions:
  - "The dismissal resets through a $effect.pre that writes only the dismissed key when the banner empties; a caller that clears and refills the same text within one flush, or whose identical text recurs from a new event, passes a new dismissKey"
  - "Six callers whose identical text can recur from a new event key their dismissal by that event now (AdminDialog's attempt counter, the copy result, the questions list's and contestant page's status objects, the editor's and category page's action reply), so a dismissed outcome never hides the next identical one"
  - "FormActions finds Save by id for the focus after a dismissal (submitId, else an id from $props.id()), because the shared Button exposes no element binding"
metrics:
  duration: "about 3 h 40 min (one targeted run of 72.7 min)"
  completed: 2026-12-17
  tasks: 3
  files: 27
---

# Phase 248 Plan 09: Dismissible messages, FormActions and language names Summary

The Admin kit now has the three pieces the remaining gap plans reuse: success and error `StatusBanner`s carry a Dismiss message button by default (UAT gap 6, the kit half), the new `FormActions` component is the sticky Cancel + Save row with its messages above Save (gap 5's reusable pattern, consumed by 248-13, 248-14 and 248-16), and `localeName`/`localeNames` name languages in the UI locale through `Intl.DisplayNames` (gap 7's helper, switched to by 248-11 and 248-12).

## What was done

- **Task 1** (`380629d09`): `StatusBanner` gained `dismissible` (default: `success` or `error` and not `static`), `dismissKey` (default: `message`), `onDismiss`, `focusAfterDismiss` and `messageId`. The box ends with a `Button variant="icon" icon="close"` named `adminApp.kit.statusBanner.dismiss`, test id `<banner test id>-dismiss` or `status-banner-dismiss`. A press hides the box; the outer element (the live region) stays mounted. The dismissed key starts at a module `Symbol`, so a children-only banner shows on mount, and a `$effect.pre` resets it when the banner empties. Focus goes to the caller's target, else inside a `<dialog>` to the first focusable control after the banner (the dialog's close button when nothing else follows), else to the page's `h1` (given `tabindex="-1"` when it has none). `messageId` sits on the message `span`; while the box is hidden an empty `span` keeps the id. 26 unit tests (18 new; 14 of them failed red first), then green.
- **Task 2** (`a0bb96147`): `lib/admin/components/formActions/` (`FormActions.svelte`, `.type.ts`, test, `index.ts`) with the props of the plan; 14 unit tests, red first (the module did not exist), then green. `lib/admin/utils/localeNames.ts` with one cached `Intl.DisplayNames` per UI locale, 5 unit tests, red then green. Nothing in the app uses either yet.
- **Task 3** (`e74def420`): one targeted run, `248-09-green`, see below and `evidence/248-09-e2e.md`.

## Props added

**StatusBanner:** `dismissible?: boolean`, `dismissKey?: unknown`, `onDismiss?: () => void`, `focusAfterDismiss?: () => HTMLElement | null | undefined`, `messageId?: string`.

**FormActions** (new): `submitLabel`, `submitType` ('submit'), `form`, `onSubmit`, `submitId`, `pending`, `submitDisabled`, `submitDisabledReason`, `submitDisabledReasonId`, `onDisabledPress`, `cancelLabel` (`common.cancel`), `cancelHref`, `onCancel`, `status`, `statusTone` ('success'), `statusKey`, `statusLive` (true), `messages` snippet, `sticky` (true), `submitTestId`, `cancelTestId`, `statusTestId`, plus `div` attributes on the root (`role="group"`, `aria-label` `adminApp.kit.formActions.label`). Sticky root classes: `bg-base-100 border-base-300 py-md sticky bottom-0 z-10 border-t`; message area `max-h-[40vh] overflow-y-auto`.

**localeNames:** `localeName(code, uiLocale): string`, `localeNames(codes, uiLocale): Record<string, string>`; fallbacks: `Intl` name, else `staticSettings.supportedLocales` name, else the code; no capitalisation.

## Message-surface inventory

Found by the plan's read-first grep over `lib/admin` and `routes/admin` at `a0bb96147` (docstring lines, derived values and refs left out). Dispositions: **(a)** dismissible by the kit default; **(b)** kept non-dismissible on purpose (static, info or warning tone); **(c)** assigned to a later gap plan; **(d)** excluded with a reason.

| File:line | Surface | Disposition |
| --- | --- | --- |
| `lib/admin/components/jobs/JobDetails.svelte:142` | StatusBanner alert error, abort failed | (a) |
| `lib/admin/components/jobs/JobDetails.svelte:193` | `WarningMessages` | (d) a job's standing state, not an action's outcome |
| `lib/admin/components/jobs/JobDetails.svelte:194` | `InfoMessages` | (d) a job's standing state, not an action's outcome |
| `lib/admin/components/dialog/AdminDialog.svelte:158` | StatusBanner alert error, every AdminDialog's refusal | (a), keyed per confirm attempt |
| `lib/admin/components/formActions/FormActions.svelte:114` | StatusBanner, the save status | (a); static dismissible copy with `statusLive={false}` |
| `lib/admin/components/formField/CheckboxGroup.svelte:123` | field error `role="alert"` | (d) a field's validation message, cleared when the field is fixed |
| `lib/admin/pendingTasks/components/BulkActionBar.svelte:99` | `aria-live` selection count | (d) a count, not a message |
| `lib/admin/pendingTasks/components/CreatePartyDialog.svelte:211` | StatusBanner live error, create refused | (a) |
| `lib/admin/pendingTasks/components/CreatePartyDialog.svelte:213,216` | assertive wrapper with a static warning, logo failed | (b) static |
| `lib/admin/pendingTasks/components/ResolveRequestDialog.svelte:158` | static warning, member limit | (b) static |
| `lib/admin/pendingTasks/components/ResolveRequestDialog.svelte:180` | alert error, parents failed to load | (a) |
| `lib/admin/pendingTasks/components/ResolveRequestDialog.svelte:192` | static warning, parent required | (b) static |
| `lib/admin/questions/components/QuestionForm.svelte:653` | static info, live-question note | (b) static |
| `lib/admin/questions/components/QuestionForm.svelte:668` | alert warning, the conflict banner (Reload question / Save question again) | (b) warning tone: passed UAT, behaviour kept |
| `lib/admin/questions/components/QuestionForm.svelte:682,691` | alert error, save refused | (a); placement above Save and per-save keying → 248-13 (FormActions `statusKey`) |
| `lib/admin/questions/components/QuestionForm.svelte:695` | `ErrorSummary` | (c) placement → 248-13; (d) dismissal: it lists what blocks the save and clears when the fields are fixed |
| `lib/admin/questions/components/TypeSettings.svelte:199` | static warning, ranking add refused | (b) static |
| `lib/admin/questions/components/ChoiceEditor.svelte:308` | sr-only assertive announcer | (d) screen-reader announcement of a reorder, never visible |
| `lib/admin/questions/components/CategoryForm.svelte:267` | alert warning, category conflict | (b) warning tone |
| `lib/admin/questions/components/CategoryForm.svelte:281` | alert error, write failed | (a); placement → 248-16 |
| `lib/admin/questions/components/CategoryForm.svelte:289` | `ErrorSummary` | (c) placement → 248-16; (d) dismissal as above |
| `lib/admin/questions/import/components/ExportDialog.svelte:200,207` | static info, images omitted / unserved locales | (b) static |
| `lib/admin/questions/import/components/ImportDialog.svelte:219` | alert error, check failed, with Check again inside | (a); dismissing also hides Check again |
| `lib/admin/questions/import/components/ImportDialog.svelte:227` | live info, checking | (b) info tone, a progress line |
| `lib/admin/questions/import/components/ImportDialog.svelte:236` | alert, commit refused (error) or stale (warning) | (a) when error, (b) when warning |
| `lib/admin/questions/import/components/ImportDialog.svelte:273` | live success, import done | (a) |
| `lib/admin/contestants/components/NominationsPanel.svelte:99` | static warning, nominations changed | (b) static |
| `lib/admin/contestants/components/NominationsPanel.svelte:107` | alert error, nominations failed to load | (a) |
| `lib/admin/contestants/components/EntityFieldsForm.svelte:110` | static warning, fields changed | (b) static |
| `lib/admin/contestants/components/CopyableValue.svelte:75` | live success/error, copied | (a), keyed per copy |
| `lib/admin/contestants/components/CopyLinkDialog.svelte:116` | alert error, link refused | (a) |
| `routes/admin/(protected)/jobs/+page.svelte:48` | alert error, abort all failed | (a) |
| `routes/admin/(protected)/pending-tasks/+page.svelte:441` | live error, action status | (a) |
| `routes/admin/(protected)/pending-tasks/+page.svelte:450` | `ActionResultReport` | (c) → 248-14 |
| `routes/admin/(protected)/pending-tasks/+page.svelte:523` | alert error, load failed | (a) |
| `routes/admin/(protected)/pending-tasks/+page.svelte:529` | `aria-live` total | (d) a count, not a message |
| `routes/admin/(protected)/question-info/+page.svelte:191` | alert error, questions failed to load | (a) |
| `routes/admin/(protected)/question-info/+page.svelte:245,251,257` | static warnings named by `aria-describedby` (no election / questions / operations) | (b) static |
| `routes/admin/(protected)/questions/[questionId=uuid]/+page.svelte:99` | live success, saved / created / reloaded | (a), keyed per action reply; placement above Save → 248-13 |
| `routes/admin/(protected)/questions/categories/[categoryId=uuid]/+page.svelte:41` | live success, category saved | (a), keyed per action reply; placement → 248-16 |
| `routes/admin/(protected)/questions/+page.svelte:816` | live success, list outcome | (a), keyed per status |
| `routes/admin/(protected)/questions/+page.svelte:823` | alert error, list action refused | (a), keyed per status |
| `routes/admin/(protected)/questions/+page.svelte:839` | sr-only reorder announcer | (d) screen-reader announcement, never visible |
| `routes/admin/(protected)/questions/+page.svelte:844` | alert error, list failed to load | (a) |
| `routes/admin/(protected)/questions/+page.svelte:850` | static info, reorder instructions | (b) static |
| `routes/admin/(protected)/questions/+page.svelte:1038` | alert warning, counts failed | (b) warning tone |
| `routes/admin/(protected)/questions/+page.svelte:1046` | `aria-live` total | (d) a count, not a message |
| `routes/admin/(protected)/contestants/[…]/[entityId=uuid]/+page.svelte:234` | live success/error, page status | (a), keyed per status |
| `routes/admin/(protected)/contestants/[…]/[entityId=uuid]/+page.svelte:242` | alert error, load failed | (a) |
| `routes/admin/(protected)/contestants/+page.svelte:214` | alert error, load failed | (a) |
| `routes/admin/(protected)/contestants/+page.svelte:220` | `aria-live` total | (d) a count, not a message |
| `routes/admin/(protected)/argument-condensation/+page.svelte:156` | alert error, questions failed to load | (a) |
| `routes/admin/+layout.svelte:62` | sign-out failure `Alert` | (d) the shared `Alert`, already closable |
| `routes/admin/login/+page.svelte:188` | `LiveErrorMessage` | (c) → 248-14 |

The (d) exclusions for 248-17's Human re-check: jobs' `WarningMessages` and `InfoMessages`, `ErrorSummary` dismissal, the sign-out `Alert`, field-level `CheckboxGroup` errors, the count lines and the screen-reader-only announcers.

## Needs native review

New `adminApp.kit` strings, `en` final; drafts in the other six:

| Key | en | fi | sv | da | et | fr | lb |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `statusBanner.dismiss` | Dismiss message | Sulje viesti | Stäng meddelandet | Luk beskeden | Sulge teade | Fermer le message | Message zoumaachen |
| `formActions.label` | Save actions | Tallennustoiminnot | Spara-åtgärder | Gem-handlinger | Salvestamise toimingud | Actions d'enregistrement | Späicheraktiounen |
| `formActions.unchanged` | No changes to save. | Ei tallennettavia muutoksia. | Inga ändringar att spara. | Ingen ændringer at gemme. | Salvestamiseks pole muudatusi. | Aucune modification à enregistrer. | Keng Ännerungen ze späicheren. |

## Runs and deltas

| Run | HEAD | Exit | Counts | Wall clock |
| --- | --- | --- | --- | --- |
| `tests/e2e-runs/248-09-green` | `a0bb96147` (last code commit) | 0 | 997/997, 123 projects, 0 failed, 0 flaky, 0 did not run | 72.7 min |

No red run: the plan adds no E2E test. `--project admin-access` covers every `admin-*` project and `perm-question-drafts`. Not void. Project pins against `248-full`: verdict OK, REMOVED empty, ADDED only 248-08's two `layout:` titles. Deltas: none from this plan (admin-access 19 = 17 + 248-08's +2; every other project +0). Added titles: none. See `evidence/248-09-e2e.md`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical functionality] Callers whose identical text recurs key their dismissal (T-248-18)**
- **Found during:** Task 1 (inventory)
- **Issue:** With the default key (`message`), a dismissed outcome hides the next identical one when the caller replaces it without clearing first: a second copy of the same link, a second save of the same question or category, an AdminDialog `onConfirm` that refuses synchronously with the same text, two list actions with the same outcome.
- **Fix:** `AdminDialog` keys its refusal banner by a confirm-attempt counter; `CopyableValue` by the copy result; the questions list and the contestant page by their status objects; the question editor and the category page by the action reply (`form`). One attribute each, no behaviour change before a dismissal.
- **Files modified:** `AdminDialog.svelte`, `CopyableValue.svelte`, four route pages
- **Commit:** `380629d09`

**2. [Rule 3 - Blocking] Save found by id, not a binding**
- **Found during:** Task 2
- **Issue:** The plan's `bind:` of the Save element is not possible: the shared `Button` exposes no element binding.
- **Fix:** Save always has an id (`submitId`, else `<$props.id()>-save`); `focusAfterDismiss` returns `document.getElementById` of it.
- **Commit:** `a0bb96147`

**3. Paraglide output recompiled for the unit suite**
- The first full unit run failed two `compiledMessages.test.ts` cases for the new key because the generated, git-ignored Paraglide output predated it. `yarn workspace @openvaa/frontend paraglide:compile` fixed it; no tracked change.

## Gates

- `yarn workspace @openvaa/frontend test:unit` after Task 1 (with the Paraglide recompile): 518 files passed, 1 skipped; every test green apart from the two stale-compile cases, which passed after the recompile
- Task 2 targeted: `npx vitest run` of `formActions`, `statusBanner`, `localeNames.test.ts` and `src/lib/i18n` (including `translations.test.ts`): 11 files, 4085 tests passed; `src/lib/admin` + `src/routes/admin` after Task 1: 103 files, 1541 tests passed
- `yarn workspace @openvaa/frontend test:unit` after Task 2 (after the E2E run): 520 files passed, 1 skipped; 14431 tests passed, 33 skipped
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings
- `yarn assert:admin-kit-markup`: 0 findings (183 files, the new ones included once staged)
- `yarn assert:comment-hygiene`, `assert:admin-literals`, `assert:i18n-catalog-namespaces`: 0 violations
- ESLint on every touched source file: clean
- `yarn workspace @openvaa/supabase typecheck` (Deno cache warmed): exit 0
- Staged-path guard: empty before every commit

## Open items for 248-17's Human re-check

- The (d) exclusions listed under the inventory.
- `ImportDialog`'s check-failed banner holds Check again; dismissing the banner hides the button too (the dialog's Cancel and re-opening still work).
- Load-failure alerts (`*-load-failed`, question info, argument condensation) are dismissible by the default, as the plan's "every success or error banner" says; the operator may prefer them static.
- The six draft locales of the three new strings.

## Known Stubs

None. `FormActions` and `localeNames` are not used by any page yet by design: 248-13, 248-14 and 248-16 adopt `FormActions`; 248-11 and 248-12 switch the language-name callers.

## Self-Check: PASSED

Files: the six new source files and `evidence/248-09-e2e.md` exist. Commits: `380629d09`, `a0bb96147`, `e74def420` are in the history.
