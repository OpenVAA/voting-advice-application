# 248-17 gates and the full-run expectation

## Expectation (committed before the run)

Expected: 1169
Projects: 144

Generated from `tests/e2e-runs/248-full/summary.json` (1152 tests, 143 projects, HEAD `aa305de4a`) per project, plus:

| Source | Project | Delta |
| --- | --- | --- |
| 248-08 | `admin-access` | +2 |
| 248-11, 248-13, 248-15, 248-16 | `admin-questions` | +8 (+1, +3, +2, +2) |
| 248-14 | `admin-contestants` | +1 |
| 248-14 | `admin-nomination-review` | +1 |
| akita-ship-wip `42560169a..77965c408` (`2daf22ee3`, `978b66ef3`) | `cold-entry-dataroot` | +2 |
| akita-ship-wip (`028549bd6`, `daa0d80b3`) | `invitation-landing` | +3 |
| akita-ship-wip (`a60efe543`, `50a3f926f`): the identity-provider matrix describes run as their own project | `contestant-identity-provider` | -14 (48 -> 34) |
| same | `contestant-identity-provider-matrix` (new project) | +14 |

The gap plans' recorded deltas sum to +12 (1164 over 143 projects, as planned). The merge of akita-ship-wip `77965c408` (`983f3c0e4`) adds +5 tests and one project, and moves 14 titles between projects without changing them: 1169 over 144 projects.

Derivation of akita's part: `playwright test -c ./tests/playwright.config.ts ./tests --grep-invert @probe --list --reporter=json` at `bdb076175` lists 1169 tests over 144 projects; its `[project] file › title` set compared with `248-full`'s `results.json` gives 31 titles present only in the tree and 14 only in `248-full`. The 14 are the `contestant-identity-provider` titles listed again, unchanged, under `contestant-identity-provider-matrix`; the other 17 added are the 12 gap-plan titles (each as its `248-1x-e2e.md` records it) and akita's 5. Every project's listed count equals `248-gaps-expected.json`.

Titles in the tree and not in `248-full` (31):

```text
[admin-access] specs/admin/admin-access.spec.ts › the Admin App's layout › layout: the content column spans the page and only the title and the ingress keep a reading width
[admin-access] specs/admin/admin-access.spec.ts › the Admin App's layout › layout: the header and the page fill the window on the home, the questions list and the question info page, on a desktop and a phone
[admin-contestants] specs/admin/admin-contestants.spec.ts › the contestant page › contestant page: the fields' Save stays in view while the form is on screen, and its saved message above Save can be dismissed
[admin-nomination-review] specs/admin/admin-nomination-review.spec.ts › the Admin App's Pending tasks queue › pending tasks: the result report of an applied action can be dismissed, and focus moves to the queue
[admin-questions] specs/admin/admin-questions.spec.ts › the Admin App's question list › category: Save category waits for a change, and Cancel returns to the list without saving
[admin-questions] specs/admin/admin-questions.spec.ts › the Admin App's question list › editor: Cancel returns to the questions list without asking and writes nothing
[admin-questions] specs/admin/admin-questions.spec.ts › the Admin App's question list › editor: Save question waits for a change and says why, and a change enables it, on the editor and the new-question page
[admin-questions] specs/admin/admin-questions.spec.ts › the Admin App's question list › editor: language names are in the interface's language: Finnish and Swedish in English, suomi and ruotsi in Finnish
[admin-questions] specs/admin/admin-questions.spec.ts › the Admin App's question list › editor: the save row stays in view while the form is on screen, and the saved message above Save question can be dismissed
[admin-questions] specs/admin/admin-questions.spec.ts › the Admin App's question list › import and export › import: a long preview keeps Commit and Cancel in view and the dialog no taller than its content, on a desktop and a phone
[admin-questions] specs/admin/admin-questions.spec.ts › the Admin App's question list › import and export › import: the preview offers only Commit and Cancel, and Needs confirmation is marked with an icon and the error colour
[admin-questions] specs/admin/admin-questions.spec.ts › the Admin App's question list › reorder: the Save order row stays in view below a long list, and a refused save shows above Save order
[cold-entry-dataroot] specs/voter/cold-entry-dataroot.spec.ts › cold-entry-dataroot › a data request carrying an expired session leaves the server answering
[cold-entry-dataroot] specs/voter/cold-entry-dataroot.spec.ts › cold-entry-dataroot › the intro step list is shown once, with the same steps on a client-side entry as on a document load
[contestant-identity-provider-matrix] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › 320px wide › phone 320: the view a new party arrives at, with every locale of its names shown, does not overflow
[contestant-identity-provider-matrix] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › 390px wide › phone 390: the view a new party arrives at, with every locale of its names shown, does not overflow
[contestant-identity-provider-matrix] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › a party is chosen, identified, named in the default locale and given an address, and waits unconfirmed for an administrator @registration-identity-provider @organization-registration
[contestant-identity-provider-matrix] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › an identity that registered a candidate and gave an address comes back choosing a party, names it, and meets the profile selection with both @registration-identity-provider
[contestant-identity-provider-matrix] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › the identity provider's views in Finnish and Swedish, 320px wide › phone 320 in fi: the view a new party arrives at, with every locale of its names shown, does not overflow
[contestant-identity-provider-matrix] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › the identity provider's views in Finnish and Swedish, 320px wide › phone 320 in sv: the view a new party arrives at, with every locale of its names shown, does not overflow
[contestant-identity-provider-matrix] specs/contestant/contestant-identity-provider.spec.ts › what the type cookie and the matrix refuse › a mode switched off while the registration screen shows it is refused on Continue, in the class trying again cannot cure, with Return and no Try again @registration-identity-provider
[contestant-identity-provider-matrix] specs/contestant/contestant-identity-provider.spec.ts › what the type cookie and the matrix refuse › a type forged in the type cookie while the browser is at the provider is refused, and nothing is written for the identity @registration-identity-provider
[contestant-identity-provider-matrix] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-email-in-use
[contestant-identity-provider-matrix] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-email-in-use (dark)
[contestant-identity-provider-matrix] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-invalid
[contestant-identity-provider-matrix] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-invalid (dark)
[contestant-identity-provider-matrix] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-new-organization
[contestant-identity-provider-matrix] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-new-organization (dark)
[invitation-landing] specs/contestant/invitation-landing.spec.ts › a mailed link on the confirm page › a press of Continue before the page has hydrated posts nothing, and a press once it has signs in
[invitation-landing] specs/contestant/invitation-landing.spec.ts › a mailed link on the confirm page › in a browser without JavaScript › the page shows one Continue, and pressing it signs in
[invitation-landing] specs/contestant/invitation-landing.spec.ts › a mailed link on the confirm page › when the page scripts fail to load, Continue posts the form itself and signs in
```

Titles in `248-full` and not in the tree (14, all moved to `contestant-identity-provider-matrix`):

```text
[contestant-identity-provider] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › 320px wide › phone 320: the view a new party arrives at, with every locale of its names shown, does not overflow
[contestant-identity-provider] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › 390px wide › phone 390: the view a new party arrives at, with every locale of its names shown, does not overflow
[contestant-identity-provider] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › a party is chosen, identified, named in the default locale and given an address, and waits unconfirmed for an administrator @registration-identity-provider @organization-registration
[contestant-identity-provider] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › an identity that registered a candidate and gave an address comes back choosing a party, names it, and meets the profile selection with both @registration-identity-provider
[contestant-identity-provider] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › the identity provider's views in Finnish and Swedish, 320px wide › phone 320 in fi: the view a new party arrives at, with every locale of its names shown, does not overflow
[contestant-identity-provider] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › the identity provider's views in Finnish and Swedish, 320px wide › phone 320 in sv: the view a new party arrives at, with every locale of its names shown, does not overflow
[contestant-identity-provider] specs/contestant/contestant-identity-provider.spec.ts › what the type cookie and the matrix refuse › a mode switched off while the registration screen shows it is refused on Continue, in the class trying again cannot cure, with Return and no Try again @registration-identity-provider
[contestant-identity-provider] specs/contestant/contestant-identity-provider.spec.ts › what the type cookie and the matrix refuse › a type forged in the type cookie while the browser is at the provider is refused, and nothing is written for the identity @registration-identity-provider
[contestant-identity-provider] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-email-in-use
[contestant-identity-provider] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-email-in-use (dark)
[contestant-identity-provider] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-invalid
[contestant-identity-provider] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-invalid (dark)
[contestant-identity-provider] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-new-organization
[contestant-identity-provider] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-new-organization (dark)
```

## Tree gates

Run after the last code commit of this plan, `45aa933d3` (the two fixes the first full run called for, below). The coordinator's `8fcc40a50`, pushed afterwards, changes only `infra/modules/frontend-service/tests/frontend_service.tftest.hcl` (a Terraform test, run by `terraform test`, which no yarn gate reaches; the coordinator reports 48/48). The DB gates and the bundle ran at `8fcc40a50`.

yarn build exit=0
yarn lint:check exit=0
yarn workspace @openvaa/frontend check exit=0
yarn typecheck:tests exit=0
yarn test:unit exit=0
(cd apps/supabase/supabase/functions && yarn deno check .) exit=0
yarn format:check exit=1
yarn workspace @openvaa/docs check exit=0
yarn workspace @openvaa/docs validate:links exit=0
yarn assert:unit-coverage exit=0
yarn assert:i18n-catalog-namespaces exit=0
yarn assert:a11y-scan-wiring exit=0
yarn assert:admin-kit-markup exit=0
yarn assert:admin-literals exit=0
yarn assert:rpc-nullability exit=0
yarn assert:project-scoped-queries exit=0
yarn assert:comment-hygiene exit=0
yarn assert:no-candidate-app-names exit=0
yarn assert:e2e-coverage-tags exit=0
yarn assert:test-keys-scope exit=0
yarn assert:edge-env-defaults exit=0
yarn assert:declared-binaries exit=0
yarn assert:declared-imports exit=0
yarn assert:node-engine exit=0
yarn assert:env-pair-registry exit=0
yarn assert:env-names-current exit=0
yarn assert:migrations-frozen exit=0
yarn assert:adapter-casts exit=0
yarn assert:cookie-names exit=0
yarn assert:no-session-in-loads exit=0
yarn assert:grant-permission-enum exit=0
yarn assert:edge-function-env exit=0
yarn assert:auth-signup-closed exit=0
yarn assert:no-inline-iam-policies exit=0
yarn assert:hosted-settings-parity exit=0
yarn test:unit:infra exit=0

- `yarn test:unit` (which runs `assert:unit-coverage`, every workspace's unit tests, `test:unit:tests` and `test:unit:infra`): frontend 530 files passed, 1 skipped, 14578 tests passed, 33 skipped; supabase 1802; dev-seed 1412; app-shared 811; repo-gates 389 (+1 skipped); data 343; infra 1050; every other workspace green.
- `yarn lint:check` (turbo lint, `eslint tests`, `typecheck:tests`, `typecheck`, and its own chain of asserts) exit 0: only the pre-existing `ctx` unused-argument warnings in `@openvaa/dev-seed`.
- `yarn workspace @openvaa/frontend check`: 4620 files, 0 errors, 0 warnings.
- `yarn format:check` exit 1, pre-existing: its last step (`yarn workspace @openvaa/docs format:check`) flags only `apps/docs/src/routes/(content)/developers-guide/contributing/workflows/+page.md`, which is byte-identical to akita-ship-wip `77965c408` (`git diff --quiet 77965c408 HEAD -- <file>` exit 0); the root `prettier --check .` passes. Not fixed here (not this branch's file).
- `audit-skill-links.sh components`: the two citations this plan added resolve; 6 pre-existing dangling tokens remain (`.svelte.test.ts`, `.type.ts`, `read-excel-file/browser`, `write-excel-file/browser`, `.../questions/import/components/`, `taskState.known`).

## DB gates (one stack-lock hold, at `8fcc40a50`)

yarn db:reset exit=0
yarn workspace @openvaa/supabase test:db exit=0
yarn db:lint:sql exit=0
applied-gate 248-gaps last 00039 exit=0

- `test:db`: Files=92, Tests=4148, Result: PASS (unchanged; the gap closure adds no migration and no pgTAP).
- `db:lint:sql`: 0 error(s), 3 warning(s), the three known unindexed-FK advisories.
- `applied-gate`: applied 00001…00039 equal to the worktree's files, verdict ok (line in `248-applied-versions.txt`).

## Bundle (`248-gaps-measure.json`, production build at `8fcc40a50`)

| Measure | `248-07-measure.json` (old base, `a667efa48`) | 248-07's tree on the new base (`11b7aedf6`) | Now | Now minus `11b7aedf6` |
| --- | --- | --- | --- | --- |
| Voter JS closure raw / gzip | 2,290,386 / 669,986 (89 files) | 2,294,398 / 671,806 (89) | 2,297,102 / 673,084 (89) | +2,704 / +1,278 |
| Admin-only JS raw / gzip | 483,923 / 154,082 (51) | 483,927 / 154,111 (51) | 494,042 / 158,691 (53) | +10,115 / +4,580 |
| app.css raw / gzip | 186,496 / 30,574 | 187,275 / 30,656 | 187,483 / 30,695 | +208 / +39 |

`248-07-measure.json` was built on the old base (`42560169a`); the rebase onto `77965c408` brings akita's own voter changes (+4,012 raw between the first two columns), so the gap closure is measured against a build of 248-07's tree on the new base (`11b7aedf6`, a temporary worktree, removed). Of the voter +2,704: the message catalogue chunk (`t()` imports every message, the gap plans' new Admin keys in seven locales included) +2,017; the shared Svelte runtime chunk +532 (it now carries the `ResizeObserver` element-size binding that `ImportPreview`'s `bind:clientHeight`/`bind:offsetHeight` compile to; the same mechanism as Phase 241's +314); the rest +155. The gap plans changed no voter-closure source other than the catalogue and the type-only `translationKey.ts` (`git diff --name-only 11b7aedf6 HEAD -- apps/frontend/src packages`, admin and test files aside: `lib/testing/resizeObserver.ts`, a unit-test helper, and `translationKey.ts`).

`node $P248/scripts/voter-grep.mjs apps/frontend excel xl/worksheets sharedStrings spreadsheetml saxen questionInterchangeClear '#CLEAR' parseQuestionImport toBulkImportItems importQuestions read-excel-file write-excel-file admin-dialog-body formActions.unchanged`: no voter file for any marker except `formActions.unchanged`, the catalogue key, in the catalogue chunk (as every message is); `admin-dialog-body`, `spreadsheetml`, `#CLEAR` and `importQuestions` each in one admin-only file. No client file contains `bits-ui`.

## v2.20 boundary

`git diff --stat aa305de4a HEAD -- apps/frontend/src/lib/layouts/main/Header.svelte apps/frontend/src/lib/layouts/main/Layout.svelte 'apps/frontend/src/routes/admin/(protected)/+page.svelte' apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte 'apps/frontend/messages/*/adminApp.common.json' packages/app-shared/src/settings/` is empty: no v2.20-owned file changed since `248-full` (248-08's `Layout.svelte` fallback was not used). The staged-path guard printed nothing before every commit of this plan.

## Fixes the first full run called for

`248-gaps-full` (HEAD `65d716c40`, see `248-gaps-full-run.md`) failed four new admin-questions tests; 537 tests in dependent projects did not run.

| Commit | Kind | Root cause | Fix |
| --- | --- | --- | --- |
| `6ad1f6f67` | fix (app) | `.modal-box` carries a `translate`/`scale` transform, so it is the containing block of every absolutely positioned descendant. The import preview's screen-reader-only text (`sr-only` is `position: absolute`) deep in a long list escaped the clipping of the scrolling dialog body and rows region and made the box itself scroll (scrollHeight 18,142 against 646): the dialog had an empty scroll range below its actions | `relative` on `AdminDialog`'s body and on the import preview's rows region, so each clips what it holds |
| `8765e00ed`, `45aa933d3` | test | The Save-waits and category Cancel tests counted every POST; the page's Supabase RPC read (`get_caller_account_state`) and the analytics usage beacon (`/api/usage`) are POSTs that write nothing | count only requests submitting a form action: a POST to the application's origin carrying `x-sveltekit-action: true` |
| `8765e00ed` | test | The Needs confirmation heading test read `sections.acknowledge` as a varying (plural) message; it is a plain message with `{count}` | `fillMessage(messageOf(…))` |

Targeted runs (through the hold):

| Run | HEAD | Project | Exit | Counts | Note |
| --- | --- | --- | --- | --- | --- |
| `248-17-fix-admin-questions` | `425b18d05` | admin-questions | 1 | 102/103, 1 failed | the import tests green after `6ad1f6f67`; the category Cancel test now failed on `/api/usage` (fixed by `45aa933d3`). The test file was edited while this diagnostic run was in flight; it is superseded and not counted |
| `248-17-fix-admin-questions-2` | `45aa933d3` | admin-questions | 0 | 103/103 | green; not void |
| `248-17-fix-admin-access` | `45aa933d3` | admin-access | 130 | 278 passed, 0 failed, 727 not run | interrupted on purpose (SIGINT, stack restored): `--project admin-access` pulls 1007 tests through its dependencies, nearly the whole suite, so the complete full run was made instead. Not evidence |

## The fix the second full run called for

`248-gaps-full-2` (HEAD `7cb7ee490`) failed `admin-access` › `an authenticated admin: cold entry, reload, the gate, the endpoint, the payload, and a real job write` at its cold-entry visibility check (the Admin home's links appeared about 5.3 s after `goto`, past the 5 s default; root cause and trace in `248-gaps-full-run.md`). `3d47ac6e3` gives the cold-entry and reload checks `TIMEOUTS.slowPage`. It changes one spec file only; at it: `eslint -c tests/eslint.config.mjs` on the file exit 0, `prettier --check` exit 0, `yarn typecheck:tests` exit 0. Every other gate above is unaffected by a spec-only change. Its proof is `248-gaps-full-4`, 1169/1169.
