# 248-17 phase-end full run: `248-gaps-full-4`

## Verdict

**Green.** `tests/e2e-runs/248-gaps-full-4`, HEAD `3d47ac6e3`, through `scripts/e2e-hold.sh` (applied versions `00001`…`00039` equal to the worktree's files, `verdict=OK`). Wrapper exit 0, not void (no `VOID-host-suspend.txt`), preflight 1 success and 0 failures, started 2026-12-18T00:09:41Z, ended 01:20:07Z, Playwright wall clock 69.5 min (3 workers, `E2E_SLOW_HOST=1`).

**1169 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run, over 144 projects.** Every project's `passed` and `total` equal `248-gaps-expected.json` (committed in `65d716c40`, before the first run): 0 mismatches, no extra project. Its `[project] file › title` set is byte-identical to the `--list` of the tree recorded in `248-gaps-gates.md`.

Count reconciliation: `248-full` 1152 (143 projects) + the gap plans' +12 (admin-access +2, admin-questions +8, admin-contestants +1, admin-nomination-review +1) + akita-ship-wip's +5 since the old base (cold-entry-dataroot +2, invitation-landing +3) = **1169**; akita's split of the identity-provider spec moves 14 unchanged titles from `contestant-identity-provider` (48 -> 34) into the new project `contestant-identity-provider-matrix` (14), which is the 144th project.

## Projects whose count moved against `248-full`

| Project | 248-full | 248-gaps-full-4 | Delta |
| --- | --- | --- | --- |
| `admin-access` | 17 | 19/19 | +2 |
| `admin-contestants` | 47 | 48/48 | +1 |
| `admin-nomination-review` | 47 | 48/48 | +1 |
| `admin-questions` | 93 | 101/101 | +8 |
| `cold-entry-dataroot` | 3 | 5/5 | +2 |
| `contestant-identity-provider` | 48 | 34/34 | -14 |
| `contestant-identity-provider-matrix` | 0 | 14/14 | +14 |
| `invitation-landing` | 8 | 11/11 | +3 |

Every other project equals `248-full` in count and titles.

## Title pins against `248-full`

`node $P248/scripts/project-pins.mjs tests/e2e-runs/248-gaps-full-4 <every project but contestant-identity-provider> --baseline tests/e2e-runs/248-full`: exit 0, `verdict: OK`, REMOVED none, ADDED 31. With `contestant-identity-provider` included the script exits 1 on that project alone: its 14 REMOVED titles are exactly the 14 ADDED under `contestant-identity-provider-matrix`, file and title unchanged (akita `a60efe543`, `50a3f926f`). Compared without the project, the run removes **no** title of `248-full` and adds 17: the 12 gap-plan titles below (each as its `248-1x-e2e.md` records it) and akita's 5.

ADDED (31):

-   specs/admin/admin-access.spec.ts › the Admin App's layout › layout: the content column spans the page and only the title and the ingress keep a reading width
-   specs/admin/admin-access.spec.ts › the Admin App's layout › layout: the header and the page fill the window on the home, the questions list and the question info page, on a desktop and a phone
-   specs/admin/admin-contestants.spec.ts › the contestant page › contestant page: the fields' Save stays in view while the form is on screen, and its saved message above Save can be dismissed
-   specs/admin/admin-nomination-review.spec.ts › the Admin App's Pending tasks queue › pending tasks: the result report of an applied action can be dismissed, and focus moves to the queue
-   specs/admin/admin-questions.spec.ts › the Admin App's question list › category: Save category waits for a change, and Cancel returns to the list without saving
-   specs/admin/admin-questions.spec.ts › the Admin App's question list › editor: Cancel returns to the questions list without asking and writes nothing
-   specs/admin/admin-questions.spec.ts › the Admin App's question list › editor: Save question waits for a change and says why, and a change enables it, on the editor and the new-question page
-   specs/admin/admin-questions.spec.ts › the Admin App's question list › editor: language names are in the interface's language: Finnish and Swedish in English, suomi and ruotsi in Finnish
-   specs/admin/admin-questions.spec.ts › the Admin App's question list › editor: the save row stays in view while the form is on screen, and the saved message above Save question can be dismissed
-   specs/admin/admin-questions.spec.ts › the Admin App's question list › import and export › import: a long preview keeps Commit and Cancel in view and the dialog no taller than its content, on a desktop and a phone
-   specs/admin/admin-questions.spec.ts › the Admin App's question list › import and export › import: the preview offers only Commit and Cancel, and Needs confirmation is marked with an icon and the error colour
-   specs/admin/admin-questions.spec.ts › the Admin App's question list › reorder: the Save order row stays in view below a long list, and a refused save shows above Save order
-   specs/voter/cold-entry-dataroot.spec.ts › cold-entry-dataroot › a data request carrying an expired session leaves the server answering
-   specs/voter/cold-entry-dataroot.spec.ts › cold-entry-dataroot › the intro step list is shown once, with the same steps on a client-side entry as on a document load
-   specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › 320px wide › phone 320: the view a new party arrives at, with every locale of its names shown, does not overflow
-   specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › 390px wide › phone 390: the view a new party arrives at, with every locale of its names shown, does not overflow
-   specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › a party is chosen, identified, named in the default locale and given an address, and waits unconfirmed for an administrator @registration-identity-provider @organization-registration
-   specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › an identity that registered a candidate and gave an address comes back choosing a party, names it, and meets the profile selection with both @registration-identity-provider
-   specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › the identity provider's views in Finnish and Swedish, 320px wide › phone 320 in fi: the view a new party arrives at, with every locale of its names shown, does not overflow
-   specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › the identity provider's views in Finnish and Swedish, 320px wide › phone 320 in sv: the view a new party arrives at, with every locale of its names shown, does not overflow
-   specs/contestant/contestant-identity-provider.spec.ts › what the type cookie and the matrix refuse › a mode switched off while the registration screen shows it is refused on Continue, in the class trying again cannot cure, with Return and no Try again @registration-identity-provider
-   specs/contestant/contestant-identity-provider.spec.ts › what the type cookie and the matrix refuse › a type forged in the type cookie while the browser is at the provider is refused, and nothing is written for the identity @registration-identity-provider
-   utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-email-in-use
-   utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-email-in-use (dark)
-   utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-invalid
-   utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-invalid (dark)
-   utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-new-organization
-   utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-new-organization (dark)
-   specs/contestant/invitation-landing.spec.ts › a mailed link on the confirm page › a press of Continue before the page has hydrated posts nothing, and a press once it has signs in
-   specs/contestant/invitation-landing.spec.ts › a mailed link on the confirm page › in a browser without JavaScript › the page shows one Continue, and pressing it signs in
-   specs/contestant/invitation-landing.spec.ts › a mailed link on the confirm page › when the page scripts fail to load, Continue posts the form itself and signs in

## The runs of this plan

| Run | HEAD | Exit | Counts | Wall clock | Verdict |
| --- | --- | --- | --- | --- | --- |
| `248-gaps-full` | `65d716c40` | 1 | 628 passed, 4 failed, 537 did not run | 46.1 min | red: four new admin-questions tests (fixed, see `248-gaps-gates.md` § Fixes); the did-not-run tests are the projects after admin-questions in the dependency graph. Not void |
| `248-17-fix-admin-questions` | `425b18d05` | 1 | 102/103, 1 failed | — | diagnostic; superseded (the spec was edited while it ran). Not void |
| `248-17-fix-admin-questions-2` | `45aa933d3` | 0 | 103/103 | — | green, not void |
| `248-17-fix-admin-access` | `45aa933d3` | 130 | 278 passed, 0 failed, 727 not run | — | interrupted on purpose (its dependencies pull 1007 tests); no evidence |
| `248-gaps-full-2` | `7cb7ee490` | 1 | 1145 passed, 1 failed, 23 did not run | 79.3 min | red: `admin-access` › `an authenticated admin: cold entry, reload, …`; the 23 are `data-setup-perm-closed-project` and `perm-closed-project`, which depend on admin-access. Not void |
| `248-gaps-full-3` | `3d47ac6e3` | 143 | 546 of 1169 reported, 0 failed | — | cut off at 546/1169 by a container restart (SIGTERM, no summary); no evidence, neither pass nor fail |
| `248-gaps-full-4` | `3d47ac6e3` | 0 | 1169/1169 | 69.5 min | **green, not void** |

The `248-gaps-full-2` failure: the Admin home's server render is "Loading…", and its links appear only once a fresh browser context has loaded the client modules and the page data. Its trace shows ~460 module requests and the data requests at 5.1–5.3 s after `goto`, past the 5 s default expect budget (the test took 8.8 s in `248-full`, 5.9 s in `248-08-green`, 6.8 s here). Fix `3d47ac6e3`: the two cold-path checks (cold entry, reload) use `TIMEOUTS.slowPage` (10 s), the suite's budget for a cold deeplink. No code under `apps/` changed for it. A targeted `--project admin-access` run would pull 1007 tests through its dependencies, so the next complete full run was its proof.

## Gap map (UAT gaps of `248-HUMAN-UAT.md`)

| Gap | Plan | Commits | Proof in `248-gaps-full-4` |
| --- | --- | --- | --- |
| 1. Header and content fill the window | 248-08 | `3134b85ca`, `ce59ec8fc` | admin-access › `layout: the header and the page fill the window on the home, the questions list and the question info page, on a desktop and a phone` |
| 2. Content full width, prose capped | 248-08 | `65ca68bf8` | admin-access › `layout: the content column spans the page and only the title and the ingress keep a reading width` |
| 3. Save idle without changes | 248-13 (editor), 248-16 (category) | `d0e7b7323`, `70d0e9f6e` | admin-questions › `editor: Save question waits for a change and says why, …`; `category: Save category waits for a change, and Cancel returns to the list without saving` |
| 4. Cancel left of Save | 248-13, 248-16 | `d0e7b7323`, `c12789161`, `70d0e9f6e` | admin-questions › `editor: Cancel returns to the questions list without asking and writes nothing`; the category test above |
| 5. Sticky save row, reusable | 248-09 (`FormActions`), 248-13, 248-14, 248-16 | `d8bdc86bf`, `d0e7b7323`, `e5d39b0c3`, `c957edf7e`, `9c18efbc3` | admin-questions › `editor: the save row stays in view while the form is on screen, …`, `reorder: the Save order row stays in view below a long list, …`; admin-contestants › `contestant page: the fields' Save stays in view while the form is on screen, …`; `FormActions.svelte.test.ts` |
| 6. Messages above Save, dismissible everywhere | 248-09, 248-13, 248-14, 248-16 | `7988aa572`, `03f092ab9`, `d0e7b7323`, `e5d39b0c3`, `c957edf7e`, `70d0e9f6e` | the editor, contestant and reorder save-row tests above; admin-nomination-review › `pending tasks: the result report of an applied action can be dismissed, and focus moves to the queue`; `StatusBanner.svelte.test.ts` |
| 7. Language names in the UI locale | 248-09, 248-11, 248-12 | `d8bdc86bf`, `626ac4942`, `39774662e` | admin-questions › `editor: language names are in the interface's language: Finnish and Swedish in English, suomi and ruotsi in Finnish`; `localeNames.test.ts`, `LanguageSelector` and `AccountSummary` unit tests |
| 8. Import dialog no taller than its content, actions in view | 248-15, 248-17 | `d08d30c6b`, `6ad1f6f67` | admin-questions › `import: a long preview keeps Commit and Cancel in view and the dialog no taller than its content, on a desktop and a phone` |
| 9. No Choose another file | 248-15 | `b47aa82de` | admin-questions › `import: the preview offers only Commit and Cancel, and Needs confirmation is marked with an icon and the error colour` |
| 10. Needs confirmation icon and colour | 248-15 | `b47aa82de` | the same test |

Optional compose finding (248-10, `d56078f3b`): `docker-compose.dev.yml` defaults `PUBLIC_SUPABASE_URL` to `http://supabase.localhost:54321` with `extra_hosts: supabase.localhost:host-gateway`; proven by the `deploymentTemplates` unit test (green in `yarn test:unit`); no E2E project drives compose.

## v2.20 boundary

No v2.20-owned file changed since `248-full` (`git diff --stat aa305de4a HEAD` over `Header.svelte`, `Layout.svelte`, the Admin front page, `AdminNav.svelte`, `adminApp.common.json` and `packages/app-shared/src/settings/` is empty; 248-08's `Layout.svelte` fallback was not used).

## Human re-check

Open, not blocking execution. The operator re-runs, through `/gsd-verify-work 248 --ws=admin-content`:

- **UAT test 3, the question editor on an answered question.** Layout width (header and content column fill the window; only the title and ingress keep a reading width); Save question idle with "No changes to save" until a change, also on a fresh new-question page; Cancel left of Save, back to the list without asking and without saving; the save row sticking to the bottom of the window while the form is on screen (248-13 measured it 5.17 px above the window's bottom at 1280×600: look whether a gap shows under it); the error summary, the conflict banner and the saved message above Save, the saved message and errors dismissible (the saved message stays until dismissed or replaced, also while editing again); language names in en (Finnish, Swedish) and fi (suomi, ruotsi, lower-case per ICU); and the flows that passed before: the save confirmation, the conflict banner (Reload question / Save question again), the leave dialog and the browser's unload prompt. The error summary now sits in the sticky row at the bottom: confirm the placement on a phone.
- **UAT test 4, the long import preview,** in light and dark, at desktop and phone width: the dialog no taller than its content, Import changes and Cancel always in view, the rows region giving up height first (down to 10rem on a desktop; on a phone the dialog body then scrolls); no Choose another file (replacing the file means Cancel and reopening: confirm that is wanted); the Needs confirmation heading with its warning icon in the error colour; Commit's disabled reason now a line above Import changes; and the flows that passed before: section order, scrolling inside the dialog and the disabled reason.
- **Still open in `248-HUMAN-UAT.md`:** tests 1 and 2 (native review of the fi/sv sheets and of the da, et, fr and lb drafts) deferred by the operator, not blocking the milestone; test 6 (one control look and the theme colours under v2.20 branding) blocked until v2.20 merges; re-check the Needs confirmation `text-error` heading there too.

Operator decisions and deviations the gap plans recorded, each with its plan and the way to change it:

- **(a) Pages not on `AdminPage` (248-08).** The v2.20-owned Admin front page and the entry pages (login, forgot-password, password-reset, email-sent) keep their own layout; the entry pages their single narrow form. To change: wrap them in `AdminPage` (the front page only after v2.20 merges, since v2.20 owns it).
- **(b) Root cause of gap 1 (248-08).** `904babdd2` (2026-12-12; the plan named `2a8fd08df`, which 248-08 corrected) replaced the DaisyUI `.drawer` root (`width: 100%`) of `Layout.svelte` with a width-less flex root, which `app.html`'s `items-center` body column shrinks to its content. The Admin App now fills the window through a full-width wrapper in its own layout; the voter and Contestant Apps probably share the narrow layout on desktop. v2.20's `Layout.svelte` still has `.drawer`, so at the v2.20 merge the operator decides which Layout wins, whether the Admin wrapper stays, and whether the other two apps need the same width fix.
- **(c) Message surfaces left non-dismissible (248-09).** Jobs' `WarningMessages` and `InfoMessages` (a job's standing state), `ErrorSummary` (it lists what blocks the save and clears when the fields are fixed), field errors, counts, screen-reader announcers and the sign-out `Alert` (it has its own Close). Load-failure alerts are dismissible by the default; the operator may prefer them static. `ImportDialog`'s check-failed banner holds Check again, so dismissing it hides that button too (Cancel and reopening still work). To change: `dismissible={false}` on a `StatusBanner`, or a `StatusBanner` in place of the static surface.
- **(d) The contestant page's profile fields keep the shared `lang.*` endonym labels (248-12).** Suomi, Svenska, English in every UI locale, because `MultilingualTextPart`/`MultipleTextPart` (via `Input` and `EntityProfileFields`) serve the Contestant App too. To change: thread a `localeLabels` prop from the Admin caller through `EntityProfileFields` and `Input`, or change what the `lang.*` catalogue means.
- **(e) The error summary moved into the save row (248-13, and 248-16 for the category form).** It now sits in the sticky `FormActions` message area above Save, not above the form. To change: render `ErrorSummary` above the form instead of in `messages`.
- **(f) Idle Save on the new pages (248-13, 248-16).** Save question and Save category are idle with "No changes to save" on a fresh new-question and new-category page too, the operator's wording applied to both pages. To change: pass `submitDisabled` only in edit mode.
- **(g) No Cancel on the contestant fields form (248-14).** The page has several sections and a Back link. To change: give that `FormActions` a `cancelHref`.
- **(h) `text-error` for `text-destructive` (248-15).** The theme has no `destructive` colour; the Needs confirmation heading uses `text-error`. To change: add a `destructive` colour to the theme (v2.20's branding owns the theme).
- **(i) The compose default (248-10).** `docker-compose.dev.yml` defaults `PUBLIC_SUPABASE_URL` to `http://supabase.localhost:54321` and maps `supabase.localhost` to the host gateway. A browser or OS that does not resolve `*.localhost` to loopback needs `127.0.0.1 supabase.localhost` in its hosts file (documented in the deployment guide). Optional: re-run UAT check 5 with no `PUBLIC_SUPABASE_URL` set, ending with `docker builder prune -af`.

Further items the gap plans asked to look at: Generate in a sticky row on question info and argument condensation (248-14); the login error as a bordered banner with Dismiss message, on a phone (248-14); every Admin dialog's body now scrolls instead of the box, on a long form dialog on a phone (248-15); reorder mode's Save order without its check icon, Discard new order now left of Save order and below the list (248-16); native review of the new strings (248-09's three, 248-14's two argument-condensation reasons) in the six draft locales.

STATE.md Last full run on record: 248-gaps-full-4 (1169)
