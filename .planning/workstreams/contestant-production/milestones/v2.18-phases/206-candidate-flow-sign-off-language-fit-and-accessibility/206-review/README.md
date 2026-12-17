# Translation review: Finnish and Swedish

Thank you for reviewing. This folder holds one sheet per language: `fi.csv` for the Finnish reviewer and `sv.csv` for the Swedish reviewer. It also holds screenshots of the screens where most of the text appears.

## What you are reviewing

The text a candidate or a party sees in the **Contestant App**, the app where candidates and parties sign in, register, fill in their profile and answers, and manage their nominations. The sheet covers:

- the Contestant App's own text, in the order a candidate meets it;
- the mails the app sends (subjects and sentences);
- draft text for the **Admin App**, the app the election organiser uses;
- in the Swedish sheet only, three strings of the voters' app that were left for a native reader.

## Sections, and where to stop if time is short

The `section` column tells you which part a row belongs to. Rows are sorted by section, and within the Contestant App in the order of the candidate's flow (login, register, email sent, confirm page, set password, terms of use, identity provider, home, nominations, profile, questions, preview, settings, then the rest).

| Section | fi rows | sv rows | What it is |
|---|---|---|---|
| 1 Contestant App | 609 | 609 | What a candidate sees, in flow order |
| 2 Mails | 27 | 27 | The mails the app sends |
| 3 Admin App drafts | 344 | 344 | Draft text for the organiser's app |
| 4 Voters' app strings (sv) | 0 | 3 | Swedish only: three strings of the voters' app |
| 5 Also used elsewhere | 50 | 50 | Text the candidate flow does not show, or that other parts of the application also use |
| **Total** | **1030** | **1033** | |

**If time is short, stop after sections 1 and 2.** Those are what candidates actually see and receive. Sections 3 to 5 can wait for a later round.

**Start with the rows whose `note` says "read first"** (121 in each sheet): app names, mail subjects and a few sentences we are least sure of. You can filter the `note` column for "read first".

## The columns

| Column | What it holds |
|---|---|
| `section` | The part of the sheet (see above) |
| `id` | The row's identifier. Do not change it |
| `key` | The name of the text in the code. Do not change it |
| `en` | The English source text |
| `current` | The Finnish or Swedish text in the application today. Do not edit this column: put your version in `corrected` |
| `where shown` | The screen or screens where the text appears. A cell like `component EmailEntry (used on: …)` names a part of a screen and lists **at most four** of the screens it is used on, the candidate's screens first; the part may appear on more |
| `width limit` | For buttons, tabs, radio options and page headings: how many characters one word can have before it no longer fits on a phone 320 px wide (for example "one word must fit about 20 characters"). The text wraps between words, so a longer sentence is fine; only a single long word is a problem. Tabs (the "Information / Opinions" switch of the preview) do not wrap: keep a tab's whole label short |
| `note` | "read first" on the rows to start with. A row noted "shortened to fit 320 px; was: …" was shortened to fit a phone screen and may be reworded within its width limit. (This round, no text was shortened, so no row carries that note.) |
| `corrected` | **Your column.** Your corrected text, only when the current text needs a change |
| `reviewer comment` | Your questions or remarks, for any row |

`where shown` says "not found by the map" on 24 rows (5 in section 1, 12 in section 3, 7 in section 5). We searched the code for them and found no place that shows them: they are very probably unused. **You may skip them.** They are listed at the end of this file.

## The rules

1. **Fill in only `corrected`** (and `reviewer comment` if you have a question). Do not edit any other column, and do not add, remove or reorder rows.
2. **Leave `corrected` empty when the text is fine.** An empty cell means "no change".
3. **Keep every `{placeholder}` and `<tag>` exactly as it is**: `{name}`, `{contestantAppName}`, `<strong>`, `</a>` and so on. You may move them within the sentence, but do not translate, rename, add or remove them. A placeholder is replaced by a value when the text is shown (a name, a number, a link).
4. **Use `reviewer comment`** for anything you are unsure of, or for a question about the context.
5. Some rows are **plural forms**: the `id` ends with something like `#0/minutes=1` (the text for exactly one minute) or `#0/minutes=*` (every other number). Each form is its own row; correct each one that needs it.
6. For a row with a `width limit`, try to keep each single word within the limit. If you cannot, write the best text anyway and say so in `reviewer comment`.

## Opening the sheet

The file is a CSV in UTF-8 (it starts with a byte order mark, so Excel recognises the encoding).

- **Excel:** open a blank workbook, then **Data → From Text/CSV**, choose the file, set **File origin** to **65001: Unicode (UTF-8)** and **Delimiter** to **Comma**, then **Load**. Opening the file with a double click usually works too; if the letters ä, ö and å look wrong, use the import instead.
- **Google Sheets:** **File → Import → Upload**, choose the file, then **Replace spreadsheet**, separator **Comma**.
- **LibreOffice / Numbers:** open the file, and choose UTF-8 and comma if asked.

Widen the `en`, `current` and `corrected` columns and turn on text wrapping to read long sentences.

## Returning the sheet

- **Excel:** **File → Save As**, file type **"CSV UTF-8 (comma delimited) (\*.csv)"**. Plain "CSV (comma delimited)" loses the letters ä, ö and å, so use the UTF-8 one. A semicolon as separator (as Excel uses in some regions) is also fine.
- **Google Sheets:** **File → Download → Comma-separated values (.csv)**.
- Keep the **same file name** (`fi.csv` or `sv.csv`) and send it back. Your corrections are then applied to the application by a script that changes text only and checks every placeholder and tag.

## Projects can override some text

A project running the application can set its own text for a few entries at run time (`translationOverrides`), for example its own app name (`dynamic.appName`) or the wording of a mail. Those project-specific texts are **not** in this sheet, and where a project sets one, it is shown instead of the corrected default. The defaults you correct here are what every project gets when it sets nothing.

## Screenshots

`shots/fi/` and `shots/sv/` hold the same screens in each language, on a phone. Screens 01 to 18 are 390 px wide (a common phone); 19 to 24, the nomination editor, are 320 px wide (the narrowest phone the application supports). Long pages are captured whole, so some images are tall. The names, questions and answers you see (`[qu-info-…]`, "Generic AA One", "[el-reg] Regional Election") are test data and are not part of the review; test questions have no Finnish or Swedish version and appear in English.

| File | Screen |
|---|---|
| `01-login.png` | The first screen of the Contestant App: sign in or register |
| `02-sign-in.png` | Sign in with email and password |
| `03-register-email-option.png` | Registration, with "register with my email address" chosen |
| `04-register-code-option.png` | Registration, with "register with a code" chosen |
| `05-code-address.png` | After a valid registration code: enter the address to register with |
| `06-used-code-sign-in.png` | After a code that is already used: sign in with the password |
| `07-email-sent.png` | "We sent you an email" |
| `08-forgot-password.png` | Forgot password |
| `09-identity-provider-error.png` | An error after signing in with a bank or identity provider |
| `10-set-password.png` | Choose a password (shown before any other page to a user without one) |
| `11-set-password-error.png` | The same, with the error of a password that does not meet the rules |
| `12-password-reset.png` | Set a new password after a reset link |
| `13-profile.png` | The candidate's profile (basic information) |
| `14-profile-translations.png` | The profile, with the translations of an answer opened |
| `15-questions-overview.png` | The list of the candidate's opinion questions |
| `16-question-longest-text.png` | One opinion question with its answer options |
| `17-preview.png` | The preview of the candidate's profile as voters will see it |
| `18-nominations.png` | The candidate's nominations |
| `19-editor-elections.png` | Nomination editor, step 1: choose the election |
| `20-editor-constituencies.png` | Nomination editor, step 2: choose the constituency |
| `21-editor-details.png` | Nomination editor, step 3: the nomination's details (list or party, number) |
| `22-editor-details-error.png` | The same, with an error shown |
| `23-editor-details-removed.png` | The same, with a nomination marked for removal |
| `24-editor-nominations.png` | The nominations view again, at 320 px, for the candidate of screens 19 to 23 |

## Where this sheet comes from

Exported on 2026-12-05 from commit `18be0dbeb` of branch `feat/v2.18-contestant-production` with `yarn workspace @openvaa/frontend translation-review:export --locale <fi|sv> --out <this folder> --shortened <phase evidence>/206-03-shortened.md --widths <this folder>/label-widths.json`. The width limits come from `label-widths.json`, the label boxes measured at 320 px wide (button 178 px, tab 120 px, radio option 208 px, page heading 280 px, divided by the average letter width of each one's font). `fi.json` and `sv.json` hold each sheet's rows as exported; the apply script compares your sheet with them, so do not send them back edited.

## The 24 rows not found on any screen

None of these keys is shown by any screen the code map reaches, and a text search of the application's code finds them only in comments or not at all. They are very probably unused; review them only if you have time.

| Section | Key |
|---|---|
| 1 | `contestantApp.questions.answerSaveError` |
| 1 | `contestantApp.questions.error.answerNotFound` |
| 1 | `contestantApp.questions.error.invalidAnswer` |
| 1 | `contestantApp.questions.error.questionNotFound` |
| 1 | `contestantApp.questions.notAnswered` |
| 3 | `adminApp.contestants.actions.edit` |
| 3 | `adminApp.contestants.actions.hide` |
| 3 | `adminApp.contestants.actions.removeImage` |
| 3 | `adminApp.contestants.dialogs.changeAddress.title` |
| 3 | `adminApp.contestants.dialogs.createInvitation.title` |
| 3 | `adminApp.contestants.dialogs.replaceInvitation.title` |
| 3 | `adminApp.contestants.fields.externalId` |
| 3 | `adminApp.contestants.nomination.none` |
| 3 | `adminApp.contestants.page.notFound` |
| 3 | `adminApp.contestants.summary.title` |
| 3 | `adminApp.pendingTasks.filters.label` |
| 3 | `adminApp.pendingTasks.search.submit` |
| 5 | `common.emailPlaceholder` |
| 5 | `common.info` |
| 5 | `common.nomination` |
| 5 | `common.unaffiliated` |
| 5 | `common.website` |
| 5 | `components.passwordInput.password` |
| 5 | `components.passwordInput.placeholder` |
