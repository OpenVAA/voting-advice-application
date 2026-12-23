# Phase 269: StaticSettings Pruned — Context

**Gathered:** 2026-12-17, in assumptions mode (no discuss-phase: the operator was away)
**Status:** Ready for planning; STATIC-04 and STATIC-05 held (see Held requirements)
**Tip at planning:** `caae60930` (`feat/multi-tenant-foundations` = origin)

<domain>
## Phase Boundary

`StaticSettings` keeps only what is deployment-wide by nature or is a default a project overrides. This phase delivers, now:

- **STATIC-02** `appVersion` stays a static, deployment-wide setting (pinned by a test; documented as deployment-wide).
- **STATIC-03** `dataAdapter.pageSize` leaves `StaticSettings` for one frontend constant, held equal to `max_rows` in `apps/supabase/supabase/config.toml` and in `infra/modules/supabase/hosted-settings.json` by a unit test seen failing on a planted mismatch.
- **STATIC-06** `supportedLocales` is the pool every project's subset is drawn from (every application writer refuses an entry outside it), the static `publisherLogo` key leaves `StaticSettings`, and the overlay docs say which keys are defaults and which are deployment-wide. With `dataAdapter` and `publisherLogo` gone, `StaticSettings` holds exactly `admin`, `appVersion`, `colors`, `font`, `supportedLocales` (success criterion 1).

Held (not planned for implementation): **STATIC-04** (static `colors` are only the default theme) and **STATIC-05** (static `font` is only the default font). They wait on v2.20 BRAND-01/02.

Not in this phase: any multi-project UI; per-project branding itself (v2.20); the mail origin, sender name and reply-to (Phase 270); a migration (none planned at the ★ answers).
</domain>

<decisions>
## Implementation Decisions (assumptions; every real choice is an item of `269-OPERATOR-ROUND.md`, planned at ★)

### Page size (STATIC-03)
- **D-01** The constant is `SUPABASE_PAGE_SIZE = 50000` in a new module `apps/frontend/src/lib/api/adapters/supabase/pageSize.ts`, the folder of both of its readers (`supabaseDataProvider.ts`, 5 reads; `supabaseAdminWriter.ts`, 6 reads). Operator round Q4.
- **D-02** Two checks hold it equal to `max_rows`: (a) a new frontend unit test, `pageSize.parity.test.ts`, that imports the constant and reads `max_rows` from `config.toml` (its `[api]` table) and `api.max_rows` from `hosted-settings.json`; (b) the existing three-way hosted-settings parity guard (`scripts/assert-hosted-settings-parity.mjs`, run by `yarn lint:check`) and the hosted probe (`infra/scripts/probe/expected.mjs`), which read the page size as a text line, are repointed from `staticSettings.ts`'s `dataAdapter` block to the new module. Both are seen failing on a planted mismatch. Operator round Q5.
- **D-03** `dataAdapter` leaves the schema, the shipped defaults and the type. The resolver keeps a named refusal for an overlay that still sets it (Q3).
- **D-04** The comment above `max_rows` in `config.toml` names the frontend constant and the hosted value; its `.planning/` path and its stale "keeps 1000" sentence go (comment hygiene; the hosted value is written by Terraform from `hosted-settings.json`).

### Pool of locales (STATIC-06)
- **D-05** The refusal of a pool-external locale stays in the application tier, **no migration**: `SupabaseAdminWriter.setProjectLocales` already refuses before the request (268-10); `createProject` gains the same check (today it forwards `locales` and `defaultLocale` unchecked, so a pool-external subset reaches `create_project`, whose CHECK tests only the shape). The read tier (`effectiveProjectLocales`) already drops a stored entry outside the pool. The database cannot know the pool: it is compiled from `staticSettings.ts` plus the instance overlay. Operator round Q1.
- **D-06** One pure helper decides "valid subset of the pool" for both writers (the existing `isValidLocaleSubset` in `supabaseAdminWriter.ts`), so the two cannot drift.

### Logo (STATIC-06)
- **D-07** `publisherLogo` leaves `StaticSettings`. `AppLogo` shows the project's app-customization `publisherLogo`, else the bundled OpenVAA logo. The per-project logo tier already exists on this branch (`storedCustomization.schema.ts`, `parseStoredCustomization`). v2.20's static schema has no such key either, so removal moves towards v2.20. Operator round Q2.
- **D-08** An overlay that sets `publisherLogo` or `dataAdapter` fails the build with a message naming the replacement, not only the strict schema's generic unknown-key error (Q3). `deploy-nuortenvaalikone`'s overlay sets only `admin.email` and `supportedLocales` (read 2026-12-17, read-only), so no change is asked of it.

### appVersion (STATIC-02)
- **D-09** No code moves. A test pins that `StaticSettings` has exactly the five top-level keys and that neither the stored settings schema (`StoredSettingsSchema`) nor `DynamicSettings` carries `appVersion`, so it cannot become per project by accident. The docs classify it deployment-wide (it gates every voter's saved data through `requireUserDataVersion`).

### Docs
- **D-10** `instance/README.md`, the static-settings page, the hosted-settings page, the data-API page, the app-customization page, the generated `AppLogo` page and the `CLAUDE.md` data-flow bullet describe the tree as it is after the phase. The overlay docs carry one table: `admin.email` default (a project's explicit contact wins, STATIC-01), `appVersion` deployment-wide, `colors` and `font` the deployment's compiled theme and font (described as they are; the per-project override arrives with the held requirements), `supportedLocales` deployment-wide pool.

### E2E and closing
- **D-11** No E2E spec is added or changed; every plan's expected delta is 0 against `tests/e2e-runs/268-full` (1127, `restack/E2E-EXPECTED.json`). Targeted runs per plan as named in each plan.
- **D-12** Plan 269-05 (orchestrator) makes the full run `269-full` (and `269-full-consent-free`) on the tip after 269-04, judged against `268-full` with delta 0. The phase stays open for STATIC-04/05; when they are planned, their last plan makes another full run. Operator round Q7.

### Claude's Discretion
- Test file names, helper names inside tests, exact error wording (kept to one sentence naming the replacement).
- The order of members inside the rewritten docs pages.
</decisions>

<held>
## Held requirements: STATIC-04, STATIC-05

Checked 2026-12-17: v2.20 BRAND-01 (per-project colours on the first server-rendered paint) and BRAND-02 (per-project fonts) are complete on `origin/feat/voter-production-readiness` (`532b5f947`, Phase 219/220), but **not in this branch's history**: the merge base is `990f5f4ee`, and the branding commits (e.g. `4551e4e61` ColourForm, `b259aee42` FontForm, `0426f2985` branding page) are not ancestors of `HEAD`. ROADMAP says to hold STATIC-04/05 until BRAND-01/02 land on this branch's base, so:

- No plan of this round implements them, and REQUIREMENTS keeps them Pending.
- When a rebase brings BRAND-01/02, plans 269-06 onward are written for them: the per-request theme and font derived from the project's stored inputs with the static `colors`/`font` as defaults, removing any per-instance compiled theme a project cannot override (`apps/frontend/vite.instanceTheme.ts`, the `+layout.svelte` font link and `theme-color` metas), and the per-request theme check AUDIT § 4 asks of phase 219. They close on their own full run.
- Nothing in this round makes that harder: `colors` and `font` keep their schema, defaults and readers.
</held>

<canonical_refs>
## Canonical References

- `.planning/workstreams/multi-tenant/ROADMAP.md` § Phase 269, standing rules, research flag 269
- `.planning/workstreams/multi-tenant/REQUIREMENTS.md` STATIC-01..06
- `.planning/research/multi-tenant/CONFIG-AUDIT.md` rows `logo.*`, `appVersion.*`, `dataAdapter.*`, `instance/staticSettings.json`, § on branding
- `.planning/workstreams/multi-tenant/phases/268-per-project-locale-subsets/268-OPERATOR-ROUND.md` (Q2, Q6, the 269 hand-over)
- `packages/app-shared/src/settings/staticSettings.ts`, `staticSettings.schema.ts`, `resolveStaticSettings.ts` and their tests
- `scripts/assert-hosted-settings-parity.mjs`, `scripts/lib/static-settings.mjs`, `scripts/fixtures/hosted-settings-parity/cases.mjs`, `scripts/tests/hostedSettingsParityGate.test.ts`
- `infra/scripts/probe/expected.mjs`, `infra/scripts/probe/checks.mjs`, `infra/scripts/probe-hosted.test.ts`
- `instance/README.md`, `/home/user/deploy-nuortenvaalikone/instance/staticSettings.json` (read-only)
</canonical_refs>

<specifics>
## Specific notes

- `.planning/research/multi-tenant/config-audit-check.mjs` is a research snapshot, not run by CI; after this phase it would report the removed static rows. It is left as it is (a point-in-time document).
- Pending rebase hand-over (268-13): this workstream's migrations `00038`–`00043` renumber at the next rebase onto v2.21. This phase adds no migration, so it adds nothing to that renumbering.
</specifics>

<deferred>
## Deferred

- STATIC-04, STATIC-05 (held, above).
- A database-side pool (`private.deployment_settings.supported_locales` and SQL refusals): the non-★ answer of Q1.
</deferred>

---

*Phase: 269-staticsettings-pruned*
