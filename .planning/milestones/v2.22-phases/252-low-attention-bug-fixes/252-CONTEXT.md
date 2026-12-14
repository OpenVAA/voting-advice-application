# Phase 252: Low-Attention Bug Fixes - Context

**Gathered:** 2026-12-13
**Status:** Ready for planning
**Mode:** Smart discuss, auto-answered (operator asked for low-attention work). Anything needing a product decision is deferred, not decided.

<domain>
## Phase Boundary

The bugs that need no decision and that existing or slightly extended tests can prove are fixed. Base: this branch at `bbf217057` (akita-ship-wip `42560169a` merged in). Reference full run: `tests/e2e-runs/251-final` (1029/1029, 48.2 min).
</domain>

<decisions>
## Implementation Decisions

### Branch check (SC6), measured 2026-12-13 at `bbf217057`
- D-01: Every todo was checked against `origin/feat/voter-production-readiness` (v2.20), `origin/feat/admin-content-editing` (v2.21), `origin/akita-ship-wip` and `origin/feat/v2.18-contestant-production`. Two checks: `git log --cherry-pick --right-only HEAD...origin/<b> -- <files>`, which finds commits not already in HEAD in patch form, and `git diff HEAD origin/<b> -- <file>`, which shows whether the branch's content actually differs. Akita and v2.18 change none of the files. Of v2.20's listed commits, `424d5744f` (ranking questions) is already in HEAD by content: `packages/dev-seed/src/emitters` and `tests/emitters` are byte-identical. A todo is deferred when a branch really changes a file the fix would touch.
- D-02: No todo in scope is claimed in v2.20's or v2.21's `.planning` (REQUIREMENTS/ROADMAP grep). Two are adjacent to a v2.20 requirement, and both are taken with a note. The intro step list is next to FRONT-02 (phase 223, pending: a list of steps on the front page). The fix stays inside `routes/(voters)/intro/+page.svelte`, so FRONT-02 can reuse it. The Drawer is next to LIVE-03 (phase 226, pending: chips open the entity drawer). The fix is inside `Drawer.svelte`, and the entity drawer is `DrawerHost`, which does not use `Drawer`.
- D-03: Files that the fixes must not touch, because a parallel branch changes them: `apps/frontend/package.json` and `yarn.lock` (v2.20 adds axe-core); `apps/frontend/src/routes/+layout.svelte`; `tests/playwright.config.ts`; `tests/tests/specs/voter/voter-journey.spec.ts`; `tests/tests/fixtures/voter/voter-journey.fixture.ts` (v2.20); `packages/dev-seed/src/templates/default.ts`, `templates/e2e/base.ts`, `templates/e2e/perm/perm-question-video.ts` and `templates/defaults/questions-override.ts` (v2.20); `packages/dev-seed/src/cli/seed.ts`, `cli/help.ts`, `cli/resolve-template.ts`, `src/template/permittedKeys.ts`, `src/template/linkSentinels.ts` and `apps/supabase/scripts/lint-schema.mjs` (v2.21). Any new E2E test goes into a spec file that no branch changes.

### In scope
- D-04 dev-seed whitespace `external_id` (`2026-08-28-dev-seed-whitespace-only-external-id-accepted`): use Option A from the todo, trimming before the emptiness check in `assertFixedRowsCarryExternalId` (`src/template/schema.ts`). Invert the characterization case `boundary: a whitespace-only external_id is currently accepted` in `tests/template.test.ts`; do not delete it. Red first.
- D-05 dev-seed unset `SUPABASE_URL` (`2026-08-29-dev-seed-silent-supabase-url-defaults`, the SUPABASE_URL half): the roadmap fixes the route, which is to fail loudly. The `seed.ts` site from the todo is already gone, and `Writer` throws on an unset URL. What remains is the module-level `process.env.SUPABASE_URL ?? 'http://localhost:54321'` in `src/supabaseAdminClient.ts`. Remove it. The constructor reads `url ?? process.env.SUPABASE_URL` when it is called and throws an error naming `SUPABASE_URL` when the result is unset or blank. `cli/cliEnv.ts` `describeCliError` stops inventing a loopback URL for its message. The `teardown.ts` doc comments that describe the fallback are corrected. Boundary cases: unset, `''` and whitespace; red first.
- D-06 dev-seed multi-choice bounds (`2026-08-24-emitter-multichoice-selection-constraints`): `pickMultipleChoiceIds` (`src/emitters/answers.ts`) and the latent `mapMultiCategorical` honour `minSelections`/`maxSelections` through `getEffectiveSelectionBounds(n, min, max, { min: 1, max: n })` of `@openvaa/data`. That is the rule the app's validator uses, so producer and validator cannot drift. Each question keeps a fixed number of faker reads. `tests/emitters/answers.test.ts` gets the multi-choice contract, red first. Before and after the change, record which built-in templates' seeded output changes, so the E2E runs target the right projects.
- D-07 account-access names the variable (`2026-10-07-174-account-access-log-does-not-name-an-unset-variable`): `describeFailure` in `functions/_shared/failureDetail.ts` keeps a `variable` field only when `code === 'ERR_ENV_UNCONFIGURED'` and the value is a safe token. The three SMTP variables are validated where the link-issue dependencies are built, beside `SITE_URL`, so an incomplete deployment logs `the link issue could not start; no link issued` and creates no user. The no-`await`-before-return property stays as the conformance test pins it. The roadmap's "Deno test" is a test of the function's modules: there is no `deno test` runner in the repo, and the functions' `*.test.ts` run under vitest (`yarn workspace @openvaa/supabase test:unit`), with `deno check` as the typecheck. Red first.
- D-08 pgTAP test 79 (operator addition; phase 250 `deferred-items.md`, 250-02 SUMMARY): in `apps/supabase/supabase/tests/database/67-admin-contestant-reads.test.sql`, the `action LIKE 'link.%'` count is scoped to the test's own project. No other assertion changes. Red first, with a `link.copy` row of another project present.
- D-09 ConstituencySelector `sort_order` (`2026-11-28-constituency-selector-respect-sort-order`): one comparator in `apps/frontend/src/lib/utils/sorting.ts`. It orders by `order` (an explicit order before `Infinity`), then by `byName`'s collator, then by id. Both `MultiConstituencySelector` and `SingleGroupConstituencySelector` use it, and `disableSorting` is kept. It lives in the frontend, not `@openvaa/data`, so no package changes (discretion: moving it into the data package can come later and is not needed for the fix).
- D-10 Drawer (`2026-11-28-drawer-open-on-mount-only-if-isopen`): `Drawer.svelte` opens on mount only when `isOpen` is true. There is no in-app consumer, since `DrawerHost` renders its own dialog, so nothing has to change its default. Component test, red first.
- D-11 override formatting at warn (`2026-11-29-broken-translation-override-logged-at-debug`): in `apps/frontend/src/lib/i18n/overrides.ts`, `log.warn` replaces `log.debug` in `getOverride`'s catch. The context carries the key and the error's name and message, never the params. Test in `i18n/tests/overrides.test.ts`, red first. Validating ICU when the Admin App saves an override is out of scope here: it is an Admin App feature, so the todo records it as a note.
- D-12 cold `/results` (`2026-08-24-cold-results-navigation-crashes-dev-server`): reproduce first, against a fresh dev server and against the adapter-node build, with no cookies. Hit the bare `/results` and the located `/results?...` URL, by HTTP and in a browser. If the process survives every attempt, the todo is closed as done with the evidence and no test is added. If it crashes, the fix guards the cookie adapter's late write in `apps/frontend/src/lib/supabase/server.ts` and is proven by an E2E test in `cold-entry-dataroot.spec.ts` that was red first.
- D-13 intro step list (`2026-08-09-intro-step-list-renders-before-data-ready`): the `<ol data-testid="voter-intro-steps">` renders only once the data root holds the elections it counts. Until then it renders nothing in its place, which is the todo's "gate on readiness" option. The roadmap names this outcome, so no product choice is made here. The E2E test goes into `tests/tests/specs/voter/cold-entry-dataroot.spec.ts` (project `cold-entry-dataroot`, a data-root readiness spec no branch changes). It records every `<li>` count the list shows during a client-side entry home → Start and asserts that only one count is ever seen. Red first.
- D-14 confirm page before hydration (`2026-12-11-210-confirm-page-press-before-hydration`): Continue is disabled until the page has mounted, so a press before hydration posts nothing and the link is not spent. A `<noscript>` submit for the same form keeps the no-script path, which the todo asks to keep. The E2E test goes into `tests/tests/specs/contestant/invitation-landing.spec.ts`. It delays the page's client JavaScript, presses right after the page shows, and asserts that no POST left before hydration and that a press after hydration lands in the app. Red first.

### Deferred (todo stays pending with a dated note)
- D-15 dev-seed election date in the past (`2026-08-28-dev-seed-hardcoded-election-date-is-in-the-past`): 28 sites under `templates/**`. v2.20 changes `default.ts`, `e2e/base.ts` and `perm-question-video.ts`, and the todo still needs its value decision (Option A/B). Take it after the v2.20 restack.
- D-16 `con_` id collision (`2026-08-24-external-id-namespace-collision-con-prefix`): the rename is in `templates/default.ts`, which v2.20 changes (424d5744f, 890145549).
- D-17 `getLinkText` public suffixes and IDNs (`2026-11-28-getlinktext-public-suffix-and-idn`): the fix needs a public-suffix and punycode dependency (`tldts`/`psl`). That is a package choice with a legitimacy check, plus an `apps/frontend/package.json`/`yarn.lock` change, and v2.20 changes both.
- D-18 ICU `TYPE` enum (`2026-11-29-icu-element-types-magic-numbers`): `TYPE` is exported only by `@formatjs/icu-messageformat-parser`. `intl-messageformat` 12.2.1 does not re-export it, so the fix adds a direct dependency to `apps/frontend/package.json`, which v2.20 changes.
- D-19 The `DATABASE_URL` half of the SUPABASE_URL todo (`apps/supabase/scripts/lint-schema.mjs:28`, merged in from the tooling todo): v2.21 changes `lint-schema.mjs`. The todo is closed for its SUPABASE_URL part, and the DATABASE_URL site is split into a new pending todo that carries the reason.

### Proof
- Each fix is test-red-first, then green, with both runs recorded in the SUMMARY.
- E2E per plan: one-project targeted runs `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>`, one per project. Each covers every project whose spec or fixture the plan changes and every project whose tests drive a route, helper or seed path the plan's source change serves. Each plan records its per-project test-count deltas and title pins against `251-final`. The final plan makes the phase's one full run, judged against `251-final` with the summed deltas.
- No migration is planned.

### Claude's Discretion
- Plan split and order (serial, one wave each, executed in the main checkout), the comparator's name, the readiness predicate's exact form, and the noscript markup.
</decisions>

<code_context>
## Existing Code Insights

- dev-seed: `src/template/schema.ts:154` (the guard), `tests/template.test.ts:165-167` (the characterization case), `src/supabaseAdminClient.ts:106` and `:397` (fallback and constructor), `src/cli/cliEnv.ts:9,55`, `src/cli/teardown.ts:10,38,46`, `src/emitters/answers.ts` (`pickMultipleChoiceIds`, `pickRanking`, `rankingBoundsOf`), `src/emitters/latent/project.ts:85` (`mapMultiCategorical`).
- Edge Functions: `_shared/failureDetail.ts` (`describeFailure`, `LogDetail`, `SAFE_LOG_TOKEN`), `_shared/envConfig.ts` (`requireEnv` throws `{ code: 'ERR_ENV_UNCONFIGURED', variable }`), `_shared/mailer.ts` (`smtpEnv`, `sendMail`), `account-access/index.ts` (`linkIssueDeps`, `configuredSiteUrl`, `issueInBackground`).
- Frontend: `lib/utils/sorting.ts` (`byName`, `order` from `@openvaa/data`), `lib/components/constituencySelector/{Multi,SingleGroup}ConstituencySelector.svelte` (`sort()`), `lib/components/modal/drawer/Drawer.svelte:66` (`onMount`), `lib/components/modal/ModalContainer.svelte.test.ts` and `dialogPlatform.testUtils.ts` (the dialog test pattern), `lib/i18n/overrides.ts:54`, `routes/(voters)/intro/+page.svelte:41-55`, `lib/contexts/voter/voterContext.svelte.ts:126-130`, `routes/auth/confirm/+page.svelte` (`use:enhance`, the `primaryActions` snippet), `lib/supabase/server.ts` (`createSupabaseCookieAdapter`).
- E2E: `cold-entry-dataroot.spec.ts` already holds a cold entry to the located `/en/results`; `authConfirmPage.fixture.ts` `pressContinue` waits for hydration.
</code_context>

<specifics>
## Specific Ideas

- Closed todos move to `.planning/todos/completed/` with `resolves_phase: 252`, keeping their `triage:` block and gaining a Resolution section. Deferred todos stay pending with a dated `## Deferred by phase 252 (2026-12-13)` note naming the branch and files.
- Comment hygiene applies to every touched comment (no history, no planning references).
</specifics>

<deferred>
## Deferred Ideas

- D-15 to D-19 above.
- ICU validation of an override when the Admin App saves it (an Admin App feature).
- Moving the order-then-name comparator into `@openvaa/data`.
</deferred>
