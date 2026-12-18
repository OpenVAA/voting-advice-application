# 248-07 — Full run `248-full`, verdict and milestone close readiness

## Run

| Field | Value |
|-------|-------|
| Run directory | `tests/e2e-runs/248-full` |
| Entry | `bash $P248/scripts/e2e-hold.sh 248-full` (complete suite, no `--project`; `yarn db:reset` inside the hold, applied versions `00001`…`00039`, `verdict=OK`, line in `248-applied-versions.txt`) |
| HEAD | `aa305de4a` (`tests/e2e-runs/248-full/head`: `aa305de4ac57…`); the last product-code commits are `a4152fb16` / `b8c060694`, everything after is planning or docs |
| Base | current base, no restack (D-01; operator ruling 2026-12-16) |
| Wrapper exit | 0 (hold exit 0) |
| Void | no (`summary.json` `void: null`, no `VOID-host-suspend.txt`) |
| Started / ended | 2026-12-16T21:54:49Z / 2026-12-16T23:19:42Z (shared-stack restore ok) |
| Wall clock | 84.0 min (3 workers, `E2E_SLOW_HOST=1`) |
| Counts | total 1152, passed 1152, failed 0, flaky 0, skipped 0, did not run 0 |
| Projects | 143 |
| Preflight | failures 0, successes 1 |

## Judgement against the committed expectation

- `counts.passed` 1152 = `Expected: 1152` (`248-07-expected.json`, committed in `aa305de4a` before the run).
- Every one of the 143 keys of `248-07-expected.json`: `byProject[p].passed` and `.total` equal it (0 mismatches, no extra project).
- `node $P248/scripts/project-pins.mjs tests/e2e-runs/248-full <all 143 projects> --baseline tests/e2e-runs/247-full`: exit 0, `verdict: OK`, **12 ADDED, 0 REMOVED**. The 12 added titles are exactly the union of the `Added titles:` of `248-01-e2e.md` (9) and `248-03-e2e.md` (3); 248-02 and 248-04 record none.
- `perm-closed-project`, whose targeted run 248-02 and 248-03 deferred to this run (its closure is the whole suite): **22/22 green**, equal to `247-full`.

### Projects whose count moved (vs `247-full`)

| Project | 247-full | 248-full | Expected | Delta | Source |
|---------|----------|----------|----------|-------|--------|
| `admin-a11y-scan` | 18 | 20 / 20 | 20 | +2 | 248-03 (pins against 248-03-green: equal) |
| `admin-questions` | 92 | 93 / 93 | 93 | +1 | 248-03 (pins against 248-03-green: equal) |
| `data-setup-perm-question-drafts` | — | 1 / 1 | 1 | +1 (new) | 248-01 (equal to 248-01-green) |
| `data-teardown-perm-question-drafts` | — | 1 / 1 | 1 | +1 (new) | 248-01 |
| `perm-question-drafts` | — | 7 / 7 | 7 | +7 (new) | 248-01 |
| every other project (138) | as 247-full | equal | equal | 0 | — |

Sum: 1140 + 12 = 1152.

### ADDED titles

- `specs/admin/admin-a11y-scan.spec.ts › locale: fi — no Admin page shows an English catalogue string`
- `specs/admin/admin-a11y-scan.spec.ts › locale: sv — no Admin page shows an English catalogue string`
- `specs/admin/admin-questions.spec.ts › the Admin App's question list › locale: in Finnish the question and category pages, the import preview, the export dialog and an unknown question's page show no English catalogue string`
- `setup/perm/perm-question-drafts.setup.ts › import perm-question-drafts dataset, turn its drafts, and store the candidate and admin sessions`
- `setup/perm/perm-question-drafts.teardown.ts › delete perm-question-drafts dataset`
- `specs/perm/perm-question-drafts.spec.ts › perm-question-drafts (voter, no session) › questions: the walk shows the published opinion questions and neither the draft nor the question in the draft category`
- `specs/perm/perm-question-drafts.spec.ts › perm-question-drafts (voter, no session) › results: the candidate's opinions hold the published questions only, and its info the published info question only`
- `specs/perm/perm-question-drafts.spec.ts › perm-question-drafts (candidate) › questions overview: lists the published opinion questions and neither the draft nor the question in the draft category`
- `specs/perm/perm-question-drafts.spec.ts › perm-question-drafts (candidate) › profile: asks the published info question and not the draft one`
- `specs/perm/perm-question-drafts.spec.ts › perm-question-drafts (admin) › voter preview: the voter app shows a project admin the same questions it shows a voter`
- `specs/perm/perm-question-drafts.spec.ts › perm-question-drafts (admin) › publish question: publishing the draft question shows it to a fresh voter, and unpublishing it hides it again`
- `specs/perm/perm-question-drafts.spec.ts › perm-question-drafts (admin) › publish category: publishing the draft category shows its question to a fresh voter, and unpublishing it hides it again`

### REMOVED titles

None.

**Verdict: GREEN.** Complete, not void, equal to `247-full` plus the phase's recorded deltas project for project and title for title.

## Requirements

- **CLOSE-01** — `admin-questions`, 93/93 here: category and question management, the editor and the CSV/JSON/XLSX round trips on owned `test-e2e-admin-questions-` rows (D-02). Stated openly: besides its owned rows, its reorder tests renumber the base categories' and questions' `sort_order` through the page, and its hooks restore every base value after each test and after the last, asserting each is back. SC1's "mutating only rows it owns" still holds: a display-order key is renumbered and restored, never content; no base row is created, deleted, published or edited; and the restore is asserted in this same green run. `perm-question-drafts`, 7/7 with its setup and teardown: a draft question, a question in a draft category and a draft info question never reach a voter or a candidate, each paired with a shown published sibling, and an Admin App publish/unpublish of a question and of a category reaches the anonymous voter (D-03).
- **CLOSE-02** — `apps/frontend/src/lib/i18n/tests/translations.test.ts` (key and placeholder parity in all seven locales, in `yarn test:unit` exit 0), `assert:admin-literals` inside `yarn lint:check` (exit 0, 203 files, 0 findings), the three `locale:` tests (fi, sv in `admin-a11y-scan`; fi in `admin-questions`) green here. Native review of the non-English text is the open human item (review sheets `review/fi`, `review/sv`; da/et/fr/lb by hand).
- **CLOSE-03** — 248-05 (`24d7a41c2`, `dc46fbb69`, docs site: Questions section, interchange format page, draft key, `admin_import_questions`, publishers' pointer) and 248-06 (`f34609d09`, `6abb164d3`: database, components and data skills, app-shared README); docs gates `yarn workspace @openvaa/docs check` and `validate:links` exit 0, `format:check` exit 0 (`248-07-gates.md`).
- **CLOSE-04** — `248-numbers.md` (numbers and v2.20 boundary re-checked against today's tips; no rebase after it, D-01) and this run, green.

## Decisions

- **D-01** no restack: operator ruling 2026-12-16; `248-07-gates.md` "no restack ordered"; baseline `247-full`.
- **D-02** `admin-questions` is CLOSE-01's management half: 93/93 here.
- **D-03** `perm-question-drafts` triad: 1 + 1 + 7 green here; 248-01-e2e.md red-then-green.
- **D-04** triad first in `PERM_CHAIN`: 248-01 (targeted run pulled only the anchor); the whole chain green here, `perm-closed-project` included.
- **D-05** two string layers: `assert:admin-literals` in `lint:check` (248-02) and `englishLeakScan` with three `locale:` tests (248-03), both green.
- **D-06** Admin English leaks fixed: 248-02 (eight `error()` messages from the catalogue, route tests) and 248-03 (tool banners); proven by the `locale:` tests and the guard.
- **D-07** front-page Jobs label: `379edff65`, recorded as the second exception in STATE.md § v2.20 ownership and in `248-numbers.md`; `invitation-landing` 8/8 here, equal to `247-full` (its `expectAdminHome` finds the admin home by that link name).
- **D-08** native review stays human: `248-HUMAN-UAT.md` items 1 and 2.
- **D-09** `checkImport`'s unused `refusals` removed: 248-04 (`b8c060694`), unit tests and `admin-questions` green.
- **D-10** docs and skills gap table written: 248-05, 248-06.
- **D-11** numbers and boundary re-checked, Branding event and multi-tenant collision recorded, nothing renumbered or removed: `248-numbers.md`, STATE.md § Coordination items.
- **D-12** every gate, then one full run judged against `247-full` plus the summed deltas: `248-07-gates.md`, this file.
- **D-13** environment: stack up, keys checked without printing, Deno cache warmed before the turbo gates, 3 workers (`248-07-gates.md`).
- **D-14** commits with explicit paths and the two trailers, pushed after each, no stash, no force-push: `a667efa48`, `aa305de4a` and this plan's final commit.

## Milestone close readiness

### Phase verification status

| Phase | Verification |
|-------|--------------|
| 240 | passed |
| 241 | passed (gap plan 241-11, re-verified 2026-12-13) |
| 242 | passed |
| 243 | passed |
| 244 | passed (stack legs closed by the orchestrator's re-run, 2026-12-13) |
| 245 | passed |
| 246 | human_needed (10/10 must-haves; the editor walk-through is human item 3 below) |
| 247 | human_needed (5/5 success criteria; long preview layout and the >512 KB production import are human items 4 and 5) |
| 248 | this plan closes execution; the verifier runs next |

### Full-run lineage

`240-full` 1028 → `restack-full` 1044 → `245-full` 1088 → `246-full` 1114 → `247-full` 1140 → **`248-full` 1152** (each green, not void, 0 flaky, 0 did not run).

### Open operator items

- Akita restack: not done (operator ruling 2026-12-16); if ordered later, a post-restack expectation and full run are owed.
- Merge order with `origin/feat/multi-tenant-foundations` (`dc5ec46f8`): collides on `00038`, `00039` and pgTAP `84`; recommendation v2.21 first, multi-tenant renumbers, and whoever merges second re-checks `unservedLocales: 'drop'` against `00042_per_project_locales`.
- Branding boundary event: v2.20's `0426f2985` added a Branding `NavItem` to admin-content's `AdminNav.svelte`; keep both items at merge.
- v2.20 front-page exceptions at rebase: Phase 240's factor-analysis removal (`bc53df3f1`) and 248-02's Jobs label (`379edff65`), plus 245's Questions card (`b112f359f`); v2.20's tip also adds a Branding button to the same file.
- Observation: `origin/feat/v2.18-contestant-production` carries `84e8eb8bd` (perm-question-drafts' election date by `SEED_ELECTION_DATE`), which arrives with that integration.

### Open human items (`248-HUMAN-UAT.md`, all pending)

1. Native review of the fi and sv review sheets (673 Admin drafts).
2. Native review of the da, et, fr and lb drafts.
3. Editor walk-through on an answered question (from 246).
4. Long import preview layout (from 247).
5. Request body above 512 KB on a production build (from 247).
6. One control look and the theme colours under v2.20 branding (from 241; after v2.20 merges).

For the orchestrator: STATE.md Last full run on record: 248-full (1152)
