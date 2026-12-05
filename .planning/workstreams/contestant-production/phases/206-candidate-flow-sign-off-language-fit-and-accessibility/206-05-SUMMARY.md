---
phase: 206-candidate-flow-sign-off-language-fit-and-accessibility
plan: 05
subsystem: i18n-tooling
tags: [i18n, translation-review, csv, I18N-10]
requires:
  - "apps/frontend/src/lib/i18n/utils/messageCatalog.ts (collectStrings, getPlaceholders, getHtmlTags, isVariantMessage)"
  - "apps/supabase/supabase/functions/_shared/mailTemplates.ts (the five *_MAIL_TEMPLATES constants, DEFAULT_APP_NAMES)"
provides:
  - "translation-review:export: one CSV (UTF-8 BOM, CRLF, RFC 4180) and JSON twin per locale (fi, sv), five sections, flow order, where shown, width limit, notes"
  - "translation-review:apply: text-only write-back with refusals; exit 0/1/2"
  - "keyUsage.buildKeyUsage: key -> screens, the Contestant App's import closure, button/tab/radio/h1 width kinds"
affects: [206-06, 206-11]
tech-stack:
  added: []
  patterns:
    - "review sheet + JSON twin: the twin holds the rows as exported, so an edit of `current` is told apart from a correction"
    - "staged write: every file's new content is staged and written only when no row was refused"
key-files:
  created:
    - apps/frontend/scripts/translation-review/csv.ts
    - apps/frontend/scripts/translation-review/csv.test.ts
    - apps/frontend/scripts/translation-review/keyUsage.ts
    - apps/frontend/scripts/translation-review/keyUsage.test.ts
    - apps/frontend/scripts/translation-review/reviewScope.ts
    - apps/frontend/scripts/translation-review/exportReviewSheets.ts
    - apps/frontend/scripts/translation-review/exportReviewSheets.test.ts
    - apps/frontend/scripts/translation-review/applyReviewSheets.ts
    - apps/frontend/scripts/translation-review/applyReviewSheets.test.ts
  modified:
    - apps/frontend/package.json
    - apps/frontend/tsconfig.json
decisions:
  - "206-05: CSV, not XLSX (no new dependency); a JSON twin beside each sheet holds the rows as exported"
  - "206-05: row id catalogue:<locale>/<file>#<key>[#<i>/<match key>] or mail:<CONSTANT>.<locale>.<part>"
  - "206-05: sections 1 Contestant App (flow order), 2 Mails, 3 Admin App drafts, 4 sv voter strings, 5 also used elsewhere; a row lands in the first section it qualifies for"
  - "206-05: the Contestant App's import closure also starts at routes/auth/confirm/**, the confirm page every mailed link opens"
  - "206-05: keys named only in comments, in lib/types/generated (the TranslationKey union) and in test files are not uses"
metrics:
  duration: "about 20 min"
  completed: 2026-12-05
  tasks: 3
  files: 11
---

# Phase 206 Plan 05: Translation review export and apply tooling Summary

The tooling for the native review. `translation-review:export --locale fi|sv --out <dir> [--shortened <md>] [--widths <json>]` writes `<locale>.csv` (UTF-8 with BOM, CRLF, RFC 4180 quoting) and `<locale>.json` (the twin). Each holds every in-scope string: its source, where the candidate sees it, its width limit and its notes, in five sections. `translation-review:apply --sheet <csv> [--twin <json>] [--same-as-en <ids>] [--approved-dir <dir>]` writes the reviewers' `corrected` column back as text only. One refusal cancels the whole write. Both are unit-tested in mkdtemp sandboxes. The real catalogues are only read, by the coverage test. Nothing under `apps/frontend/src` changed, so no E2E run is due.

## What was done

- **Task 1**: RED `9eb448b35`, GREEN `7a8e7a07c`.
  - `csv.ts` holds `writeCsv`, `readCsv` and `CannotDecideError`. The reader detects `,` or `;` from the header row. It decodes with `TextDecoder('utf-8', { fatal: true })`. Bytes that are not UTF-8 are refused with "save it again as "CSV UTF-8 (comma delimited)"".
  - `keyUsage.ts` holds `buildKeyUsage({ srcDir, messagesDir })`.
    - The namespace list is every top-level name of `messages/en/*.json`.
    - Keys are found in string literals and in template literals. A template literal is resolved by its static parts: `` `common.${type}.singular` `` is read as `common.<segment>.singular`.
    - Comments are blanked before the scan.
    - The import closure follows relative, `$lib`, `#lib`, `#layouts`, `#contestant` and `#types` imports, including barrel re-exports.
    - Each file maps to a screen: a route path with its groups stripped, `gate: <name>`, `component X (used on: …)` (at most 4, the candidate's screens first), `confirm page`, `every page (root layout)`, `error view` or `Admin App: …`.
    - Width kinds are `button`, `tab`, `radio` and `h1`.
- **Task 2**: RED `59cea4311`, GREEN `fa6f705cc`.
  - `reviewScope.ts` holds the scope constants.
  - `exportReviewSheets.ts` holds `buildReviewRows`, `exportReviewSheets`, `readDraftKeys` (`git show a79b22bff:…` against the tree), `parseShortened`, `parseWidths` and the CLI.
- **Task 3**: RED `992602209`, GREEN `bdf24c70a`.
  - `applyReviewSheets.ts` stages its writes. It sets a leaf through the parsed tree, a plural variant through its `match` entry. A mail sentence is replaced as a string literal; the literal must occur exactly once and lie inside its constant's locale entry. A `dynamic.appName` correction is mirrored into `DEFAULT_APP_NAMES`.
  - It checks that each touched file's key set is unchanged.
  - The CLI runs `prettier --write` on the touched files. It lists the applied rows that a `179.1-*-approved-strings.json` also holds.
  - The two `package.json` scripts and `tsconfig.json` coverage were added: `scripts/translation-review` in `include`, and `mailTemplates.ts` in `files`, since the scripts import it.

## Decisions (as the plan recorded them)

- **Format:** CSV, not XLSX, so no new dependency and no package-legitimacy audit. A JSON twin beside each sheet holds the rows as exported, so the apply step can tell a reviewer's edit of `current` from a correction.
- **Row id:** `catalogue:<locale>/<file>#<key>`, plus `#<index>/<match key>` for a plural variant (for example `#0/countPlural=one`). A mail row's id is `mail:<CONSTANT>.<locale>.<part>`.
- **Columns:** `section, id, key, en, current, where shown, width limit, note, corrected, reviewer comment`. The `section` column (`<n> <name>`) is extra: there are no heading rows, so every CSV row is a data row.
- **Sections and order:**
  1. Contestant App, in flow order: login, register, email sent, confirm page, set-password, terms of use, identity provider, home, nominations, profile, questions, preview, settings, then the rest.
  2. Mails, in source order.
  3. Admin App drafts.
  4. sv only: the 179.1 voter strings.
  5. Also used elsewhere / not seen in the candidate flow.

  Within a section, rows are ordered by key.
- **Read first:**
  - the five `{contestantAppName}` sentences and the three `dynamic.contestantAppName.*` names;
  - sv `common.login`;
  - `contestantApp.nominations.error.changed`;
  - the keys of the todo's 179/179.1/179.2 lists that exist today (65 of them);
  - every mail subject, and every sentence of the two notice mails;
  - the Admin App's `adminApp.contestants.history.*` and `adminApp.contestants.summary.*` labels.
- **Input formats:** `--shortened` and `--widths` are fixed exactly as the plan states them. Any other shape exits with 2. The `widthKind` values are exactly `button`, `tab`, `radio` and `h1`.

## Dry export counts (tree at `fa6f705cc`, `--shortened evidence/206-03-shortened.md` = none, no `--widths`)

| Section | fi | sv |
|---|---|---|
| 1 Contestant App | 609 | 609 |
| 2 Mails | 27 | 27 |
| 3 Admin App drafts | 344 | 344 |
| 4 Voters' app strings (sv) | 0 | 3 |
| 5 Also used elsewhere | 50 | 50 |
| **Total** | **1030** | **1033** |

Against RESEARCH's 931 (fi) and 938 (sv):

- **The in-scope files are unchanged.** `contestantApp.*` is 310, and the four shared files are 250 (section 1 has 200 of them, section 5 50). There are 27 mail sentences and 344 drafts. That makes 931.
- **The scope by use adds 99 rows (+99):** 98 keys of other catalogue files that the Contestant App's closure renders, and 1 `adminApp.login` key that the confirm page uses. The 98 are, by file:

  | File | Keys |
  |---|---|
  | `results` | 20 |
  | `questions` | 16 |
  | `privacy` | 12 |
  | `entityFilters` | 12 |
  | `error` | 11 |
  | `lang` | 7 |
  | `entityList` | 6 |
  | `feedback` | 5 |
  | `entityDetails` | 4 |
  | `entityCard` | 2 |
  | `help` | 1 |
  | `maintenance` | 1 |
  | `constituencies` | 1 |

  These are the D-71 "scope by use" rows the plan asked for.
- **sv has 3 more rows.** Section 4 holds only `feedback.error.emailSubject`, `privacy.analytics.title` and `privacy.cookies.content`. The other 179.1 keys are rendered by the Contestant App (the preview's `EntityDetails`/`EntityChildren`, the feedback modal and the video player), so they are already section-1 rows and are counted in the +99.
- **24 rows have no screen.** Their where-shown says "not found by the map". 5 of them are `contestantApp.questions.*` keys, which are likely dead.

## 179.1 sv key list reconciled with the todo

`VOTER_SV_KEYS` holds `components.video.mute`, `components.video.replay` and `components.video.unmute`, `entityFilters.numeric.maxLabel`, `feedback.error.emailSubject`, `feedback.send`, `privacy.analytics.title`, `privacy.cookies.content` and `results.alliance.numShown`. That is the plan's list plus `mute` and `replay`, which the todo lists among plan 87's sv values. `common.website` is da-only and is left out.

## Read-first keys from the todo not found in the catalogue

The todo names some keys that no longer exist, so they are not rows:

- `contestantApp.emailSent.*` (`intro.recoveryTo`, `intro.signInTo`, `resendIn`, `support`): moved to `common.account.emailSent.*`;
- `contestantApp.setPassword.why`, `contestantApp.home.emailPending`, `contestantApp.basicInfo.removeImage`/`removeLogo`, `contestantApp.register.identityProvider.intro.both`, `dynamic.contestantAppBasicInfo.identity.name.editable`, `common.organization` and `alreadyRegistered.pending` (a fragment).

The rest of the todo's backticked tokens are namespace names, not keys.

## Ancestor literal keys

Every `t('…')` literal of `routes/+layout.svelte`, `routes/+error.svelte` and `lib/layouts/main/**` that exists in the catalogue is a row. The real-catalogue test checks this for fi and sv. None was missing from the catalogue.

## RED outputs

- Task 1: `FAIL scripts/translation-review/csv.test.ts … Error: Cannot find module './csv.ts'`; `FAIL scripts/translation-review/keyUsage.test.ts … Error: Cannot find module './keyUsage.ts'`
- Task 2: `FAIL scripts/translation-review/exportReviewSheets.test.ts … Error: Cannot find module './exportReviewSheets.ts'`
- Task 3: `FAIL scripts/translation-review/applyReviewSheets.test.ts … Error: Cannot find module './applyReviewSheets.ts'`

## Checks

| Check | Result |
|---|---|
| `yarn workspace @openvaa/frontend vitest run scripts/translation-review` | 4 files, 36 tests passed, including the real-catalogue coverage test for fi and sv |
| `yarn workspace @openvaa/frontend check` (svelte-check, fail on warnings) | 0 errors, 0 warnings |
| `yarn workspace @openvaa/frontend test:unit` | 407 files passed, 1 skipped; 11574 tests passed, 33 skipped |
| `yarn assert:unit-coverage` | 0 violations |
| `yarn assert:comment-hygiene` | 0 violations |
| `yarn assert:declared-imports`, `yarn assert:declared-binaries` | 0 violations |
| eslint + prettier on `scripts/translation-review` | clean |
| `git diff --quiet cd333bd66 -- apps/frontend/messages …/_shared/mailTemplates.ts` | empty |
| `git diff --stat 9eb448b35~1 HEAD -- apps/frontend/src` | empty (no served change) |
| new `package.json` entries | 2, the two scripts |
| CLI smoke | export fi/sv exit 0; `--locale da` exit 2; apply with no corrections exit 0 and 0 files; unknown id exit 1; sheet without `corrected` exit 2 |
| `grep -c "CSV UTF-8" csv.ts` / `"fatal: true"` / `"not found by the map" keyUsage.ts` / `a79b22bff reviewScope.ts` | 2 / 1 / 1 / 1 |
| `grep -cE "'(da|et|fr|lb)'" exportReviewSheets.ts` | 0 |

## E2E

No run. The plan makes no served change: `apps/frontend/src` is untouched and the app does not import these scripts. The project test counts are unchanged at the reference of 1016 (phase deltas: `contestant-entry-phone` +39, `contestant-identity-provider` +4, against `209-full-2` at 973).

## Deviations from Plan

### Auto-fixed issues

**1. [Rule 3 - Blocking] `buildKeyUsage` takes `{ srcDir, messagesDir }`, not `{ srcDir, routesDir, supabaseSharedDir }`**
- The namespace list has to come from the en catalogue, so `messagesDir` is required. The routes directory is `srcDir/routes`. Mail rows come from the template constants, so the shared Edge Function directory is not needed.

**2. [Rule 2 - Correctness] Comments, the generated `TranslationKey` union and test files are not uses**
- Without this, `lib/types/generated/translationKey.ts` named every key, and `assertTranslationKey.ts`'s doc comment named `error.*`. Every key would then have looked used.

**3. [Rule 2 - Correctness] `routes/auth/confirm/**` is a root of the Contestant App's closure**
- D-71 names the confirm page among the screens the candidate flow shows, and RESEARCH's flow order includes it. Without this root, `authConfirm.*` would have been sorted into section 5. The root adds one `adminApp.login` key to section 1.

**4. [Rule 1 - Bug] The byte order mark is `String.fromCharCode(0xfeff)`**
- The first write left an invisible literal BOM character in `csv.ts`.

**5. [Rule 3 - Blocking] `mailTemplates.ts` is in `tsconfig.json` `files`**
- svelte-check refused the import otherwise ("not listed within the file list").

**6. CLI paths**
- Relative paths are resolved against `apps/frontend`. `yarn workspace` sets both `INIT_CWD` and the cwd to the workspace, so plan 06 should pass absolute paths. The header comments say so.

**7. TDD commits**
- Each task has a `test(206-05)` RED commit before its `feat(206-05)` commit.

## Operator decisions

None added.

## Notes for later plans

- **Plan 06:** run the export with absolute paths: `yarn workspace @openvaa/frontend translation-review:export --locale fi --out "$PWD/$P/206-review" --shortened "$PWD/$P/evidence/206-03-shortened.md" --widths "$PWD/$P/206-review/label-widths.json"`.
  - The counts at this tree are 1030 (fi) and 1033 (sv).
  - The `widthKind`s found on real screens include `button` (`common.login`, `feedback.send`), `tab` (`entityDetails.tabs.*`) and `h1` (`contestantApp.login.title`, the register titles).
  - The sheet's README should explain the `section` column, and that a "component X (used on: …)" cell lists at most four screens.
- **Plan 11:** run `yarn workspace @openvaa/frontend translation-review:apply --sheet <abs>/fi.csv --approved-dir <abs>/.planning/phases/179.1-review-fixes-access-database-rules-contestant-app`.
  - Exit 1 lists every refused row, and nothing is written.
  - After a clean apply, run `translations.test.ts`, `mailTemplates.test.ts` (in `@openvaa/supabase`) and `179.1-approved-strings.mjs` on the files the CLI names. For each "approved string changed" line, update that JSON.
  - A correction equal to English also needs its allowlist entry in `translations.test.ts` (`SAME_AS_BASE_LOCALE`).
- **Rows without a screen:** 24 rows have "not found by the map" as their where-shown. Fill them by hand before sending, or record them as dead keys. The apply step never removes a key.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: the nine files under apps/frontend/scripts/translation-review/; apps/frontend/package.json has both scripts (`grep -c` = 2); apps/frontend/tsconfig.json has `scripts/translation-review`
- FOUND commits: 9eb448b35, 7a8e7a07c, 59cea4311, fa6f705cc, 992602209, bdf24c70a
- `git status --porcelain -- apps packages tests`: empty
