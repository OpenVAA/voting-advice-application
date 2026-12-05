# Disposition — group C-frontend-lib (slice 06)

Slice 06, `ship/v2.17-06-frontend-lib`, pathspecs `apps/frontend/src/lib apps/frontend/src/params`.
Diff `origin/akita-ship-wip...HEAD`, taken at `515aaba92`.

| Slice | Changed files | Skipped (import-only) | Reviewed |
| ----- | ------------- | --------------------- | -------- |
| 06    | 524           | 321                   | 203      |

Applied to the 203: the checklist's general list, § Supabase Adapter on `api/adapters/supabase/`, the
`components` skill (runes conventions, `concatClass`, context reactivity) on the `.svelte` files and the
context consumers, CLAUDE.md § Comment Hygiene, § Context Destructuring Rule, § Results Navigation
Invariants and the `PUBLIC_PROJECT_ID` no-fallback rule. In the reviewed files, the only lines that
change and are not the subpath-import rewrite are the SvelteKit 3 API moves (`$app/env`,
`$app/env/{public,private}` through `#lib/utils/publicEnv.ts` / `#lib/server/privateEnv.ts`, `resolve`,
`data-sveltekit-reset`, `shallow` navigations, `error(status, message)`), the anon-to-publishable key
rename with `resolvePublishableKey` and `isPrivilegedKey`, the instance message overlay
(`i18n/utils/instanceMessages.ts`, `messageCatalog.ts`), the static fallback logo in `AppLogo`, the
`select-multiple` fix in `Input`, `shutdownExit`, the identity-provider claim-agreement test and the
matchers moved from `src/params/` to `lib/routes/matchers/`.

## Findings

| File : anchor | Checklist item / rule | Disposition |
| ------------- | --------------------- | ----------- |
| `api/adapters/supabase/utils/parseOutcome.type.ts` : `ParseOutcome` docblock, "never an empty value that means two things" | Comment Hygiene: planning reference (requirement / decision ids) and historical narrative, left beside the line the hygiene pass edited | fixed `888cd0551` |
| `api/utils/auth/providers/requireConfigured.ts` : "Why this exists at all" | Comment Hygiene: a `.planning/debug/` path and "used to" narrative in shipped source | fixed `888cd0551` |
| `layouts/tests/noRelativeLayoutImports.test.ts` : module docblock | Comment Hygiene: "used to live in", "was found by running this guard before the rewrite", a requirement id in the heading | fixed `888cd0551` |
| `components/input/__tests__/SpreadInputHarness.svelte` : `const inputProps = $derived(` | Comment present only where needed: a `svelte-ignore state_referenced_locally` over a `$derived` that raises no warning (compiled to confirm: the two other directives suppress real warnings, this one nothing) | fixed `888cd0551` |
| `api/adapters/supabase/{adminWriter,dataProvider,dataWriter}/*.test.ts`, `supabaseAdapter.concurrency.test.ts`, `supabaseAdapter.test.ts`, `api/utils/auth/providers/{authorize-fail-closed,signicat}.test.ts` : "Mock $app/env/public before any imports" and siblings | A comment describes the code as it is: the specs mock `#lib/utils/publicEnv.ts` / `#lib/server/privateEnv.ts`, the comments named the SvelteKit module (a codemod renamed the old module name in the comment, not to the mocked one) | fixed `7ecaee3f3` |
| `utils/logLevel.test.ts` : `captureEntryPointRecords`, the `reason:` comment over `Reflect.deleteProperty` | A comment describes the code as it is: the record is now `Record<string, string \| undefined>`, so `delete` type-checks and the stated reason was false; uses `delete` | fixed `7ecaee3f3` |
| `components/preventNavigation/PreventNavigation.svelte`, `contexts/layout/layoutContext.svelte.ts`, `dynamic-components/logoutButton/LogoutButton.svelte` (and, in slice 07, `routes/+layout.svelte`) : `shallow && type === 'goto'` | No repeated code: the same predicate is written at 8 sites across slices 06 and 07, with no statement anywhere of why a shallow `goto` is skipped but a shallow `popstate` is not | decision-needed: extract one documented helper (e.g. `isShallowGoto(navigation)` in `#lib/utils/`) and use it at all 8 sites, which touches slice 07's `routes/+layout.svelte` (another sweeper's paths); or keep the 8 inline checks and add the why at one of them; or leave as is |
| `dynamic-components/appLogo/AppLogo.svelte` : `const inverseSrc = $derived(logo?.urlDark ?? logo?.url)` | Behaviour matches its documentation: the docstring promises an `invert` filter when no dark logo is supplied, but `inverseSrc` falls back to `url`, so `logoSrc && !inverseSrc` is never true and the filter never applies (pre-existing behaviour, kept by the branch's rewrite of these lines) | decision-needed: make `inverseSrc` `logo?.urlDark` alone so a logo with no dark variant is inverted in dark mode as documented (visible change for every deployment with a publisher or static logo and no `urlDark`); or keep the behaviour and correct the docstring (and the generated docs page) to say the same file is shown in both modes |
| `i18n/utils/instanceMessages.ts` : `defaultLocaleOf` | No repeated code: the "the `isDefault` locale, otherwise the first" rule now exists four times (`defaultLocaleOf`, the loop in `i18n/init.ts`, `LocalServerDataProvider`'s constructor, `storedAnswers.schema.ts` in app-shared). The four agree, because `staticSettings.schema.ts` refuses more than one `isDefault` | decision-needed: move one `defaultLocaleCode(supportedLocales)` into `@openvaa/app-shared` (slice 02; `paraglide.options.ts` already imports app-shared, so the config-loader constraint does not stop it) and use it at all four; or leave the new copy, documented as following `init.ts` |
| Pre-existing comments, unchanged by the branch or changed only by the subpath rewrite: `_guards/eslint-adapter-boundary-guard.test.ts` (REVIEW-ADP-06, D-F4, `157-14`), `api/README.md` § the four modules (`157.2-07`, ruling D11, "used to"), `api/adapters/supabase/supabaseAdapter.concurrency.test.ts` (D11, `157.2-RESEARCH.md`, `157.2-01/02`, `162.1-07`), `api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts` (162.1 D-16, `157.1-03`, D-07/D-08, spike 030/026 not in the bare form, `157-04`), `api/adapters/supabase/utils/parseOutcome.type.ts` (`157.1-04` in the `ParseSource` docblock, T-157-17), `components/input/Input.svelte.test.ts` (Phase 159 criterion 2, D-H2), `server/admin/features/adminJobLifetime.test.ts` (C4, B4(a), E1(a), D11, `157.2-01/06`, the ledger file, "the plan's acceptance criterion"), `routes/routeConsistency.test.ts` (REVIEW-RT-04) | Comment Hygiene: planning references beyond the bare form and historical narrative | decision-needed: these comments are not added or changed by the branch (or only by the mechanical subpath rewrite), so the sweep brief puts them outside this pass; sweep them now on the source branch (about 30 comment blocks in 8 files, heaviest in the two concurrency/job-lifetime specs), or leave them for a later hygiene pass |
| `lib/supabase/publishableKey.ts`, `utils/privilegedKey.ts`, `server/startup/requiredEnv.ts` : the publishable-key checks | OWASP A05 / secret exposure | not-a-finding: one shape test (`isPrivilegedKey`) shared by the client factories and the start-up rule; refusals name the variable and never the value, and both behaviours are asserted |
| `server/startup/requiredEnv.test.ts` and `supabase/publishableKey.test.ts` : `jwtWithPayload` | No repeated code | not-a-finding: a three-line fixture local to two specs of different modules; a shared test module for it would be heavier than the copy |
| `i18n/utils/instanceMessages.ts` : `listInstanceMessageFiles`, `validateInstanceMessages` | OWASP A01/A03 (path handling, injected markup) | not-a-finding: symbolic links refused, file names checked against the compiled locales, every override must keep the base message's placeholder set and HTML tag set; all asserted in `instanceMessages.test.ts` |
| `api/utils/auth/providers/claimConfigAgreement.test.ts` : the computed-URL import of `claimConfig.ts` | Strict TypeScript | not-a-finding: typed through a local `ClaimConfigModule` interface, no `any`; the computed URL keeps the Deno module out of the frontend's program, as its docblock says |
| `dynamic-components/entityCard/EntityCard.svelte` : `data-sveltekit-reset={keepScroll ? 'false' : undefined}` | Results Navigation Invariants; framework API | not-a-finding: SvelteKit 3.4 replaces `data-sveltekit-noscroll` with `data-sveltekit-reset="false"` (it warns on the old one); no `view-transition-name` or tracked URL read is added anywhere in the slice |
| `dynamic-components/appLogo/AppLogo.svelte` : `const { appCustomization, darkMode, t } = getAppContext()` | Context Destructuring Rule | not-a-finding: `appCustomization` and `darkMode` are handles read through `.current` inside `$derived`, and `t` is a stable reference; pre-existing |
| `dynamic-components/appLogo/AppLogo.svelte` : `t('dynamic.appName')`; docs for `staticSettings.logo` and the instance message overlay | Localisation; documentation of new settings | not-a-finding: the key exists in every catalogue's `dynamic.json`; `staticSettings.logo` is documented on the type and the overlay in the developers' guide (configuration intro, static settings, locale resolution, supported locales) |
| `routes/buildRoute.ts`, `api/base/universalDataWriter.ts` : `resolveRoute` to `resolve` | Behaviour preserved | not-a-finding: `resolve` adds `paths.base`, and `kit.config.js` sets none |
| `api/adapters/supabase/` (§ Supabase Adapter) | Mixin with `init({ fetch })`, `COLUMN_MAP`/`PROPERTY_MAP`, `safeGetSession` | not-a-finding: the slice changes in the adapter are the key rename in spec mocks and import paths; no class, row mapping or guard changes |

## Checks run on what was touched

- `yarn prettier --check` and `eslint` on the 12 touched files: exit 0 / 0.
- `vitest run` of the touched specs plus `Input.selectMultiple` (13 files, 564 tests): exit 0.
- `yarn workspace @openvaa/frontend typecheck`: exit 0, 0 errors, 0 warnings.
- `yarn assert:comment-hygiene`: 0 violations after `888cd0551`; at `7ecaee3f3` it reports 1 violation in `infra/scripts/probe-hosted.test.ts`, which is not in this slice (another sweeper's file, in progress).

## Blind spots

No E2E and no browser run (excluded by the brief), so the visual and keyboard behaviour of the touched
components (`AppLogo`'s tiers, `Input` select-multiple, `PreventNavigation`/`LogoutButton` on shallow
navigations, `EntityCard`'s kept scroll and focus under `data-sveltekit-reset="false"`) is judged from
source and unit tests only; the WCAG items rest on the existing axe scans, which the collective run will
exercise. The 321 import-only files were not read (slice 01's mechanical check owns them). Comment
hygiene was judged by reading the added and changed comments and a grep for the reference forms; the
pre-existing residue in unchanged comments is listed above, not swept.
