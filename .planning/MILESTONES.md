# Milestones

## v2.27.1 Voter Tools — Opinions, Browsers and Screen Readers (Shipped: 2027-01-01)

**Workstream:** `voter-compare` (branch `claude/project-thread-si2b8h`, PR #1045, merged into `akita-ship-wip` as `c55400e95`)
**Phases completed:** 1 phase (345), 1 plan
**Requirements:** 7/7 satisfied (OPIN 3, BROW 2, SR 2)
**Milestone audit:** `tech_debt`, no gaps — `.planning/milestones/v2.27.1-MILESTONE-AUDIT.md`
**Milestone-close gate:** full E2E `tests/e2e-runs/v2271-full` **1503/1503** at `fed410f8b`, the merged head of the PR (exit 0, not void), and the visual project 8/8
**Archives:** `.planning/milestones/v2.27.1-ROADMAP.md`, `v2.27.1-REQUIREMENTS.md`, `v2.27.1-MILESTONE-AUDIT.md`, `v2.27.1-phases/`. No git tag: the operator decides tags

**Delivered:** A voter searches the questions of a candidate's or a party's opinions and orders them by disagreement or importance, and the voter tools are shown to work in Safari's engine, in Firefox and with VoiceOver.

**Key accomplishments:**

- **Opinions** — search and order, on the comparison's own menu and ordering.
- **Browsers** — the voter tools' specs in WebKit and Firefox, in one blocking CI job with the question video's.
- **VoiceOver** — three walks, passed on the operator's Mac. They found that a search's result was never spoken, which is fixed.
- **Voter data** — one list of what the Voter App keeps about its user in the browser and what clears it, beside the privacy code.

### Known Gaps

- **Not tried:** a real phone, NVDA, JAWS, right-to-left text.
- **Translations:** no native speaker is recorded as having read v2.27's new texts.

---

## v2.27 Voter App — Answering and Comparison (Shipped: 2026-12-31)

**Workstream:** `voter-compare` (branch `claude/project-thread-si2b8h`, PR #1041, merged into `akita-ship-wip` as `d19f3ddf8`)
**Phases completed:** 10 phases (330-339), 12 plans; 330 is spikes only and 336 was built from its context
**Requirements:** 29/29 satisfied (SET 3, EDIT 6, QUICK 5, SAVE 4, COMP 5, WIDE 3, BACK 3), and the operator's findings R10 to R30
**Milestone audit:** `tech_debt`, no gaps — `.planning/milestones/v2.27-MILESTONE-AUDIT.md`
**Milestone-close gate:** full E2E `tests/e2e-runs/v339-merged-full` **1499/1499** at `d19f3ddf8` (exit 0, not void), and the visual project 8/8 on the same commit
**Git range:** `e17a20d3b` → `d19f3ddf8` (2026-12-28 to 2026-12-31), 14 commits and the merge; 532 files changed outside `.planning/` (+18,230 / −2,158)
**Archives:** `.planning/milestones/v2.27-ROADMAP.md`, `v2.27-REQUIREMENTS.md`, `v2.27-MILESTONE-AUDIT.md`, `v2.27-phases/`. No git tag: the operator decides tags at merge

**Delivered:** A voter who has reached the results changes and adds answers wherever they are shown and sees the effect at once, bookmarks the parties and candidates that interest them, and compares those question by question. Seven settings, all on by default, switch the parts.

**Key accomplishments:**

- **Spikes (330)** — a test bed of the app's own components, twelve rounds with the operator, whose defaults are the design.
- **One question component (331)** — opinions, answer editor and comparison share it; answers, weights and pins are edited in an entity's details.
- **Editing in the results (332)** — a drawer with every answer, a search and the best matches on top; the list keeps its filters, length and place.
- **Bookmarks and comparison (333, 334, 339)** — one page that turns from list into comparison, ordered by category, importance, difference or distance; copied or mailed as text with a link to the app.
- **Selection and returning voter (335)** — the categories stay with the answers and follow the election, and a returning voter is told that saved answers are in use.
- **Two columns (336)** — from 900 px anything that opens in a drawer stands beside the page, on either side, in the whole app.
- **Review (337, 338)** — button icons placed by meaning, sliding cards, turning match scores, and all 76 findings of the pull request's review fixed.

### Known Gaps

- **An entity's opinions** have no search and no sort by disagreement; the todo `2026-11-28-entity-opinions-question-filtering` stays open for them.
- **Not tried:** Safari, Firefox, a screen reader, a real phone, right-to-left text.
- **Translations:** no native speaker is recorded as having read the new Danish, Estonian, French, Luxembourgish and Swedish texts.
- **Choices taken without asking** await the operator (`339-VERIFICATION.md`, `336-CONTEXT.md`).

---

## v2.23 Multi-Tenant Foundations (Shipped: 2026-12-23)

**Workstream:** `multi-tenant` (branch `feat/multi-tenant-foundations`, PR #960)
**Phases completed:** 17 phases (260-275, 270.1 inserted), 131 plans; 264 and 269 close with the Known Gaps below
**Requirements:** 54/59 satisfied; 5 open as Known Gaps
**Milestone audit:** `tech_debt` — `.planning/milestones/v2.23-MILESTONE-AUDIT.md`. Its first pass found two broken host-mode flows, fixed in Phase 275
**Milestone-close gate:** CI run 51303701576 on the tree of `7987581bf7` (without `.planning/`): 12 of 12 jobs, `e2e-tests` **1199/1199**, the consent-free run 7/7, the opt-in projects 51/51 (setup tests included). The run before it, 51289682939, was red on a test that pressed a key before the navigation's focus reset; fixed in the tests (`4b20025d73`)
**Git range:** `6cbb848b95` (2026-12-13) → `7987581bf7` (2026-12-23), then planning records only; 611 commits on top of `akita-ship-wip` `1fe3f8ec2f` up to there, no merges; 876 files changed outside `.planning/` (+76,670 / −4,453)
**Archives:** `.planning/milestones/v2.23-ROADMAP.md`, `v2.23-REQUIREMENTS.md`, `v2.23-MILESTONE-AUDIT.md`, `v2.23-phases/`. No git tag: the operator decides tags at merge

**Delivered:** One deployment can serve many projects at once, each on its own subdomain. The project is resolved per request, and settings, languages, mail and analytics belong to the project. A deployment with one project behaves as before and upgrades from v2.21 with no setting change. The multi-project interface itself is built downstream, through documented seams.

**Key accomplishments:**

- **Audits (260, 261)** — every configuration input classified, and the question of contestant users shared by several projects answered, with no implementation.
- **Data model and lifecycle (262)** — `project_domains`, one create-project RPC, a lifecycle status and a split bootstrap.
- **Project per request (265, 263)** — `single` and `host` modes; analytics events stamped with project and host on the server.
- **Authority (266)** — RPCs for the projects a user reaches, a project's people, revoking, a pending-task page across projects, and wider auditing.
- **Per-project settings and languages (267, 268, 269)** — prioritised settings, the admin contact and a locale subset per project; `StaticSettings` pruned.
- **Mail and Edge Functions (270)** — every served project from one deployment, with its own origin and sender.
- **Support tickets (270.1)** — an in-app form whose tickets admins work like pending tasks, with notices to admins who opted in and erasure after 180 days.
- **Downstream contract (271)** — Admin pages, navigation, messages and project selection added under `instance/` alone, guarded and proven by an in-repo fixture.
- **Sign-in across hosts (272, 275)** — one central bank-ID callback, admin recovery on the central host, a first grant claimed there, and acting as a contestant across hosts.
- **Proof (273, 274)** — two projects under concurrent requests with nothing crossing, seen failing against planted leaks; a local upgrade from v2.21.

### Known Gaps

- **STATIC-04, STATIC-05** (Phase 269): closed on 2026-12-24, when v2.20's BRAND-01/02 came into this branch's base.
- **INFRA-01, INFRA-02, INFRA-03** (Phase 264): the wildcard tenant zone is built and tested, and its hosted applies are pending (`264-HUMAN-UAT.md`).
- **Hosted checks:** bank-ID sign-in through the central callback, the hosted smoke and the load run (`272-HUMAN-UAT.md` 1 to 3); the v2.21 upgrade on staging (`274-HUMAN-UAT.md` 1); the log queries (`270-VERIFICATION.md`); a support notice on a hosted deployment and in a real mail client (`270.1-VERIFICATION.md`).
- **Translations:** no native speaker is recorded as having reviewed the Danish, Estonian, French, Luxembourgish or Swedish support texts.

Known deferred items at close: 27 (the workstream's STATE.md § Deferred Items). Known limits of Phase 275, host mode only, are in the audit.

---

## v2.21 Admin App — Component Harmonisation & Question Editing (Shipped: 2026-12-18)

**Workstream:** `admin-content` (branch `feat/admin-content-editing`, draft PR #959)
**Phases completed:** 9 phases (240-248), 90 plans (10 of them UAT gap closure), 238 tasks
**Requirements:** 36/36 satisfied (KIT 6, MODEL 6, MANAGE 6, EDIT 6, IO 8, CLOSE 4); EDIT-01..06 checked off at the close on 246-VERIFICATION.md's evidence
**Milestone audit:** `tech_debt`, no gaps — `.planning/milestones/v2.21-MILESTONE-AUDIT.md`
**Milestone-close gate:** full E2E `tests/e2e-runs/248-gaps-full-4` **1169/1169** in 144 projects at `3d47ac6e3` (exit 0, not void, 0 failed/flaky/skipped/did-not-run; `248-full`'s 1152 + 12 gap-plan tests + 5 from the rebased base), then the operator's `248-tooltip-full-2` **1169/1169** at `9ea36761f`, every project equal. `f9c701697` changes only whitespace in `Button.svelte`; the full frontend unit suite passed on it. Operator UAT re-check of tests 3 and 4 passed 2026-12-18
**Git range:** `70c978249` (milestone started, 2026-12-12) → the archive commit (2026-12-18), 602 commits before the audit on top of `akita-ship-wip` `77965c408` (one merge, the restack `983f3c0e4`); 493 files changed outside `.planning/` (+68,799 / −2,037), 468 of them under `apps/`, `packages/`, `tests/` and `infra/`
**Archives:** `.planning/milestones/v2.21-ROADMAP.md`, `v2.21-REQUIREMENTS.md`, `v2.21-MILESTONE-AUDIT.md`, `v2.21-phases/`. No git tag: the operator decides tags at merge

**Delivered:** An admin edits a project's questions and question categories in the Admin App, and moves them in and out in bulk as JSON, CSV or XLSX keyed by external ids, on Admin App components that share one consistent, accessible kit. Drafts hide a question, or a whole category, from voters, candidates and organization editors on every read path. Closes the questions-and-categories item of the "Admin UI, first update" todo (GitHub #158).

**Key accomplishments:**

- **Audit and kit (240, 241)** — every Admin control inventoried with its kit replacement; no external library adopted (the `bits-ui` question decided on measured evidence); the kit (`FormField`, `LocalizedField`, `ErrorSummary`, native-`<dialog>` `AdminDialog`/`ConfirmDialog` with type-to-confirm, `StatusBanner`, `EmptyState`, sorted and paginated `AdminTable`) on every existing Admin page, semantic colours only, a markup guard in `lint:check` and the `admin-a11y-scan` E2E project in light and dark; the AdminNav jobs label localised and the factor-analysis link gone.
- **Drafts and integrity (242, 243)** — a `draft` flag on questions and categories (default published), enforced by RLS and `get_questions` and refused on answer writes, proven by a pgTAP role matrix; the database refuses a cross-project category, a multiple-choice bounds tightening that breaks stored answers, and a stale save (OV007), and reports answer counts per question.
- **Interchange format (244)** — one versioned zod format in `@openvaa/app-shared` by external id, with a table form, a coded CSV reader, `bulk_import` election and constituency link keys, and dev-seed loading `.json` and `.csv` files.
- **Management and editor (245, 246)** — the question list grouped by category with five filters and answer counts; category create/edit/delete; reorder by keyboard and drag in one transaction (`admin_reorder_questions`, fractional order keys); publish with readiness refusals; delete with answer counts and type-to-confirm; an editor for every question type in every locale with stable choice ids, answer-aware confirmation, localised refusals, conflict reload and a leave guard; app-shared built as separate modules to keep admin code out of the voter bundle.
- **Import and export (247)** — JSON, CSV (per-choice label columns, formula neutralising, Nordic Excel) and lazy-loaded XLSX; a browser-built preview re-validated on the server, merge by external id, auto-created draft categories with the closest existing id, acknowledgement of answer-affecting changes, and one all-or-nothing `admin_import_questions` commit; `BODY_SIZE_LIMIT` 16M.
- **Sign-off (248)** — `perm-question-drafts` proves drafts never reach voters or candidates; an admin-literals guard and an fi/sv English-leak scan; docs-site Questions and interchange pages and the skills; then ten UAT gaps closed (full-width Admin shell and `AdminPage`, sticky `FormActions` with idle Save and its reason as a tooltip, dismissible `StatusBanner`s above Save, language names in the UI locale, an import dialog that keeps its actions in view).

**Known gaps:** none.

Known deferred items at close: 4, plus 5 acknowledged artifact-audit items (see the audit and the workstream STATE.md § Deferred Items):

- native translation review of fi/sv and da/et/fr/lb (UAT 1, 2), deferred by the operator;
- UAT 6, one control look and the kit's colours under v2.20 branding, blocked until v2.20 merges;
- 246 review WR-06, the oversized `adminQuestions.fixture.ts` page object;
- the open question on stored text in unserved locales, to re-check against per-project locales at the multi-tenant merge.

Open for the operator at merge: the order against v2.22 (PR #960); at the v2.20 merge, keeping v2.20's Branding NavItem beside the Questions item in `AdminNav.svelte` and deciding which `Layout.svelte` wins (and whether the voter and Contestant Apps need the same width fix); multi-tenant-foundations' collision on 00038, 00039 and pgTAP 84 (v2.21 first recommended).

---

## v2.22.2 Operator Rulings Follow-ups (Shipped: 2026-12-15)

**Workstream:** `test-speed-debt` (branch `feat/test-speed-and-debt`)
**Phases completed:** 1 phase (256), 5 plans, 13 tasks
**Requirements:** 6/6 success criteria satisfied (no REQUIREMENTS.md; the criteria are the roadmap's)
**Milestone audit:** `passed` — `.planning/milestones/v2.22.2-MILESTONE-AUDIT.md`
**Milestone-close gate:** full E2E `tests/e2e-runs/256-final` **1034/1034** in 139 projects at `cf5ea00d1` (exit 0, not void, no `--project`, 0 failed/flaky/skipped/did-not-run; test identities equal to `255-final`'s, summed deltas 0). Playwright 55.2 min, against 54.8 for `255-final`
**Git range:** `c94959804` (the operator's rulings recorded, 2026-12-15) → `ef415a4e7` (audit, 2026-12-15), 27 commits, no merges; 26 files changed outside `.planning/` (+4,601 / −70, of which 4,125 lines are the two vendored bundles), 21 of them under `apps/`, `packages/`, `tests/` and `infra/`
**Archives:** `.planning/milestones/v2.22.2-ROADMAP.md`, `v2.22.2-MILESTONE-AUDIT.md`, `v2.22.2-phases/` (no requirements archive)

**Delivered:** The operator's four rulings of 2026-12-15 are carried out. Three are implemented, and their todos are closed (`resolves_phase: 256`). The fourth, the embedding spike, gives the operator measured evidence to decide how the Voter App is embedded; its todo stays `needs_decision: yes`. `akita-ship-wip` was fast-forwarded to the green tip at the phase's close, by the operator's authorisation.

**Key accomplishments:**

- **inlang plugins vendored (256-01)** — `@inlang/plugin-message-format` 4.6.4 and `@inlang/plugin-m-function-matcher` 2.4.6 are tracked in `apps/frontend/i18n-plugins/`, byte-identical to jsDelivr. `PROVENANCE.json` records each bundle's URLs, size and SHA-256, and a guard test (red first) fails on any non-local, untracked or hash-mismatched module. The instance project rebases the local modules. ESLint, Prettier, the comment-hygiene guard and the planning-reference report exclude the bundles. The compile and build work with the CDN unreachable, byte-identical to the online compile, and Turbo hashes the bundles. No manifest or lock change.
- **`getLinkText` without `tldts` (256-02)** — links are labelled by a heuristic with eleven two-part suffixes and `punycode`. `InfoAnswer` imports it statically, so a link list is in the server-rendered HTML (SSR test red first). `tldts` left the frontend, and the client went from 910,815 to 799,129 B gzip, under the 808,080 B bar.
- **Demo election year (256-03)** — the default template's election `name` and `short_name` end with the year of `SEED_ELECTION_DATE` (2027), pinned in every locale the pipeline writes.
- **Embedding spike (256-04)** — full Chromium 158 was measured in a cross-site iframe harness, in default and third-party-cookie-blocked modes. The voter answers persist in the iframe, partitioned per embedding site, and the voter journey needs no cookie. The Lax session cookie is rejected in an iframe, so contestant sign-in fails there. A `frame-ancestors` allowlist admits a listed embedder and refuses others. Playwright disables storage partitioning by default, so the harness re-enabled it. Firefox and Safari are documented, not measured. The recommendation (an iframe on voter routes only) is advice.
- **Close (256-05)** — every gate was green at `cf5ea00d1`, and `256-final` was 1034/1034 with identities equal to `255-final`'s. Restack notes for v2.20, v2.21 and multi-tenant were added.

**Known gaps:** none. Owed instead:

- **Phase 251's CI-only proofs**, carried from v2.22. The branch still has no workflow runs.

Known deferred items at close: 14 (see the audit's `tech_debt`):

- the embedding decision (`needs_decision: yes`) and its sub-decisions;
- the Firefox and Safari measurement list, with Safari's 8-day revisit;
- the spike's open questions (locale cookie, auto-height and the voter's path out, a production-build run);
- the spike's harness and evidence, which are kept only in the session scratchpad;
- the slow compile of instance message overrides (about 4 min; pre-existing; no todo);
- the phase 256 restack hunks;
- four info notes (Playwright's partitioning switch, `short_name` in `en` only, no bundle exclusion in the skill hygiene report, `cdn.jsdelivr.net` possibly still in the cloud environment);
- the carried CI proofs, todos, restacks and checkout notes from v2.22 and v2.22.1.

---

## v2.22.1 Milestone Code Debt and Planning-Reference Sweep (Shipped: 2026-12-15)

**Workstream:** `test-speed-debt` (branch `feat/test-speed-and-debt`)
**Phases completed:** 2 phases (254-255), 23 plans, 56 tasks
**Requirements:** 8/8 success criteria satisfied (no REQUIREMENTS.md; the criteria are the roadmap's); phase 255's SC1 by the completeness standard of its CONTEXT D-35, with the residue classified
**Milestone audit:** `passed` — `.planning/milestones/v2.22.1-MILESTONE-AUDIT.md`
**Milestone-close gate:** full E2E `tests/e2e-runs/255-final` **1034/1034** in 139 projects at `e7033ba1a` (exit 0, not void, 0 failed/flaky/skipped/did-not-run; test identities equal to `254-final`'s and `253-final`'s, summed deltas 0). Playwright 54.8 min, against 60.9 for `254-final` and 60.4 for `253-final`
**Git range:** `01b252c07` (follow-up opened, 2026-12-14) → `6ca9521d8` (audit, 2026-12-15), 107 commits, no merges (the branch was rebased onto `akita-ship-wip` `cf200e601` before it opened); 219 files changed outside `.planning/` (+2,863 / −1,130), 196 of them under `apps/`, `packages/`, `tests/` and `infra/` (+2,094 / −1,115)
**Archives:** `.planning/milestones/v2.22.1-ROADMAP.md`, `v2.22.1-MILESTONE-AUDIT.md`, `v2.22.1-phases/` (no requirements archive)

**Delivered:** The tech debt and todos v2.22 deferred or filed are fixed or ruled with evidence, 13 todos are closed (11 by phase 254, 2 by phase 255), among them v2.22's SC6 override pair, and no comment under `apps/`, `packages/`, `tests/` or `infra/` cites planning beyond the bare `see phase N` form. `akita-ship-wip` was fast-forwarded to this branch's green tip after each phase, by the operator's authorisation.

**Key accomplishments:**

- **Slowdown ruled the host's (254)** — A-B-A `--project` runs of the head against the pre-slowdown tree were within 10 % of each other, so the 49 → 61 min full runs are the host's, not the tree's; the `voter-journey` category-intro red did not reproduce under five loaded cold-server runs, and its open questions went to a todo.
- **Code debt (254)** — WR-02: `supabaseHandle` awaits the session before `resolve`, so a late refresh lands on the response (unit and cold-entry E2E red first); a Paraglide empty-catalogue guard (`assertCompiledMessages`) fails the compile and the build instead of caching an index with no messages; dev-seed dates derive from `SEED_REF_DATE` (`SEED_ELECTION_DATE`), the constituency ids are semantic and `e2e/base` declares its external-id prefix with its emitted rows pinned byte-identical; `getLinkText` reads the registrable label through `tldts` and shows IDNs in Unicode, loaded dynamically to keep it out of the route closures; the ICU `TYPE` enum, the `svelte-eslint-parser` bump that removes the four `no-useless-assignment` disables, the task state built once (`taskStateWith`), the 253 review's info items, `lint-schema.mjs` naming its database, the `examples/` and `tools/` typecheck, and the CI step printing the functions log. The pre-commit hook now runs ESLint through `scripts/lint-staged-eslint.mjs`, which follows the workspaces' own lint scopes. Full E2E `254-final` 1034/1034.
- **Planning-reference sweep (255)** — 122 files' comments swept in six batches under one canonical pattern table, each batch proven comments-only (`comments-only.mjs`, 122/122 equal) and recorded in a replayable rewrite ledger (562 entries, `ledger.mjs verify` byte-identical) with a restack recipe for v2.20, v2.21 and multi-tenant (`255-10-SUMMARY.md` § Restack recipe; dry runs drift V 6, A 2, M 7 entries; the sweep causes 3 conflict hunks). Rule 3 lands as the report-only `yarn report:planning-refs`, at 0 findings. Full E2E `255-final` 1034/1034, 54.8 min.

**Known gaps:** none. Owed instead:

- **Phase 251's CI-only proofs**, carried from v2.22 — Yarn cache saved then restored on two consecutive `main.yaml` runs; the first consolidated `sql-lint` green inside 30 min; `e2e-visual` green under its 15-minute timeout with the `--no-restore` line; `yarn dedupe --check` and `validate:links --check` green on the first pull request. The branch still has no workflow runs.

Known deferred items at close: 14 (see the audit's `tech_debt`) — six open todos (the voter-journey reload operator questions and the inlang plugins without the CDN, both `needs_decision`; D1/D2 parallel perm projects, deferred until the multi-tenant milestone completes; rule 3 made enforcing after the three restacks; a comments-only mode for the hygiene report; four planning references found after the close), `voter-app-embeddable` kept pending by ruling, the CI-only proofs above, the pre-commit hook not installed in this checkout, the two `lint-schema.mjs` notes (unquoted `DB_URL` in `execSync`, 21 ESLint errors outside every lint scope), 139 tracked files outside every lint scope, the `pre-fix` wording in `verifyConfig.test.ts`, and the restack exposure with its skipped rebase rehearsal.

---

## v2.22 Faster Tests, CI Tooling and Low-Attention Debt (Shipped: 2026-12-14)

**Workstream:** `test-speed-debt` (branch `feat/test-speed-and-debt`)
**Phases completed:** 4 phases (250-253), 26 plans, 73 tasks
**Requirements:** 21/21 success criteria satisfied (no REQUIREMENTS.md; the criteria are the roadmap's); Phase 251's SC6 met by its recorded override
**Milestone audit:** `passed` — `.planning/milestones/v2.22-MILESTONE-AUDIT.md`
**Milestone-close gate:** full E2E `tests/e2e-runs/253-final` **1034/1034** at `bf51269ff` (exit 0, not void, 0 failed/flaky/skipped/did-not-run; title multiset equal to `253-rebased-ref`'s and to `252-final-2`'s plus invitation-landing +1; 1030 at `250-baseline`, 1029 after the first akita merge). Its wall clock was 60.4 min, as was `253-rebased-ref`'s (60.7), against 49.0 for `252-final-2`: the slowdown is unexplained and attributed to the host after the container restart, so this run does not itself show Phase 250's saving
**Git range:** `32da442f0` (workstream opened, 2026-12-13) → `422cfea04` (audit, 2026-12-14), 172 first-parent commits (170 plus the two `akita-ship-wip` merges `db7eefe31` and `19b74a062`); against the last merged base `cf200e601`, 192 files changed outside `.planning/` (+3,972 / −1,116), 173 of them under `apps/`, `packages/` and `tests/` (+3,395 / −686)
**Archives:** `.planning/milestones/v2.22-ROADMAP.md`, `v2.22-MILESTONE-AUDIT.md`, `v2.22-phases/` (no requirements archive)

**Delivered:** The full E2E run and the frontend unit suite are faster on this host, CI no longer repeats installs and Supabase starts it does not need, and 39 bug, tech-debt, CI-tooling and test todos that needed no operator decision are closed, each proven by an existing or slightly extended test. The branch holds the current `akita-ship-wip` by merge.

**Key accomplishments:**

- **E2E schedule measured, then cut (250)** — `e2e-timing.mjs` attributes a run's wall time by scheduling phase from a config-derived project graph (`250-MEASUREMENT.md`, every candidate with a disposition); the long single-worker projects queue longest first and the identity-provider spec runs its describes over three slots: full E2E 53.5 → 50.9 min wall on the same base (`250-baseline` → `250-final`, 1030/1030). The frontend Vitest suite splits into node and jsdom projects (−12.6 %); `env-posture.txt` records the workers actually used; the walk lands on a fixed election, one shared results-card step, a hydration wait instead of a sleep. Admin session reuse was measured at 16 s, under the 30 s gate, and reverted.
- **CI and tooling (251)** — every installing job on the shared yarn-install action, held by a test; `supabase-tests` and `supabase-types-drift` folded into `sql-lint`; only `.planning/` Markdown skips CI; `yarn dedupe --check` and `validate:links --check` in the lint job; eleven workspaces lint their whole tree and eight packages typecheck their specs (58 lint and 22 type errors fixed); Terraform roots found at any depth; `e2e-run.sh --no-restore` on the two CI runs that end in a stack stop; repository hygiene (`.bg-shell/`, `tsBuildInfoFile`, dead config). Full E2E `251-final` 1029/1029, 48.2 min.
- **Low-attention bug fixes (252)** — ten bug todos closed: dev-seed's blank `external_id`, unset `SUPABASE_URL` and multi-choice bounds; `account-access` naming an unset variable and checking SMTP before issuing; pgTAP audit counts scoped to their project; constituency `sort_order`; `Drawer` opening only when `isOpen`; a broken override logged at warn; the cold `/results` server crash on an expired session; the intro step list waiting for data; the confirm page's Continue disabled before hydration. Full E2E `252-final-2` 1033/1033, 49.0 min.
- **Tech debt, test hardening and close (253)** — the reach proof on the pathname, an exact required-badge assertion, the anon RLS guard scoped and error-checked, portraits only for the candidates a write wrote; `dataWriter` keeps the RPC's nullability, `closedReasonOf`, the elections-listing rule and the catalogue reader written once; the Edge Functions tree lint-clean and inside `lint:check`. The voter selectable-flags report did not reproduce. `akita-ship-wip` `cf200e601` merged (stack slots, VoiceOver opt-in) before the closing run.

**Known gaps:** none. Owed instead:

- **Phase 251's CI-only proofs** — two consecutive `main.yaml` runs showing the Yarn cache saved, then restored, in every installing job (SC1); the first green consolidated `sql-lint` run inside 30 min with no `supabase-tests` or `supabase-types-drift` job (SC2); `e2e-visual` green under its 15-minute timeout with `restore: skipped (--no-restore)`, the same for the consent-free run, and the next `deploy/staging` push carrying the line (SC3); the `yarn dedupe --check` and `validate:links --check` steps green on the first pull request, and a Markdown-only change outside `.planning/` starting a run (SC3, SC4).
- **Phase 251's SC6 override** — `2026-09-02-chain-d-n1-planning-reference-scan` (780 occurrences, re-measured) and `2026-08-29-153-pre-commit-eslint-red-on-mjs-and-apps-docs` (needs a decision) stay pending with dated reasons.

Known deferred items at close: 27 (see the audit's `tech_debt`) — the two parallelisation candidates of Phase 250, the CI-only proofs and SC6 override above, the todos deferred or split off for v2.20 and v2.21 overlap, review WR-02 (a lost refresh-token write, needs a decision), the 253 review's info items, the unexplained 61-minute closing runs, and SUMMARY frontmatter gaps.

---

## v2.19 Preference-Order Question Type (Shipped: 2026-12-11)

**Workstream:** `preference-order` (branch `feat/preference-order-question`)
**Phases completed:** 6 phases (211-216), 17 plans, 54 tasks
**Requirements:** 24/25 satisfied; INPUT-05 partial by operator ruling (see "Known gaps" below)
**Milestone audit:** `tech_debt`, every item resolved but the operator-deferred INPUT-05 walk — `.planning/milestones/v2.19-MILESTONE-AUDIT.md`
**Milestone-close gate:** full E2E `tests/e2e-runs/v2.19-debt-full` **1027/1027** at `36e24477b` (exit 0, not void, 0 failed/flaky/skipped/did-not-run; 1018 → 1027 over the milestone) · Nyquist validation compliant for all six phases
**Git range:** `e194d50e7` (spike 041, 2026-12-09) → `31eb1c516` (2026-12-11), 178 commits; 173 files changed under `apps/`, `packages/` and `tests/` (+10,182 / −365)
**Archives:** `.planning/milestones/v2.19-ROADMAP.md`, `v2.19-REQUIREMENTS.md`, `v2.19-MILESTONE-AUDIT.md`, `v2.19-phases/`

**Delivered:** A question can ask for a ranking of its choices. Candidates answer it in the Contestant App, voters answer it in the question flow, it counts in matching when it is an opinion question, and voters see a candidate's ranking, and its comparison with their own, on the entity's page.

**Key accomplishments:**

- **Ranking answers in the shared packages (211)** — `PreferenceOrderQuestion` in `@openvaa/data` with optional `min`/`max` for partial rankings; one pairwise encoding helper in `@openvaa/core` that makes the distance the normalised Kendall tau (complete) or penalty-½ distance (partial) with no change to the matching package's distance, space or weight code; parties matched on a Borda-count ranking of their candidates'.
- **Database and bulk import (212)** — the `preferenceOrder` type, choice/bound and answer validation in the database (migrations 00026, and 00027 from the debt pass), each refusal pinned by pgTAP; `app-shared`, generated types, the provider and dev-seed know the type.
- **One accessible ranking input (213)** — `RankingInput` on an `OrderedSelection` class shared with the ordered multiple-choice input: pool, Move up/Move down, remove or Start over, pointer and touch drag, spoken announcements, focus that never falls to the body.
- **Both apps (214, 215)** — candidates answer, change and clear opinion and info rankings with open answers; voters' rankings move their results; entity pages and the preview show `RankingDisplay` and the captioned `RankingCompare` table.
- **End to end (216)** — ranking questions in the demo template and the base E2E dataset, journey coverage in both apps, four new axe scan entries in both themes, 29 strings × 7 locales, and the docs site, matching README and `data`/`matching` skills.

**Known gaps:**

- **INPUT-05** — "The ranking input passes the axe WCAG 2.1 AA scan and works with VoiceOver on desktop and touch; all its strings are localized" (Phase 216). Partial by operator ruling 2026-12-11 and left unticked: the axe and seven-locale halves are met; the VoiceOver (macOS, iOS) and touch walk of `216-VOICEOVER-WALK.md` is deferred to the pending todo `.planning/todos/pending/2026-12-11-automate-the-ranking-question-voiceover-and-touch-walk.md`, which automates it.

Known deferred items at close: 1 (see `.planning/workstreams/preference-order/STATE.md` Deferred Items) — the INPUT-05 walk above, surfacing in the pre-close audit as Phase 216's `human_needed` verification.

---

## v2.14 E2E Coverage Expansion + Svelte 5 Idiom Polish + svelte-check Zero (Shipped: 2026-08-12)

**Phases completed:** 19 phases (118-136), 101 plans
**Requirements:** 58/58 satisfied
**Milestone-close gate:** full E2E **134 passed / 0 failed / 0 did-not-run** (11.6 min, exit 0; fresh dev server + clean DB) · `yarn test:unit` exit 0, 21/21 tasks · visual regression 7/7 in-container across four consecutive clean runs and **proven to discriminate** · svelte-check 0/0 · `format:check` + `lint:check` clean
**Branch:** feat-gsd-roadmap. Phase numbering continued from v2.13 (last phase 117) → started at Phase 118 (no reset).
**Closeout type:** `override_closeout` — 2 phases verified `human_needed` rather than `passed` (see "Known overrides" below).

**Delivered:** Comprehensive Voter & Candidate E2E coverage across features × settings, the completed Svelte 5 runes idiom polish, `apps/frontend` svelte-check driven 151 → 0 with the CI gate flipped to absolute — and, in the final four phases, a sweep that turned the suite's remaining guards-in-costume into guards that actually discriminate.

**Key accomplishments:**

- **E2E coverage expansion (Phases 118-122, 130)** — audit-gated, fixtures-first build of the settings-permutation matrix (EPERM-01..11), flow coverage (EFLOW), the full Signicat/Idura OIDC bank-auth round-trip, and new-feature coverage. Suite grew to **134 tests**.
- **Svelte 5 idiom polish (Phases 123-124)** — `onMount`/`onDestroy` → `$effect`, reactive `let` → `$state`, an app-wide store ESLint guard, and post-runes visual verification.
- **svelte-check 151 → 0 (Phases 125-128, 132)** — tiered trivial → `supabaseDataProvider` (79 errors, 52% of baseline) → adapter layer + contexts → long tail; CI gate flipped from "≤151 baseline" to "0 absolute".
- **New-feature build (Phase 129)** — MultipleText, multi-choice categorical and number-scale question inputs; alliance render; `/nominations` fetch.
- **Defect closure + real guards (Phases 133-136)** — the milestone turned inward at the end: code-review gaps, three confirmed user-facing defects (a11y contrast gate, 7 raw i18n keys × 7 locales, boolean-`false`-reads-as-unanswered), Phase 134's recorded coverage limits converted into standing guards, then a full fake-guard sweep (20 findings, 11 blind).

**The through-line — an assertion that cannot fail is worse than no assertion.** Phases 134-136 required every guard to be observed FAILING against an injected regression before acceptance. That discipline repeatedly changed outcomes and caught what passing runs had hidden: a raw-i18n-key scanner that went **green on the exact defect it existed to catch** (its expected key set was derived from the runtime catalog, so deleting a key removed it from the scanner's expectations at the same instant the app began rendering it raw — fixed by a 3-source UNION derivation, 598 keys, floor 400); a perf budget that did not move at all (55 ms) under a regression that moved the re-pointed metric 441 → 6993 ms; eleven subset matchers asserting that a filter EXCLUDES things, which a no-op filter passed (17 vs 25 failures under an identical stub); a visual-regression project non-functional since v1.2 (baselines depicting a candidate the dataset never seeds, Mac-generated PNGs, `continue-on-error: true`); and a port-identity check satisfied by a foreign Vite dev server from an unrelated project, which caused two full runs to silently scan the wrong application.

**Known overrides at close:**

- **DEF-135-04** — an undiagnosed intermittent `EPERM-07` term-trigger failure (1 in 8 full-suite runs; the cold-start-Vite hypothesis was tested and DISPROVED). Closed under an **explicit written waiver** against CLAUDE.md's cardinal no-flaky rule, with four conditions attached: `.planning/v2.14-CARDINAL-RULE-WAIVER.md`. Not closed, not downgraded — recurrence promotes it to a blocking diagnosis. **→ DISCHARGED 2026-08-14 by v2.15 Phase 138**, unrenewed and with no successor waiver: a named root cause (SvelteKit commits the destination URL at `client.js:1759-1760` before swapping the DOM at `:1824`; the walk's settle released at the URL), a negative-control pair (pre-fix 5/5 failing, post-fix 0/5 under a character-identical adversary) and 16 consecutive full-suite runs on one pinned HEAD. See `.planning/v2.14-CARDINAL-RULE-WAIVER.md` § Discharged. The sentences preceding this one record what was true at v2.14 close and are unchanged.
- **Phase 134** `human_needed` — D-18 only: native-speaker review of six constructed non-English `selectExact` singulars. Operator-accepted; no automated check can assess grammaticality.
- **Phase 136** `human_needed` — REAL-03's first observed CI run of the `dev-seed-integration` job, not executable outside GitHub Actions. Wiring verified by construction and local simulation.

**Known gaps carried forward:** 4 queued to the next milestone (ROADMAP §Backlog) — the visual gate's page-height-proportional sensitivity floor (measured: the desktop baseline PASSED a regression the mobile one FAILED, from near-identical absolute damage); 5 packages still outside `test:unit` (18 test files run by no CI command; `matching` is core product logic); candidate-app axe + raw-i18n-key coverage; and the `fonts.googleapis.com` egress dependency inside the now-blocking visual gate. Plus ~48 standing-backlog todos.

---

## v2.13 Context-as-Class Migration (Shipped: 2026-06-13)

**Phases completed:** 12 phases (106-117), 35 plans, 50 tasks
**Requirements:** 15/15 v1 satisfied (CLASS-01..07, FLATTEN-01/02, RENAME-01/02, SWEEP-01/02/03, GATE-01)
**Milestone-close gate:** full E2E **95/95 to the 3× determinism standard** (fresh server, clean DB) + unit (frontend 766 + dev-seed 450) + typecheck (0 net-new over the 151 baseline) + lint — all green
**Branch:** feat-gsd-roadmap. Phase numbering continued from the superseded v2.12 (last phase 105) → started at Phase 106 (no reset).

**Delivered:** Every remaining Svelte 5 reactive context in `apps/frontend/src/lib/contexts/` is now an idiomatic class — completing the runes transition that v2.11 began and superseding v2.12's handle-idiom approach.

**Key accomplishments:**

- **Context-as-class conversion (CLASS-01..07, Phases 106-112)** — converted every remaining context to a Svelte 5 class lowest-blast-radius-first: Group F helpers (`PopupStore`/`VideoController`/`SettingsOverlay`/`persistedState`) → leaf contexts (`authContext`/`componentContext` + reconciled the 3 landed `darkMode`/`dataContext`/`filterContext` proofs) → app producers (`getRoute`/`survey`/`trackingService`/`popupStore`) → the `appContext` orchestrator (with the `{ ...ctx }` spread-of-context fix → explicit own-enumerable getter forwarding + Phase-102 `_poc*` removal) → the `voterContext`/`candidateContext`/`adminContext` orchestrators. Destructure-trap contract preserved; SSR-correct appSettings/appCustomization synchronous-init merge intact; v2.11 admin auth-forwarding fix preserved.
- **Handle flatten + de-duplication (FLATTEN-01/02, Phase 113)** — collapsed every `reactiveFoo`/`Foo` duplicate handle pair to a single reactive class field, removed the spike-017 `{ current, instance }` dataRoot split, and flattened ~189 consumer `.current` reads to bare class-field reads via an idempotent codemod; `appSettings`/`dataRoot`/`locale` are now bare reactive accessors. Grep gate: zero `reactive*` duplicate handles.
- **Store → State rename (RENAME-01/02, Phase 114)** — renamed all rune-native `*Store` symbols/files/types/tests to `*State` (`answerState`, `filterState`, `matchState`, `popupState`, `candidateUserDataState`, `question*`/`param`/`nomination` clusters, client admin `jobStores`→`jobStates`); the server `jobStore` + `cookieStore` test mock documented as intentional exclusions. Grep gate: zero rune-context `*Store` identifiers.
- **Straggler clearance (SWEEP-01/02/03, Phase 115)** — converted the last real `svelte/store` (`videoPreferences`) to a `$state` rune, removed the stray `$: console.info` Svelte-4 reactive statement, and widened the `svelte/store` ESLint guard from `lib/contexts/**`+`routes/**` to the whole `apps/frontend/src/**` tree.
- **dataRoot cold-entry reactivity fix (Phase 117)** — root-caused + fixed a real `$derived(ctx.dataRoot)` intermediate-alias staleness on direct-URL (cold) entry (Svelte 5 referential-equality downstream-skip over the identity-stable `#version`-bridge accessor): 12-site direct-read codemod, CLAUDE.md carve-out, new `cold-entry-dataroot` E2E project + negative control; validated by Spike 024 (4/4). This unblocked the full-E2E half of the gate.
- **Milestone-close green gate (GATE-01, Phase 116)** — full E2E 95/95 to the 3× determinism standard + unit + typecheck + lint green; recorded as `116-MILESTONE-CLOSE-ANCHOR.md`. Two environmental preconditions documented (clean DB + fresh server per run).

**Known deferred items at close:** 6 (see STATE.md "Deferred Items" → Acknowledged at v2.13 close) — 1 verified-done quick-task with an unflipped status flag + ~52 standing-backlog todos (incl. CAND-STORE-01, deferred to v2). The 2 🔴 audit items (debug `dataroot-stale-direct-nav` + Phase 113 verification gap) were **resolved** at close, not deferred.

---

## v2.12 Runes-Native Cleanup (⊘ SUPERSEDED: 2026-06-12)

**Status:** Superseded mid-flight by **v2.13 Context-as-Class Migration** — not shipped. Started 2026-06-08, halted 2026-06-09 (~25%: 1 of 4 phases complete).

**What happened:** Phase 102 (Handle-Idiom Spike) locked a get/set-accessor + plain-getter idiom for the 40 `{ readonly current }` context handles, and Phase 103 began the `.current` codemod. A follow-on spike line (017–023) + `CONTEXT-MEMBER-AUDIT.md` then proved the deeper move — **turn each context into a Svelte 5 class** — and LOCKED it 2026-06-12 (validated on 3 real production contexts, zero consumer churn, full green). The class field subsumes the handle idiom, so the Phase 103 codemod was abandoned and the migration restarted as v2.13. The still-valid Store→State rename (Phase 104) + straggler clearance + green gate (Phase 105) carried forward into v2.13.

**Phases:** 102 ✅ (spike, decision later superseded) · 103 ~ (1/2 plans, codemod authored but never applied) · 104 ⬜ → v2.13 · 105 ⬜ → v2.13. Full disposition: `milestones/v2.12-MILESTONE-AUDIT.md`. Artifacts: `milestones/v2.12-phases/`, `milestones/v2.12-ROADMAP.md`, `milestones/v2.12-REQUIREMENTS.md`.

---

## v2.11 Svelte 5 Runes Migration + View Transitions (Shipped: 2026-06-07)

**Phases completed:** 7 phases (95-101), 22 plans, 42 tasks

**Delivered:** Retired every remaining legacy `svelte/store` bridge in the frontend for idiomatic Svelte 5 runes (Domain A, 4 waves: contexts → bridges → consumer codemod → cleanup), shipped the View Transitions cross-fade + WCAG 2.1 AA navigation-a11y that closes the perceived "redraw on Q→Q" (Domain B, 2 waves), and re-enabled the 2 quarantined `perm-per-app-notifications` E2E tests. Milestone-close green gate: full E2E **84/0**, full unit green, a11y-smoke 10/10, 3× targeted determinism clean.

**Audit:** `tech_debt` — no blockers. **22/22 requirements satisfied + 18/18 cross-phase integration seams wired + 3/3 E2E flows complete.** tech_debt reflects close-out paperwork only — resolved before close (authored 101-VERIFICATION.md, flipped the stale NAVA11Y-03 traceability note, backfilled 4 SUMMARY frontmatter REQ-IDs, closed the elections-continue-stall debug record); carried (6/7 Nyquist VALIDATION draft flags — coverage proven by the green suite). Full audit: `milestones/v2.11-MILESTONE-AUDIT.md`.

**Timeline:** 4 days (2026-06-04 → 2026-06-07).

**Known deferred at close:** 11 non-blocker items acknowledged — 4 deferred-to-Phase-101 verification markers (closed by the green gate) + 1 Phase-99 UAT (0 pending scenarios) + 1 done-but-unflagged quick task + 5 counted backlog todos (~51 more standing). See STATE.md → Deferred Items; triage via `/gsd-review-backlog`.

**Key accomplishments:**

- new typed `export const load: LayoutLoad = async () => ({})` mirroring `results/[[electionTab]]/+layout.ts`'s const-form + return-`{}` shape, with the `// eslint-disable-next-line func-style` reason and a doc-comment noting data flows via `voterCtx` (load is a parity stub establishing the unified-layout pattern; no server guard). Ran `yarn build` so `.svelte-kit` regenerates `./$types` with the new `LayoutLoad`.
- Re-enabled the 2 quarantined perm-per-app-notifications cross-route isolation tests (the load-bearing one-line change of SUITE-01) and verified they pass 2/0; fixed two D-02 regressions surfaced during verification.
- Resolved the carried-in voter-detail-drawer color-contrast failure as a scan-timing false positive — axe was scanning mid drawer fly-in; the fix is a transition-settle wait, with NO theme change — and fixed an EntityList rune-migration crash that blocked the results render entirely.
- v2.11 milestone-close green gate PASSED — full E2E 84/0, full unit green, a11y-smoke 10/10, and a 3x targeted determinism pass — after fixing several rune-migration regressions and one test-fixture flake the gate surfaced.
- appContext's appSettings + appCustomization DB override now merges at `$state` init (SSR-correct, no post-hydration flash) and `mergeAppSettings` is a pure spread that no longer mutates the shared `staticSettings` module reference.
- Rune-native dataContext — dropped the internal `writable(dataRoot)` + `get(dataRootStore)` infinite-loop workaround, added a `current`/`instance` Pattern-2 handle split with `untrack()`, and kept a hand-rolled Readable bridge for the 23 un-migrated `$dataRoot` consumers.
- Introduced the shared rune-native `localStorageState<T>(key, default)` helper (versioned-payload core reusing `getItemFromStorage`/`saveItemToStorage`, no migration shim) and migrated BOTH the voter `answerStore` and the candidate `candidateUserDataStore` off the three-layer `$state → localStorageWritable → fromStore` bridge onto a single handle — zero `svelte/store` import at either callsite.
- popupStore migrated to the pure-rune queue-shaped Pattern-1 (`get current()` getter, zero `svelte/store` imports); the single `fromStore(popupQueue)` consumer in `routes/+layout.svelte` migrated to `popupQueue.current` and the `Readable<T>` surface dropped from the type.
- sessionStorageState rune helper + pure-rune survey/trackingService producers with the appContext seam owning their store-shaped bridges and exposing new reactiveAppSettings/reactiveLocale .current getters that unblock Plan B.
- voterContext is now a fully `svelte/store`-free rune-native factory and candidateContext is rune-native except the one tolerated `fromStore(getRoute)` bridge — both compose Tier-1 via `getAppContext()`'s `reactiveAppSettings.current`/`reactiveLocale.current` getters, with `firstQuestionId` + candidate preregistration ids on the rune-native `sessionStorageState`/`localStorageState` helpers; all 18+/30+ reactive accessors and the destructure-trap preserved.
- Removed the `...authContext` spread from the `adminContext` object literal. Replaced it with an explicit `get isAuthenticated() { return authContext.isAuthenticated; }` (re-reads the live $derived on every access) plus direct reference forwards of the four stable auth functions (`logout`, `requestForgotPasswordEmail`, `resetPassword`, `setPassword`). The `...appContext` spread was PRESERVED (its surface has no top-level reactive getter — see audit). A code comment above the getter explains the de-reactivation rationale (CONS-03 / Pitfall 2).
- `getRoute` is now a pure rune-native `$derived.by` producer and the entire frontend (~278 sites) is migrated off the legacy store bridges in a single atomic commit — with no red build at any commit boundary.
- Phase 98 Wave-4 cleanup: drove the `svelte/store` mechanical-acceptance grep to zero across `lib/contexts/**` + `routes/**` and added the ESLint guard (CLEAN-02) blocking reintroduction.
- Reshaped every store-shaped `appContext` export (appType/appSettings/appCustomization/openFeedbackModal/locale/locales/darkMode/userPreferences/surveyLink + tracking handles) from `toStore`/`fromStore` wrappers to pure `{ current, set?, update? }` rune handles, and migrated all 22 consumers (the 5 named `fromStore` route consumers plus ~17 latent `$store` auto-subscribe components) to direct `.current` reads — closing the app-layer half of CLEAN-01 with zero `svelte/store` in `lib/contexts/app/
- Completed CLEAN-01's deletion half: removed `StackedState.svelte.ts` (+test), `dataCollectionStore.ts`, and the entire 60-file `routes/runes-test/` spike tree, then slimmed `persistedState.svelte.ts` to its rune-only core (dropping the `svelte/store` import + the legacy `localStorageWritable`/`sessionStorageWritable`/`storageWritable` helpers while keeping `localStorageState`/`sessionStorageState`/`storageState` verbatim) — driving the CLEAN-01 acceptance grep (`from 'svelte/store'` across `lib/contexts/
- Landed the View-Transitions cross-fade coupling + WCAG-compliant navigation a11y (aria-live route announcer, focus reset, dual-layer reduced-motion) in the real SvelteKit root layout, backed by a shared, `any`-free `viewTransition.ts` helper.
- Assigned `view-transition-name`s across the expanded VT-02 surface set (chrome, question hero/heading/actions on both apps, results election-switch + entity tabs, entity-detail drawer tabs) so Plan 01's onNavigate coupling produces element-stable cross-fades instead of a perceived full-page redraw, added the `data-focus-on-nav`/`tabindex=-1` heading markers that the root focus hook lands on (NAVA11Y-02 per-route half), and gave the shared `Tabs` an opt-in local-state cross-fade wrapper for the drawer tabs (O-1).
- Extended the existing `a11y-smoke` Playwright spec with a route-announcer assertion (NAVA11Y-01) and a focus-on-nav assertion (NAVA11Y-02), both driven deterministically via the `?notr=1` escape hatch, while preserving the per-rule + global axe 0-violation gate verbatim (NAVA11Y-03). The spec typechecks and lints clean and the unit suite is green; the live a11y-smoke located-route run is currently blocked by a pre-existing, out-of-scope shared-fixture/seed issue that fails the baseline located axe tests identically — recorded honestly as a human-verification item, NOT a fabricated green run.

---

## v2.10 Test Reliability + A11y Compliance + All-Green Suite (Shipped: 2026-06-04)

**Phases completed:** 19 phases (79-94, incl. 86.1/86.2/86.3), 66 plans, 140 tasks

**Delivered:** Restored Playwright parity-regen capability + WCAG 2.1 AA compliance + drove the E2E suite to all-green, then audited / refactored / reorganised the entire E2E catalog into a clean, typechecked, deterministically-green suite. Final suite human-verified **82 passed / 2 skipped** (2026-06-04); the 2 skipped are the intentional `perm-per-app-notifications` quarantine (re-enable after the Svelte 5 runes migration).

**Audit:** `tech_debt` — no blockers. 13/16 formal requirements satisfied + 3 partial (DETERM-12/13/14 documentary debt: missing VERIFICATION.md, substantively complete) + 0 unsatisfied. Full re-audit (79-94): `milestones/v2.10-MILESTONE-AUDIT.md`.

**Timeline:** ~23 days (2026-05-12 → 2026-06-04).

**Known deferred at close:** 49 standing backlog todos carried forward to v2.11+ (see STATE.md → Deferred Items). All v2.10 phase / quick-task / debug / UAT artifacts were resolved at close.

**Highlights:**

- **Determinism recovery (DETERM-04..15):** candidate-profile cascading-race RCA + one-line URL-predicate fix; imgproxy decouple (DATA_RACE 15 → 3); variant-project-cascade proven single-source + decoupled; parity-script constants regenerated; v2.10 ship anchor pinned.
- **WCAG 2.1 AA (A11Y-04..07):** 5 first-run axe violations fixed at root (Tabs `role=tablist` + Drawer/Button aria-label i18n); email / URL / required-empty candidate-profile validation cells; per-rule + global-zero a11y regression gate.
- **E2E catalog overhaul (88-94):** mega-journey pattern + parallel-landing; 22-step candidate-journey reimplementation; 12-file candidate fixture library; TIR5/TIR6 permutation specs; `typecheck:tests` gate + `no-restricted-locators` guard; results-route 4-segment refactor; role-based fixture/setup reorg + `e2e/base` seed consolidation; final de-planning polish (suite reads as a clean product artifact).

**Detailed per-phase one-liners:**

- Empirical Root-Cause Analysis of the candidate-profile cascading race converged on a spec-side URL-predicate bug — frontend session-propagation race is defensively redirected to a login flow that the buggy spec helper fails to enter, NOT a hydration race in the protected layout.
- One-line URL-predicate tightening in `loginIfRedirectedToLoginPage` resolves the registration cascade documented in Plan 01's RCA; verified across 3 isolated runs + 1 full mutation project run + 1 cold-start smoke. A previously cascade-masked image-upload test failure surfaces as a new, structurally unrelated cascade source; documented for follow-up.
- XOR contingency fallback for Plan 02. Plan 02 closed PASS-with-deferral on 2026-05-13T00:32Z resolving DETERM-04 via a single-line URL-predicate fix in tests/; the XOR contract `xor_with: [79-02]` makes 02F a no-op. Task 0's trigger gate confirmed `RCA pivot-to-restructure trigger: N` and the agent short-circuited per the plan's explicit short-circuit logic. No restructure tasks executed; no modifications to tests/tests/setup/, tests/playwright.config.ts, or tests/tests/specs/candidate/candidate-profile.spec.ts.
- DETERM-05 GREEN.
- 5 WCAG 2.1 AA violations resolved via Tabs.svelte role=tablist root-cause fix + Drawer/Button aria-label i18n; per-rule + global-zero a11y regression gate landed; Phase 79 v2.10 anchor preserved across 3-run cold-start full suite.
- 1. [Rule 1 — Bug] blur-after-fill missing in initial Task 8 format cells
- `ff0334f856…` (Phase 79 close — 80 PASS_LOCKED + 15 DATA_RACE + 57 CASCADE).
- Image-upload cascade unblocked via 4-rung ladder, voter-app flakes stabilized via hydration-completeness guards, v2.10-close anchor regenerated at SHA d6bfeebdb0… (94 PASS_LOCKED + 15 DATA_RACE + 47 CASCADE).
- DETERM-08 cascade-decouple — repointed Playwright re-auth-setup dependency from candidate-app-mutation → candidate-app to break the imgproxy-502 cascade-path that previously pooled 12 non-image-intrinsic tests into DATA_RACE; result is 15 → 3 DATA_RACE shrinkage + 94 → 106 PASS_LOCKED grow + new v2.10 All-Green Suite anchor `04ddfdd85c…`.
- Empirically proves the 47-entry CASCADE pool is **single-source**, rooted in the `voter-app-popups :: should remember dismissal after page reload` deterministic FAIL (3/3 across Phase 84 binding anchor); recommends Path B 1-line `playwright.config.ts:236` decouple for Plan 02.
- Task 4 Step B execution
- Phase 80 A11Y-04 Drawer aria-label landed a second `<button>` matching the locale-resilient regex `/close|sulje|stäng|luk/i` inside the dialog, producing a strict-mode locator collision (2 elements). The Phase 85 run-3 error message was dispositive.
- Widens the post-Likert Skip-Next tail loop in `tests/tests/fixtures/voter.fixture.ts` from 3 → 6 iterations to walk past all 3 non-Likert opinion-question types in the e2e seed (singleChoiceCategorical sort 17, boolean sort 18, number sort 19), closing 5 of 6 cluster #2 voter-detail cells without mutating seed shape — preserves 5 PASS_LOCKED tests requiring test-question-directional-1 by construction.
- OUTCOME: SKIP-FALLBACK. H4 close-transition mitigation (RESEARCH §5.4 form-element direct testId absence assertion) was applied at both close-assertion sites and EMPIRICALLY DISPROVED via per-spec smoke (`9 × locator resolved to 1 element` — form element persists across close-transition because Feedback.svelte is kept mounted via bind:this by design). Both H1 (Phase 86-02 dialog-wrapper count) and H4 (Phase 86.1-02 form-element count) ruled out empirically. 3-element skip protocol applied per CONTEXT D-06; todo filed for v2.11+ pickup recommending capture-trace + close-signal contract redesign.
- 3 Phase-86 deferral cells reconciled per CONTEXT D-05 disposition matrix: Cell 1 LAYOUT-03 → SKIPPED (PASS-WITH-DEFERRAL inheritance); Cell 2 CLEAN-02 → SKIP-FALLBACK (storage-clear empirically insufficient — new hypothesis surfaced); Cell 3 A11Y-01 image-type → FIX-PASS via networkidle settle (5 PASS_LOCKED siblings preserved). Hands off ≤ 2 new SKIPPED_TESTS entries to 86.1-04 for manual filter.
- Extracted 6 thin generic Playwright wrappers (`settleNetworkIdle`, `gotoAndSettle`, `expectLandedOn`, `clickAndRaceSettle`, `iterateSelectOptions`, `assertDbRowCount`, `walkVoterIteration`) into a new `tests/tests/helpers/` layer with `index.ts` barrel + design-rationale README, internally refactored `voter.fixture.ts` to call `walkVoterIteration` (PUBLIC API unchanged), and refactored 4 anchor spec files to call the new helpers.
- Propagated `expectLandedOn` (helper #2) across 27 sites in 7 spec files and `settleNetworkIdle` (helper #1) across 6 sites in 3 spec files (30 total REPLACE), kept 3 negative-landing assertions inline with `// reason:` comments, and explicitly deferred 9 helpers #3-#6 propagation surfaces to v2.11+ per RESEARCH; full-suite smoke confirms zero new failures introduced.
- Helper extraction + propagation refactor verified zero-impact; root-caused and fixed the long-standing candidate-profile test isolation bug; locked 157 passed / 0 failed / 0 cascade / 8 skipped as the v2.10 deterministic baseline.
- `apps/frontend/src/routes/(voters)/+layout.svelte` (89 → 116 lines; +27 LOC delta, within the 25-45 budget and well under CONTEXT D-10's ≤ 60 LOC small-fix gate)
- Chosen path: Path-C (SKIP-FALLBACK). Auto-routed Path-B → Path-C per operator pre-decision after the 1h RCA confirmed Path-B was technically feasible but explicitly rejected on reviewer-drift grounds (asserts filter primitive in isolation; does not regression-gate the voter-app PRODUCT-GAP). Path-A (ship UI) NOT ATTEMPTED per RESEARCH 'DO NOT ATTEMPT in 86.3' guard + D-08 1h cap. THIRD consecutive Wave 1 SKIP-FALLBACK after 86.3-03 (cell #5) + 86.3-04 (cell #6); preserves PRODUCT-GAP signal for v2.11+ pickup.
- OUTCOME: SKIP-FALLBACK. H2 (multi-dialog collision) + H3 (Svelte 5 dialog reset semantics) trace-driven disambiguation per Phase 86.3-03 PLAN was ATTEMPTED but BLOCKED by an upstream `answeredVoterPage` fixture race (CASCADE-class, separate from DETERM-13). Trace shows the /questions intro page renders only `Loading…` despite seeded Supabase data — none of the 6 `advanceVoterFlow` checkpoint testIds appear. H2 + H3 both remain UNVERIFIED; v2.11+ pickup must fix the fixture race FIRST. Test signature surgically swapped from `({ answeredVoterPage })` to `({ page })` so the `test.skip(true, …)` reports as `1 skipped` instead of `1 failed`. ModalContainer.svelte UNCHANGED.
- LAYOUT-03 / DETERM-12 cell #6 dispositioned SKIP-FALLBACK after empirical Path 2 (`page.context().addInitScript`) fix-attempt failed. Path 2 swap LEFT IN PLACE as evidence-of-attempt; Path 1 abandoned at RESEARCH §"Pitfall 4" (static storageState vs runtime-discovered question UUIDs); production-code loader UNCHANGED per D-10 STRICT gate. v2.11+ todo augmented with cross-reference to Phase 86.3-03 trace finding — characterizes the upstream Loading… symptom as shared across voter-app cold-deeplink surface (`/questions` AND `/results`).
- Phase 86.3 v2 baseline (2026-05-21) — operator-verified 3-run all-pass.
- `tech_debt` — operator-accepted v2.10 ship close.
- Task 1 (baseV1 template)
- Refactored the voter-app `/results` URL surface from 3-segment to 4-segment (added optional FRONT `[[electionTab]]` carrying the SELECTED singular election; renamed `entityTypePlural`/`entityTypeSingular` matcher-gated segments to short-form `entityTab`/`entity` via new `etPl`/`etSg` matchers); achieved structural NAME-DISJOINT dissociation between the route-side SELECTED-singular and search-side AVAILABLE-multi election surfaces; added `currentResultsElection` voterContext reactive accessor + server-side guards (invalid-electionTab strip-redirect, 1-available auto-canonicalize) that kill the spurious-picker case voter-journey:292-294 currently exercises; all 8 tasks landed across 8 atomic commits with ZERO new tsc errors against the 215-error pre-existing baseline.
- NOT VERIFIED (infra blocker).
- TIR4:17-32 + 82-100 baseV1 mutations (hero emoji+image, info content, required-flag flip, unregistered candidate with election_symbol "999", 3 filtered info questions mun/north/south) landed in-place plus 3 voter testids + 4 voter-mega-journey assertion groups + 8 deferred items surfaced.
- 12-file candidate fixture library shipped per D-89-02 — 11 fresh function-fixtures + 1 composition root + 7 new testids landing on 4 candidate-app Svelte files; legacy PageObject classes UNTOUCHED; library unwired by design (89-03 wires it).
- 22-step single serial candidate-mega-journey spec landed end-to-end per TIR4:101-257 (registration via Inbucket → password set → ToU → home three-task → mid-flow logout-with-dialog → forgot-password reset → wrong-password branch → return-from-static → profile fill (filtered partition + required gate + portrait error paths) → opinion walk → preview → final logout-without-dialog) + 3 new playwright project entries + setup/teardown pair with auth.users cleanup + constants single-source-of-truth. Static verification clean; 3-run cold-start gate deferred to operator runbook per environment cascade.
- 3 perm templates + 3 setup/teardown pairs + 3 spec files + 9 playwright project entries landed end-to-end per TIR4-PERM-01..03 (voterApp disabled, candidateApp disabled, per-app notifications). Each template uses a distinct externalIdPrefix ('e2e-perm-novapp-' / 'e2e-perm-nocand-' / 'e2e-perm-notif-') per D-89-03 enabling cross-chain parallel safety. Sequential perm chain appended after candidate-mega-journey. Static verification clean; runtime gate deferred to operator runbook per environment cascade carry-forward from 89-01/02/03.
- 5 absorbed candidate specs deleted from disk + 3 candidate-settings test blocks excised (CAND-10/11/13) + 4 zero-consumer PageObject classes pruned + tests/playwright.config.ts cleaned of 2 defunct project entries + 1 testMatch regex narrowed per project + 1 dependency rerouted. Static verification GREEN in both default + legacy modes; dynamic full-suite gate deferred to operator runbook per the established 89-01/02/03/04 environment-cascade precedent.
- TIR5:15-26 missing-nominations modal E2E perm — 2 elections sharing 1 CG/CO, 1 candidate, 1 nomination in el-1 only; voter selects both elections and the modal surfaces el-2 with the "not available" marker.
- 1. [Rule 3 — Blocking issue] buildMinimal needed single-org nomination support
- 1. [Rule 1 — Bug] login-answers-locked-info testid would mark the wrong branch if applied unconditionally
- Replaces synthetic-session perm authentication with real `forceRegister` + UI login, swaps 2 hand-rolled voter walks for the voter-mega answeredVoterPage fixture, and scopes the cycle-3 feedback drawer locator to eliminate the cycle-2-close race.
- tests/ now typechecks green via a committed --noEmit tsconfig wired into lint:check, the locator guard is upgraded to no-restricted-locators (errors on bare page.locator, chained .locator, and getByText while keeping getByRole/getByTestId), and all 5 raw-locator sites are guarded — `yarn lint:check` exits 0.
- 1. [Rule 3 - Path correction] Frontend route paths
- 1. [Rule 3 - Blocking lint] Import sort after adding TIMEOUTS imports
- 1. [Rule 3 - Blocking lint] Import sort in perm-l10n.ts
- Completed the role-based fixture taxonomy: moved all 5 root voter-app fixtures (voter-journey/views/resultsPage/entityDetails/entityFilters) into `fixtures/voter/`, the 3 cross-app fixtures (emailBucket/langSelector/multilingualText) into `fixtures/shared/`, `voterNavFixture` into `fixtures/voter/`, extracted `minimalVoterResultsPage` into its own `voter/` fixture, renamed the candidate composition root + constants file off the `mega` token (`candidate-journey.ts` / `candidateJourneyConstants.ts`) and the export `voterMegaTest` -> `voterJourneyTest` — each move landed with ALL its importer rewires in the same commit, keeping `yarn typecheck:tests` + `eslint tests` green at every commit.
- Renamed the journey specs (`voter-mega-journey.spec.ts`/`candidate-mega-journey.spec.ts` -> `voter-journey.spec.ts`/`candidate-journey.spec.ts` + their READMEs) to re-attach the Plan 04 `voter-journey`/`candidate-journey` testMatch set — restoring `playwright test --list` to the Wave 1 baseline (84 tests / 72 files) from the 82/70 transient orphan — aligned the a11y spec's comment refs to the base `voter-journey` fixture (imports already repointed in Plan 03), fully rewrote the stale `tests/README.md` project graph to the new `data-setup-base` + journey + perm + opt-in families, updated `CLAUDE.md` `--template e2e` -> `e2e/base`, and drove `mega`/`baseV1` tokens to ZERO across `tests/` + `packages/dev-seed/src/`. `yarn typecheck:tests` + `eslint tests` + dev-seed `test:unit` + `playwright test --list` all green.
- Rewrote the canonical base dataset external_id prefix from the divergent `test-`/`test-baseV1-`/`test-e2e-` set to `test-e2e-base-` across all 505 literals in `e2e/base.ts` (mechanism B — rewrite-in-place, writer writes fixed[] ids verbatim) plus the internal `_elections`/`_constituencies` sentinels, retargeted the base teardown PREFIX + the `setupFromTemplate` freshness-guard fallback, updated the dev-seed base test assertions, then ran the single EXPENSIVE `yarn test:e2e` phase gate. The first gate run surfaced two latent regressions from earlier waves (base-data consumers in `tests/utils/` outside the plan's file list, and a 3-election isolation leak from Plan 04's FLAG-6 decoupling); both were root-caused + fixed mid-checkpoint and the operator re-ran the full suite GREEN end-to-end.
- WR-01..04 + D-02 landed: husk + diff tool deleted, fail-loud empty-prefix teardown guard, data-driven median ordinal default, perm-per-app-notifications re-enable TODO; two infra files de-planned; playwright --list baseline pinned at 84/72.
- De-archaeologized the 10 voter fixtures + 4 shared fixtures, reformatted the highest-title-density spec (voter-journey) to plain language, and deleted the redundant voter-journey README — typecheck green, scoped residual grep empty.
- De-archaeologized the 6 test utils, 5 helper-source files, 3 shared setup files, and 3 root config files (incl. eslint.config.mjs), rewrote the seed-test-data throw message to drop Phase 93 archaeology while keeping the e2e/base literal — typecheck green, scoped residual grep empty.

---

## v2.9 E2E Coverage + Suite Determinism (Shipped: 2026-05-12)

**Phases completed:** 6 phases (73-78), 32 plans, 89 tasks
**Timeline:** 3 days (2026-05-10 → 2026-05-12)
**Audit:** `tech_debt` — 24/24 requirements satisfied; 12 PASS + 12 PASS-WITH-DEFERRAL; 8 v2.10+ candidate todos filed.

**Key accomplishments:**

- **Phase 73 — Determinism Baseline.** Reduced the Playwright suite to a hard pass/fail signal: 0 `test.skip(true, …)` modifiers (DETERM-01); 19 data-loading races diagnosed and fixed (DETERM-02 — 3-run cold-start SHA-identical at `e2e56e73fa42…`); 98 `playwright/*` ESLint warnings resolved with no-conditional-in-test / no-raw-locators / no-networkidle sweeps (DETERM-03); lint-gate bumped warn→error.
- **Phase 74 — High-Leverage E2E Coverage.** 8 new spec surfaces in one phase: multilocale translation surface (E2E-01), browse-without-match (E2E-02 + new `variant-low-minimum-answers` Playwright project), feedback persistence (E2E-03), 5-cell selector matrix (E2E-04 + 2 new variant projects `1e-Nc` + `Ne-Nc`), 4-case voter-vs-entity answer rendering (E2E-05), skip/delete/back CTA toggle (E2E-06), per-category SubMatch breakdown (E2E-07), locale switching (E2E-08).
- **Phase 75 — Question-Rendering Specs.** Permanent E2E user-story gates for Boolean opinion question (QSPEC-01, v2.6 P61 2-button radio) and single-choice categorical opinion question (QSPEC-02), deduplicated against existing matching tests via unified dedup audit; `walkToQuestion(page, sortOrder)` helper extracted.
- **Phase 76 — Profile + A11y.** Candidate profile validation rejection paths (A11Y-01: image-type / image-size / name-too-long); reload-persistence extension covering displayName + bio + social link (A11Y-02); `@axe-core/playwright@4.11.3` integrated with `PLAYWRIGHT_A11Y` env-gated 6-route smoke (A11Y-03) — first-run baseline captures 5 WCAG 2.1 AA violations across results + voter-detail-drawer routes (cite-and-fix routed to v2.10+).
- **Phase 77 — Settings Matrix + Q-Custom Gap-Fills.** Per-toggle `appSettings`/`appCustomization` matrix (SETTINGS-01 wave A 10 cells + wave B 6 filter-type cells folding the filter-type coverage todo); `customData.allowOpen` display-side coverage via new `variant-allowopen` project (SETTINGS-02 LANDMINE-1 reframing); per-question visibility + must-answer via new `variant-hidden-required` project chain (SETTINGS-03 voter-hidden + candidate-required cells).
- **Phase 78 — Cleanup Hygiene.** 5 residual workstreams closed in one bundled phase: `dev:* → db:*` Supabase script rename + new `dev:clean` cache wipe + `db:reset`/`db:reset-with-data` chain (CLEAN-01); voter-not-located `?next=` deferred-target redirect with URL-whitelist guard + 5-cell E2E spec (CLEAN-02); 13 per-cast `// reason:` blocks + `setStore` cast elimination + CLAUDE.md Svelte warning-accepted format anchor (CLEAN-03); i18n wrapper tightened to `TranslationKey` union + `t.get` alias retired + `@ts-expect-error` regression-locker (CLEAN-04, Order B paired with E2E-08); `--likert-only` CLI flag added to `@openvaa/dev-seed` (Path B operator-locked-in for voter-fixture race) + 13 Phase 73 review findings + bonus CR-01 closed (CLEAN-05).

**Cross-phase contracts:** Phase 73 DATA_RACE pool (15 IMGPROXY-tied) preserved structurally through 78. Phase 75 PASS_LOCKED constants (47/15/33) preserved across 76 → 77 → 78 via three consecutive architectural-deferral decisions; constants-regen and 3-run cold-start gate DEFERRED-WITH-RATIONALE at Phases 76/77/78 close due to inherited candidate-profile cascading race (routed to v2.10+).

**Known Deferrals (routed to v2.10+):**

- HIGH: candidate-profile cascading race (`candidate-profile.spec.ts:85-145`) — cascade-skips 43+ downstream tests; blocks parity-script regen at every gate
- MEDIUM: 5 PRODUCT-GAP discoveries (A11Y-01 email/url/required-empty cells; SETTINGS-02 voter-authoring; SETTINGS-03 voter-required; FilterGroup OR-mode UI; voters-layout non-reactive topbar)
- MEDIUM: A11Y axe cite-and-fix (5 first-run violations across 2 routes)
- LOW: constituency-filter PRODUCT-GAP

Tag: `v2.9` | Archive: `.planning/milestones/v2.9-*` | Audit: `.planning/milestones/v2.9-MILESTONE-AUDIT.md`

---

## v2.8 Alliance Card + Frontend Hygiene Sweep (Shipped: 2026-05-10)

**Phases completed:** 4 phases (69-72), 13 plans, ~37 tasks
**Timeline:** 3 days (2026-05-08 → 2026-05-10)
**Audit:** `.planning/milestones/v2.8-MILESTONE-AUDIT.md`

**Key accomplishments:**

- **Phase 69 — Alliance Card Lane A.** Type rename (`'candidates' → 'children'`) + alliance render path through EntityCard + EntityDetails + cascading-impute pipeline (imputeParentAnswers childProxies generalisation + matchStore Alliance branch). Voters can now navigate the Alliances tab on results and see populated cards with member organizations + "X candidates across N parties" summary; alliance detail drawer renders member-orgs.
- **Phase 70 — Svelte 5 / SSR / a11y Warning Sweep + bind-rationale Cleanup.** 3 warning categories surfaced during v2.7 Phase 67 UAT closed: Cat A `state_referenced_locally` rewrites (5 files / 9 sites), Cat B `<slot />` → `{@render children?.()}` (WithPolling.svelte), Cat C a11y fix (Input.svelte:521 `<label>` → `<button>`), Cat D SSR fetch-eagerness `onMount` wrap. 26 `// bind: keep —` rationale comments stripped across 24 files (BIND-01).
- **Phase 71 — Frontend Strict-Typing Cleanup.** 95 pre-existing frontend ESLint errors resolved at source: `no-explicit-any` sweep (67 errors); `naming-convention` sweep (13 errors — type-parameter `T → TX` renames + 1 `_Unused` deletion); `func-style` + long-tail (15 errors). Frontend now matches the lint-clean baseline of `@openvaa/core`/`data`/`matching`/`filters`/`app-shared`.
- **Phase 72 — Package Hygiene Trio.** `@openvaa/app-shared` paradigm normalised against canonical reference packages (SHARED-01); `mergeSettings` re-export shim retired from `apps/frontend/src/lib/utils/merge.ts` (SHARED-02); `@openvaa/supabase` lint-script disambiguated to `lint:sql` vs `lint:js` (LINT-01).

Tag: `v2.8` | Archive: `.planning/milestones/v2.8-*`

---

## v2.7 Svelte 5 Polish + Supabase-Adapter Loose Ends (Shipped: 2026-05-08)

**Phases completed:** 4 phases, 9 plans, 28 tasks

**Key accomplishments:**

- Pattern 1 fix (1 file):
- Closed SVELTE5-02 (2 `{#key}` annotations + 1 Pattern B keyed each conversion) and SVELTE5-03 (6 reactive-accessor destructure rewrites + new CLAUDE.md rule subsection). Also fixed a stray broken `docs/code-review-checklist.md` link in CLAUDE.md.
- Phase 65 verification: PASS.
- Replaced 2 inline `as unknown as { ... }` casts in `supabaseDataProvider.ts` with a single named `InternalFlatNomination` type defined in a sibling `.type.ts` file; svelte-check baseline preserved at 160 err / 12 warn; vitest 646/646 green; v2.6 parity gate `67p / 1f / 34c` identical to Phase 64 anchor (PARITY GATE: PASS).
- 2 alliances + 10 alliance noms + 30/10 org-nom parent_nomination split land in the default seed; the v2.6 P64 supabase-adapter alliance reverse-fill is empirically exercised end-to-end.
- Live seed pipeline + integration test + manual UI smoke + Playwright parity gate landed; the v2.6 P64 supabase-adapter alliance reverse-fill is now empirically exercised end-to-end; 3 cross-cutting bugs surfaced + fixed before the verification report closed.
- One-liner:
- One-liner:
- One-liner:

---

## v2.6 Svelte 5 Migration Cleanup (Shipped: 2026-04-28)

**Phases completed:** 5 phases, 17 plans, 48 tasks

**Key accomplishments:**

- Restored the Phase 59 parity gate tooling + baseline from SHA `3c57949c8`, preflighted the diff script against three structural invariants (identity smoke PASS, B-3 out-of-baseline PASS, W-5 constant-count DRIFT observed), and scaffolded the D-09 setTimeout-popup E2E skeleton with test.skip handoff to Plan 60-04 Task 1.
- Refactored root `+layout.svelte` from the hydration-unsafe `$effect + Promise.all(...).then(...)` pattern to a pure `$derived.by` discriminated-union validation + a dedicated `$effect` for `$dataRoot` batching, satisfying LAYOUT-01 SC-1 and eliminating the SSR microtask race on the root layer. Uncovered and auto-fixed (Rule 3) a pre-existing latent SSR crash in `getEmailUrl` that the new synchronous `ready` timing surfaced.
- Refactored `apps/frontend/src/routes/candidate/(protected)/+layout.svelte` from the hydration-unsafe `$effect + Promise.all().then() + await tick()` pattern to a pure `$derived.by` discriminated-union validity + `$derived` 4-way layoutState + dedicated `$effect` for `$dataRoot` batching and `userData.init`. Surfaced and fixed a NEW Svelte 5 runes-mode pitfall — `$storeName.update()` inside `$effect` triggers `effect_update_depth_exceeded` — via `get(store)` + `untrack(...)`. Demonstrably unblocks auth-setup and the post-login dashboard render.
- D-14 outcome: deleted — inline popup rendering via `{@const Component = item.component}` + `<Component ...>` works correctly under Svelte 5 runes on full-page SSR+hydration, confirmed by the new D-09 E2E test. PopupRenderer wrapper + barrel deleted atomically; retention-with-rationale path NOT invoked. Two Rule-1/Rule-3 auto-fixes surfaced en route: `dataRoot.current.update()` inside the root-layout $effect (`effect_update_depth_exceeded`) and AccordionSelect's auto-select $effect (same shape, pre-existing).
- Phase 60 structural work is complete and verified via alternative evidence (LAYOUT-01 grep PASS on root; LAYOUT-02 Plan-60-03 indirect E2E proof on auth-setup + valid-login; LAYOUT-03 D-09 empirical pass). The SC-4 parity gate literal is FAIL — 24 PASS_LOCKED regressions — but all 24 are classified Category A (orthogonal, surfaced-not-introduced, handoff to Phase 61) with zero Category B (Phase 60 genuine). The root cause is a single testId timeout signature (`candidate-questions-list` / `candidate-questions-start`) in the candidate question-flow surface, previously masked in the baseline by LAYOUT-02's stuck-at-Loading symptom, now visible because the layout hydration is fixed. pending_review: true is set for user verification of the classification before phase close.
- isBooleanQuestion type guard + QuestionChoices choices-override prop + OpinionQuestionInput boolean branch closes QUESTION-01 (voters can answer boolean questions) and QUESTION-02 (candidate result-detail renders boolean match-breakdown) via shared dispatch.
- Migrated `voterContext.selectedQuestionCategoryIds` from `sessionStorageWritable` + `fromStore` bridge to pure Svelte 5 `$state<Array<Id>>` with context-level default-all-checked seeding via a guarded `$effect`, simplified the `/questions` page `onMount` to keep only the stale-ID filter + redirect, and added a Playwright regression gate for the "Answer 0 Questions" first-paint symptom. Closes QUESTION-03.
- Compound reactivity + destructuring fix restores candidate-questions page visibility — 8/8 direct candidate-questions.spec.ts tests pass, previously cascade-blocked 18 tests now run (success_criteria contract met).
- FilterGroup.onChange → $state version counter bridge enables $derived filter flow, eliminating the EntityListControls.svelte:56-73 effect_update_depth_exceeded loop and establishing the consumer-side filter-state surface that Plan 62-03 will wire into the results layout.
- Single 4-segment optional-param /results route shape (`[electionId]/[[entityTypePlural]]/[[entityTypeSingular]]/[[id]]`) with typed American-spelled param matchers and a `+page.ts` coupling-guard that 307-redirects invalid singular-without-id URLs — unblocking Plan 62-03's URL-driven Tabs + drawer wiring.
- URL-driven results layout with EntityListWithControls swap, drawer-first paint (source-order + content-visibility: auto), canonical redirect, and 10 new Playwright E2E tests — all Phase 62 behavioural contracts covered; Task 3 manual smoke deferred to phase verification.
- Hoisted the deep-merge utility (`mergeSettings` + `DeepPartial`) from `apps/frontend/src/lib/utils/merge.ts` into `@openvaa/app-shared` as a shared, tested utility and wired `@openvaa/dev-seed` as a consumer — unblocks Plan 63-02's base+overlay `app_settings` template composition.
- 1. [Rule 3 — Blocking] Adjusted doc-comment wording to make `grep -c "toMatchObject" ... = 1`
- Script:
- Closed 3 voter-results E2E failures by converting 6 silent `test.skip(true)` paths to `expect.poll` hard assertions, then fixing the two latent defects (e2e seed missing `parent_nomination` chains; supabase adapter not deriving `parentNominationType`) that the new hard assertions surfaced. Phase 62 Option B reactivity bridge preserved verbatim.
- Empirically disambiguated D-08 shapes 3+4 via fixture-bypass independent reproduction; both shapes PASS deterministically (5/5 runs at ~3s each) without the answeredVoterPage fixture, AND the standard fixture-driven targeted Playwright invocation also passes 5/5. Plan 64-01's downstream fixes (e2e seed parent_nomination wiring + Supabase adapter parentNominationType derivation + spec interaction-race hardening) transitively close shapes 3+4. Plan 64-02 production code unchanged — Branch NONE per CONTEXT D-13 prediction.
- Closes the v2.6 milestone-anchor parity gate via a single canonical Playwright capture (Task 1, attempt 4) once the seed-protocol mismatch was diagnosed; regenerates parity-script constants from that anchor (Task 2); clears the Phase 62-deferred 9-step manual smoke checklist (Task 3) — surfacing five live-UAT reactivity bugs that the smoke session diagnosed and fixed in flight, plus a default-seed densification user-requested mid-session that made the parties tab and categorical-question filters realistically exercisable.
- Closed 50+ pre-existing `vite-plugin-svelte` warnings across 5 categories (a11y rule rename, self-closing non-void HTML, `let` -> `$state`, `state_referenced_locally`, genuine a11y violations) AND applied the Path A voter.fixture.ts timeout bumps that the seed-cascade investigation isolated as the immediate fix for the full-suite voter-app cascade. ElectionSelector auto-select short-circuit converted from init-time to `$effect` so it reacts to async-arriving elections (the empirically-linked critical case from the canonical Playwright capture).

---

## v2.5 Dev Data Seeding Toolkit (Shipped: 2026-04-24)

**Phases completed:** 4 phases, 34 plans, 63 tasks

**Key accomplishments:**

- Scaffolded @openvaa/dev-seed as a private Yarn 4 workspace — package manifest, tsconfig, vitest marker, and placeholder src/index.ts — linked into root devDependencies and amended REQUIREMENTS.md GEN-03 per D-25.
- One-liner:
- Zod v4 TemplateSchema + `Template` (via z.infer<>) + seeded-faker Ctx factory + `defaultRandomValidEmit` across all 9 question_type variants + AnswerEmitter seam for Phase 57 — Wave 3 generators can now import their type surface from one place.
- Eight foundation-layer generator classes (6 real + 2 pass-through per D-11) implementing the canonical D-04/D-08/D-26 pattern that Plans 05/06/07 extend.
- 5 content generators — question_categories, questions (shape-valid LIKERT/categorical choices), candidates (D-27 answerEmitter seam), app_settings (updateAppSettings routing), feedback (stub)
- Polymorphic nomination generator with client-side FK validation; emits exactly one of {candidate,organization,faction,alliance} per row, drops the legacy "emit both, strip one" workaround, and fails fast with a descriptive error when upstream refs are empty. 14 of 14 generators now in place — Wave 3 complete.
- Status:
- 14 per-generator vitest suites + shared `makeCtx` factory — 96 tests covering D-22 pure I/O, GEN-04 external_id prefix, GEN-08 ref validation, D-27 answerEmitter seam, and RESEARCH §4.13/§9 invariants.
- 4 cross-cutting test files (33 tests) covering pipeline orchestration, writer env-enforcement + call-shape, seeded determinism, and template validation — the behaviors no single generator owns. Brings the Phase 56 test file count to 18 (14 per-generator + 4 cross-cutting) and test count to 129 total.
- D-24 admin-client split complete: tests/tests/utils/supabaseAdminClient.ts is now a 486-line subclass of @openvaa/dev-seed's SupabaseAdminClient base, inheriting bulk-write methods while preserving auth/email + legacy E2E query helpers in tests/.
- Box-Muller helper (Pitfall-1-safe, D-57-11 short-circuit) + LatentHooks type barrel + Ctx/TemplateSchema `.latent?` extension — ships the Wave 1 foundation that every downstream Plan 57-02..57-07 file imports.
- Pure sub-step defaults for `LatentHooks.dimensions` (GEN-06a) and `LatentHooks.spread` (GEN-06c) — zero RNG, zero I/O, <80 lines across two files. Wave-2 parallel-safe (no overlap with Plans 03-06).
- `defaultCentroids(dims, eigenvalues, parties, ctx, tplCentroids?)` — farthest-point greedy max-min sampler with eigenvalue-scaled Gaussian pool, D-57-05 partial-anchor merge, and T-57-14/T-57-15 defense-in-depth. Ships GEN-06b / GEN-06g.
- `defaultPositions(partyIdx, centroids, spread, ctx)` — per-candidate isotropic Gaussian draw around a party centroid (`N(centroid, spread² · I)`). The ONLY sub-step that runs per-candidate (D-57-13); delegates to Plan 57-01's `boxMuller` for both the draw and the `spread=0` short-circuit.
- `defaultLoadings(questions, dims, ctx, tplLoadings?)` — the GEN-06e Wave-2 sub-step default that produces a dense `(|questions| × dims)` loading matrix keyed by question `external_id`, sampled iid from N(0, 1) via Plan 01's `boxMuller`, with D-57-07 per-question template overrides (copy-safe, wrong-length fallback), a Pitfall-3 empty-questions guard, and a Phase-56-style missing-external_id skip.
- defaultProject (GEN-06f) dispatches all 8 question_type enum variants via per-type switch: ordinal via COORDINATE inverse-normalize (D-57-08), single/multi categorical via per-choice N(0,1) argmax with ≥1 guardrail (D-57-09), non-choice types via defaultRandomValidEmit passthrough (D-57-10); per-pipeline-run choice-loading cache via WeakMap<Ctx, …>; A2 fix applied to QuestionsGenerator.LIKERT_5 so the ordinal mapping no longer needs the parseInt(id) fallback.
- The Wave 3 capstone — assembles Plans 01-06 into `latentAnswerEmitter(template)`, wires it through the pipeline via `ctx.answerEmitter ??= …`, and proves end-to-end clustering on 4 parties × 10 candidates × 12 Likert-5 questions. Measured clustering ratio at defaults (seed 42): 0.0713 (threshold < 0.5 — ~7× headroom). Measured inter-question `|r|`: 0.993 (threshold > 0.1).
- Grep-verified Playwright spec inventory — 21 spec files, 34 runtime external_id references catalogued, 17 relational triangles mapped, and 25 fixture-only items flagged for omission from the forthcoming e2e template (D-58-15).
- TMPL-07 template flag + `fanOutLocales()` utility that expands `{ en: '...' }` JSONB fields to `{ en, fi, sv, da }` using per-locale Faker instances with hardcoded iteration order (NF-04 Pitfall #1 compliance)
- Pitfall #2 (schema wording drift).
- Node-builtin parseArgs CLI that loads a template (built-in name or filesystem path), runs the Phase 56/57 pipeline, fans out locales (Plan 03), writes to Supabase via the Writer, and prints a D-58-14 aligned-table summary — exit 0 on success, exit 1 with D-58-12 actionable messages on failure
- TMPL-04 default template — 1 election × 13 constituencies × 8 invented parties × 100 candidates (non-uniformly distributed via PARTY_WEIGHTS [20,18,15,12,10,10,8,7]) × 24 questions (18 ordinal / 4 categorical / 1 multi-choice / 1 boolean) × 4 categories, with generateTranslationsForAllLocales: true. Registered in BUILT_IN_TEMPLATES for CLI resolution; paired Overrides wired through runPipeline.
- `yarn workspace @openvaa/dev-seed seed:teardown` removes every row with `external_id LIKE ${prefix}%` from the 10 allowed_collections content tables (Pitfall #6 guardrail — excludes accounts/projects/feedback/app_settings), then deterministically reclaims candidate portrait objects from Storage via Path 2 list+remove (Pitfall #5 — doesn't rely on the async pg_net trigger). Three root aliases wire `dev:seed`, `dev:seed:teardown`, and `dev:reset-with-data` (= `yarn supabase:reset && yarn dev:seed --template default` per D-58-11).
- TMPL-05 e2e template authored from 58-E2E-AUDIT.md (D-58-15 audit-driven, no mechanical JSON port) — 2 elections × 2 constituencies × 2 constituency_groups × 4 organizations × 5 question_categories × 17 questions × 14 candidates × 18 nominations × generateTranslationsForAllLocales: false (D-58-16). Registered in BUILT_IN_TEMPLATES.e2e; `--template e2e` resolves to this template. Every fixed[] entry carries an inline audit citation; 99 parity tests gate against drift.
- DX-03 integration test against live local Supabase asserts 1 election × 13 constituencies × 8 organizations × 100 candidates × 24 questions × 4 categories × 100 nominations with all 4 locale keys on elections.name, 100 portraits uploaded, and elapsed < 10_000 ms (NF-01). Determinism suite extended with 3 new cases covering Pitfall #1 locale fan-out end-to-end (NF-04).
- Total (89) matches exactly
- 1. [Rule 3 - Blocking] Plan-specified tsc verification gate referenced a nonexistent tests/ tsconfig
- Chose approach (b)
- 1. [Rule 2 — Missing critical functionality] Preserved legacy `updateAppSettings` calls in all 4 setup files
- PARITY GATE: FAIL. 22 surface regressions across 3 real root causes — candidate-questions CAND-12 comment-persistence timeout (cascades into 18 tests), runTeardown('test-') deleting zero rows in both teardowns, and a cosmetic baseline ID drift from the Plan 59-02 snake_case migration. Phase 59 remains OPEN; Plan 06 (fixture deletion) is BLOCKED until parity flips green.
- 7 legacy files deleted (3 core JSON fixtures + 3 orphan overlays + mergeDatasets.ts), D-59-09 three-gate verification green, repo now has zero references to the retired filenames outside .planning/
- Phase 59 completion gate authored — 4/4 success criteria verified (including PARITY GATE: PASS carry-forward from Plan 05 and E2E-04 dep-graph evidence), D-24 public-surface table fully enumerated from source, deps-check.txt proves zero cycles at the tests/ ↔ @openvaa/dev-seed boundary. Milestone v2.5 (Phases 56-59) closeable.

---

## v2.3 Idura FTN Auth (Shipped: 2026-03-27)

**Phases completed:** 4 phases, 8 plans, 14 tasks

**Key accomplishments:**

- Commit:
- Signicat OIDC provider wrapping existing PKCE+client_secret auth, Idura provider with working JWE claims and Phase 46 stubs, and factory dispatching on PUBLIC_IDENTITY_PROVIDER_TYPE
- RS256-signed JAR authorization requests and private_key_jwt token exchange for Idura FTN, with provider-abstracted server-side authorize and token endpoints
- Provider-agnostic /api/oidc/callback with CSRF state verification, dual-provider preregister page, and cookie-based code_verifier replacing localStorage
- Provider-agnostic identity-callback Edge Function with PROVIDER_CONFIGS mapping Signicat (birthdate) and Idura (sub) claim-based identity matching, full audit metadata in app_metadata
- Shared JWE/JWT test fixtures with jose v6 and 36 unit tests covering both Signicat and Idura provider compliance plus RSA-OAEP/RSA-OAEP-256 decryption
- JAR construction, private_key_jwt assertion, and Edge Function claim extraction tests with 35 new tests across 4 test files and extracted claimConfig.ts pure functions
- Partial

---

## v2.2 Deno Feasibility Study (Paused: 2026-03-27)

**Phases completed:** 1 of 3 phases (Phase 42), 2 plans, 5 tasks
**Timeline:** 1 day (2026-03-26)
**Requirements:** 8/14 satisfied (6 EVAL/RPT deferred)

**Key accomplishments:**

- Deno 2.7.8 validated as runtime for full OpenVAA monorepo (SvelteKit, Supabase auth, E2E tests)
- SvelteKit production build serves under Deno with zero code changes and zero Deno-specific failures
- 54/67 E2E tests pass against Deno-served frontend; Supabase PKCE auth works end-to-end
- Hybrid deno.json+package.json workspace coexists with Turborepo/Changesets/tsup
- @openvaa/core 17 tests pass via deno test with vitest compatibility shim
- Code rolled back to avoid maintenance burden; research artifacts preserved

### Known Gaps

- EVAL-01: Toolchain comparison not completed (Phase 43 paused)
- EVAL-02: Build performance benchmarks not completed (Phase 43 paused)
- EVAL-03: Security model assessment not completed (Phase 43 paused)
- RPT-01: Go/no-go recommendation not produced (Phase 44 paused)
- RPT-02: Migration/cherry-pick plan not produced (Phase 44 paused)
- RPT-03: Performance benchmarks not produced (Phase 44 paused)

---

## v2.1 E2E Test Stabilization (Shipped: 2026-03-26)

**Phases completed:** 1 combined phase (40-41), 6 tasks
**Timeline:** 4 days (2026-03-23 → 2026-03-26)
**Requirements:** 4/4 satisfied

**Key accomplishments:**

- Fixed protected layout hydration — root-caused two interacting Svelte 5 bugs (multiple $state writes in $effect .then() + $bindable props_invalid_value on undefined)
- Fixed candidate registration invite flow — session-based redirect to login after password set
- Fixed password reset — session-based flow without legacy Strapi-era code param
- Fixed feedback popup timing — PopupRenderer runes-mode wrapper component with countdown restart logic
- Fixed E2E test reliability — fresh login over stale storageState, constituency test data, popup setting isolation

---

## v2.0 Branch Integration (Shipped: 2026-03-22)

**Phases completed:** 11 phases, 42 plans
**Timeline:** 1 day (2026-03-22)

**Key accomplishments:**

- Integrated Supabase backend (17 tables, 269 pgTAP tests, 3 Edge Functions) from parallel branch
- Built frontend Supabase adapter (DataProvider, DataWriter, AdminWriter, FeedbackWriter) with 85 unit tests
- Migrated auth from Strapi JWT to Supabase cookie-based PKCE sessions with Paraglide i18n preserved
- Migrated E2E test infrastructure (SupabaseAdminClient, Mailpit email, Supabase-format datasets)
- Removed Strapi entirely (262 files, 47,524 lines deleted) with thorough codebase cleanup
- Updated CI pipeline (pgTAP job, skill-drift-check, Supabase CLI E2E) and documentation
- Integrated 15 Claude Skills files and merged planning artifacts from parallel branch

### Known Gaps

- 10 E2E tests skipped due to Svelte 5 `pushState` reactivity bug (framework-level issue)
- Phase 37 Plan 03 (FIXME/TODO audit) not formally executed
- `candidate-questions` test dataset lacks `customData.allowOpen = true`

---

## v1.4 Svelte 5 Migration (Candidate App) (Shipped: 2026-03-22)

**Phases completed:** 2 phases, 7 plans, 14 tasks

**Key accomplishments:**

- 10 candidate route files migrated to Svelte 5 runes mode: 3 layouts with snippet children, forgot-password with native onsubmit, questions page with $derived, and 5 simple page runes opt-ins
- 7 candidate auth/preregister pages migrated to Svelte 5 runes with $derived, $effect, $state, and page from $app/state
- Migrated 4 candidate route files (root layout, home, preview, settings) to Svelte 5 runes with $effect, $derived.by(), $state, and snippet children
- 4 most complex candidate route files migrated: profile ($derived.by submit routing), questions layout ($effect redirect/progress), [questionId] (D-07 derivation/effect split), protected layout (D-10 async $effect data-loading)
- Zero legacy Svelte 4 patterns across all 25 candidate route files confirmed; svelte-check reports zero TypeScript errors (120 warnings non-blocking)
- Diagnosed SES email tests as environment issue (conflicting Vite server), fixed hooks.server.ts locale bug, achieved 18/20 candidate E2E tests passing with 2 remaining Vite dev mode streaming issues
- Fixed 2 failing candidate E2E registration tests via API-based ToU workaround, cookie domain transfer, and auth rate limit mitigation -- all 20 candidate tests now pass

---

## v1.3 Svelte 5 Migration (Content) (Shipped: 2026-03-20)

**Phases completed:** 5 phases, 19 plans
**Timeline:** 3 days (2026-03-18 → 2026-03-20)
**Branch:** feat-gsd-roadmap (99 commits, 334 files, +18.2k/-4.3k lines)
**Requirements:** 20/20 satisfied

**Key accomplishments:**

- 98 shared and voter-app leaf components migrated to Svelte 5 runes mode ($props, $derived, $effect, $bindable)
- All container components converted from named slots to snippet props with 39+ route consumer updates
- All voter route pages and layouts migrated from $: reactive statements to $derived/$effect runes
- All TODO[Svelte 5] markers resolved in v1.3 scope; candidate app call sites updated for API changes
- Zero legacy Svelte 4 patterns remaining in voter app routes and shared components
- All 26 voter-app E2E tests passing after full migration with zero TypeScript errors

### Known Gaps

- **Nyquist validation:** Partial across phases 23-26 (phase 24 missing VALIDATION.md)
- **Snippet reactivity bug:** $state mutations in event handlers don't trigger re-render in {#snippet} blocks (likely Svelte 5 core issue)
- **E2E test count:** Requirement stated "92 tests" but voter-app scope is 26 tests (all passing)
- **2 pre-existing test failures:** auth-setup (Strapi timeout), voter-settings category intros (data configuration)

---

## v1.2 Svelte 5 Migration (Infrastructure) (Shipped: 2026-03-18)

**Phases completed:** 7 phases, 14 plans
**Timeline:** 3 days (2026-03-15 → 2026-03-18)
**Branch:** feat-gsd-roadmap (96 commits, 861 files, +29.5k/-6.3k lines)
**Requirements:** 31/31 satisfied

**Key accomplishments:**

- Fresh SvelteKit 2 + Svelte 5 scaffold with native TypeScript, @tailwindcss/vite replacing PostCSS
- Tailwind 4 CSS-first configuration with DaisyUI 5 and full theme token migration from JS to CSS
- Migrated i18n from sveltekit-i18n to Paraglide JS — 740 call sites, compile-time type safety, runtime override wrapper
- Full monorepo dependency bump with Yarn catalog expansion (13 → 30 entries)
- Node 22 migration with Docker, CI, and 92 E2E tests validated end-to-end
- OXC toolchain evaluated and deferred (Svelte template linting not supported)
- Migration cleanup: dead code removal and TypeScript error fixes

### Known Gaps

- **Nyquist validation:** Incomplete across phases (draft/missing VALIDATION.md files)
- **Human testing debt:** Language switching and runtime overrides need live Docker stack testing
- **Svelte 5 runes:** 13 TODO[Svelte 5] markers deferred to content migration milestone

---

## v1.1 Monorepo Refresh (Shipped: 2026-03-15)

**Phases completed:** 6 phases, 15 plans
**Timeline:** 4 days (2026-03-12 → 2026-03-15)
**Branch:** feat-gsd-roadmap (87 commits, 1,717 files, +14.7k/-3.2k lines)
**Requirements:** 23/24 satisfied (VER-04 deferred by user)

**Key accomplishments:**

- Turborepo integration with cached parallel builds and dependency-aware task orchestration
- Monorepo restructured to apps/ + packages/ convention with full Docker/CI/E2E updates
- Changesets for automated versioning, changelogs, and release PRs
- npm publishing readiness — tsup builds, metadata, fresh install verified for 4 packages (@openvaa/core, data, matching, filters)
- Yarn 4.13 with dependency catalogs and Vercel remote caching in CI
- Tech debt cleanup — 9 audit items resolved across pre-commit hooks, version strings, docs

### Known Gaps

- **VER-04**: Changeset bot for PRs — deferred by user (can be installed later via GitHub App)
- **PUB-01**: @openvaa npm org — partial (registry check passed, human must confirm access credentials)
- **Phase 14**: Trusted publishing postponed until after initial manual npm publish

---

## v1.0 E2E Testing Framework (Shipped: 2026-03-12)

**Phases completed:** 7 phases, 31 plans
**Timeline:** 11 days (2026-03-01 → 2026-03-11)
**Branch:** feat-gsd-roadmap (147 commits, 268 files, +31k/-889 lines)
**Requirements:** 56/56 satisfied

**Key accomplishments:**

- Rebuilt Playwright infrastructure: upgrade to 1.58.2, project dependencies, API data management, 53+ testId attributes
- Complete candidate app coverage: auth, registration, profile, questions, settings, app modes (15 requirements)
- Complete voter app journey: landing through results, matching verification, entity details (19 requirements)
- Configuration variant testing: multi-election, constituency, results sections via overlay datasets
- CI pipeline with GitHub Actions, HTML reports, @smoke/@voter/@candidate tagging
- Visual regression and performance benchmarks as opt-in test capabilities

---
