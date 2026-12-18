---
phase: 248-question-management-end-to-end-sign-off-and-docs
plan: 12
subsystem: admin-i18n
tags: [admin-app, i18n, locale-names, language-features, contestants, e2e, uat-gap, close-01]
requires: [248-09, 248-11]
provides:
  - "LanguageSelector (question info, argument condensation) names each target language in the UI locale through localeName"
  - "AccountSummary names the account's preferred language in the UI locale, a dash when none"
  - "The contestant page's shared lang.* profile-field labels recorded as an operator exception"
affects: [248-17]
tech-stack:
  added: []
  patterns:
    - "No Admin code reads staticSettings.supportedLocales[].name outside lib/admin/utils/localeNames.ts"
key-files:
  created:
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/evidence/248-12-e2e.md
  modified:
    - apps/frontend/src/lib/admin/components/languageFeatures/LanguageSelector.svelte
    - apps/frontend/src/lib/admin/components/languageFeatures/LanguageSelector.svelte.test.ts
    - apps/frontend/src/lib/admin/contestants/components/AccountSummary.svelte
    - apps/frontend/src/lib/admin/contestants/components/AccountSummary.svelte.test.ts
decisions:
  - "The contestant page's multilingual profile fields keep the shared lang.* endonym labels (MultilingualTextPart, MultipleTextPart via Input and EntityProfileFields serve the Contestant App too); closing it needs a localeLabels prop or a change to the catalogue's meaning, recorded for the operator"
metrics:
  duration: "about 1 h 40 min (one targeted run of 75.5 min)"
  completed: 2026-12-17
  tasks: 2
  files: 5
---

# Phase 248 Plan 12: Language selector and account language in the UI language Summary

The target-language select of question info and argument condensation, and the preferred language on a contestant's account summary, now name languages in the interface's language through 248-09's `localeName`: Finnish in English, suomi in Finnish, instead of the `lang.*` endonyms or `supportedLocales[].name`. With 248-11 this closes UAT gap 7 for every Admin-owned language name; the one shared place left on the endonyms is recorded for the operator.

## What was done

- **Task 1** (`a9c1295bd`): `LanguageSelector` renders `localeName(l, ctx.locale)` for each option (values unchanged; the `assertTranslationKey` import went with the `lang.*` lookup). `AccountSummary`'s `languageName` is `localeName(account.preferred_locale, ctx.locale)` when the account has a language, else `'–'`; its docstring says the name is in the interface's language, and the `staticSettings` import is gone. Unit tests red first (4 failing: two LanguageSelector, two AccountSummary), then green: the selector's mocked context locale became switchable (`vi.hoisted`), its option expectations come from `Intl.DisplayNames`, and a new case reads `Finnish` in `en` and `suomi` in `fi` with value `fi` in both; AccountSummary's email-account case derives its expectation, and a new case reads `Swedish` in `en` and `ruotsi` in `fi`.
- **Task 2** (`f9ded45ec`): neither admin spec asserts an account's language or the selector's option text (`admin-a11y-scan` selects by index), so no spec was edited. One targeted green run, the exception and the pins in `evidence/248-12-e2e.md`.

## Runs and deltas

| Run | HEAD | Exit | Counts | Wall clock |
| --- | --- | --- | --- | --- |
| `tests/e2e-runs/248-12-green` | `a9c1295bd` (last code commit) | 0 | 998/998, 123 projects, 0 failed, 0 flaky, 0 did not run | 75.5 min |

Not void; applied versions `verdict=OK`. `--project admin-access` covers `admin-a11y-scan`, `admin-access`, `admin-contestants`, `admin-nomination-review` (the plan's four), the other admin projects and `perm-question-drafts`. Both components are used only under `routes/admin`, so no voter or contestant project needed a run. Project pins against `248-full`: exit 0, REMOVED empty, ADDED = 248-08's two `layout:` titles and 248-11's one. Deltas: none; added titles: none. Cumulative gap-plan deltas: admin-access +2, admin-questions +1; full-suite expectation 1155.

## Deviations from Plan

None in the code. The orchestrator asked for STATE.md and ROADMAP.md to be updated by hand, which the plan's execution rules forbade; the orchestrator's instruction was followed (CLOSE-01 not marked complete).

## Gates

- `npx vitest run src/lib/admin src/routes/admin`: 105 files, 1565 tests passed
- `yarn workspace @openvaa/frontend test:unit`: 520 files passed, 1 skipped; 14436 tests passed, 33 skipped
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings
- Prettier and ESLint on every touched file: clean (one `func-style` finding in the new test fixed before commit)
- `yarn assert:comment-hygiene`, `assert:admin-literals`, `assert:admin-kit-markup`: exit 0, 0 findings
- No `supportedLocales[].name` read under `lib/admin` or `routes/admin` outside `localeNames.ts`
- Staged-path guard: empty before both commits; no v2.20-owned file changed

## Open items for 248-17's Human re-check

- **Exception:** the Admin App's contestant page labels its multilingual profile fields with the shared `lang.*` endonyms (Suomi, Svenska, English) in every UI locale, because `MultilingualTextPart` / `MultipleTextPart` (via `Input` and `EntityProfileFields`) serve the Contestant App too. Closing it needs a `localeLabels` prop threaded from the Admin caller or a change to the `lang.*` catalogue's meaning; operator to decide whether that is wanted.
- Look at question info and argument condensation in en and fi: the target-language select reads English/Finnish/Swedish and englanti/suomi/ruotsi.
- Look at a contestant's account summary in en and fi: the language reads e.g. Finnish / suomi (lower-case in Finnish, per ICU, as in 248-11).

## Known Stubs

None.

## Threat Flags

None: language names are public text (T-248-27); the shared Input parts and `lang.*` catalogue were not edited (T-248-26).

## Self-Check: PASSED

Files: `evidence/248-12-e2e.md` and the four modified source files exist. Commits: `a9c1295bd`, `f9ded45ec` are in the history.
