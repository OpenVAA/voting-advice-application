/**
 * @openvaa/dev-seed — Template-driven dev data generator for OpenVAA.
 *
 * Public API (stable):
 *
 * Runtime values:
 *   - `runPipeline(template, overrides?, ctx?)` — orchestrate all 14 generators in topo order; bridges (fragment, ctx) => Rows overrides with the class-based built-ins; performs post-topo sentinel enrichment.
 *   - `TOPO_ORDER` — generator execution order (questions before candidates, for the answer-emitter seam).
 *   - `Writer` — env-enforced writer with routing.
 *   - `SupabaseAdminClient` — bulk-write base class. Consumed by the tests/subclass.
 *   - `createServiceRoleClient(url, key, options?)` — the one guarded supabase-js service-role client construction; refuses a non-local host unless opted out. The `SupabaseAdminClient` constructor and the E2E specs that need a raw client use it.
 *   - `TEST_PROJECT_ID` — bootstrap project UUID from seed.sql.
 *   - `E2E_PROJECT_ID` — the fixed project the E2E suite owns; deliberately not the bootstrap project.
 *   - `E2E_ACCOUNT_ID` — the account the E2E project belongs to, apart from the default account.
 *   - `resolveE2eProjectId()` — reads the `E2E_PROJECT_ID` override, falling back to that constant; throws on a value colliding with the bootstrap project or on a non-canonical uuid.
 *   - `buildCtx(template)` — fresh ctx factory with seeded faker.
 *   - `validateTemplate(input)` — zod v4 validator with field-path errors.
 *   - `TemplateSchema` — zod schema (re-exported for `.extend()` composition).
 *   - `assertKnownRowProps(data)` — Pass 0 of the write path. Pure: throws on the first unknown or RPC-discarded row property, naming the key, the collection and the row's `external_id`.
 *   - `defaultRandomValidEmit` — the answer-emitter stub. A latent-factor emitter is supplied via `ctx.answerEmitter` (the seam).
 *   - `latentAnswerEmitter` — latent-factor answer emitter factory.
 *     Installed by the pipeline via `ctx.answerEmitter ??= latentAnswerEmitter(template)` — customizable per-sub-step via `ctx.latent` (swappable seam).
 *
 * Built-in templates:
 *   - `BUILT_IN_TEMPLATES` — name => Template for every built-in the CLI resolves. `default`, `e2e/base`, and the `perm-*` / `show-feedback-survey` permutation fixtures.
 *   - `BUILT_IN_OVERRIDES` — name => Overrides, paired 1:1 with the above.
 *     Consulted only after a built-in name matches.
 *   - `defaultTemplate` / `defaultOverrides` — the `default` built-in and its non-uniform candidate / question-type shaping.
 *   - `baseTemplate` — the `e2e/base` canonical Playwright dataset.
 *   - `BASE_APP_SETTINGS` — the `app_settings` object `e2e/base` seeds, exported so specs assert against one copy rather than a hand-maintained second.
 *   - `PERM_BRANDING_THEME` / `PERM_BRANDING_FONT_FAMILY` / `PERM_BRANDING_POSTER_ALT` / `PERM_BRANDING_CONTESTANT_POSTER_ALT` / `PERM_BRANDING_ADMIN_POSTER_ALT` / `PERM_BRANDING_CUSTOMIZATION` — the brand `perm-branding` writes, exported so specs derive their expected values from the template's own inputs.
 *   - `PERM_FRONT_PAGE_PREFIX` / `PERM_FRONT_PAGE_OVERRIDES` / `PERM_FRONT_PAGE_SHARE_ALT` / `PERM_FRONT_PAGE_PARTNERS` / `PERM_FRONT_PAGE_CUSTOMIZATION` — the inputs of `perm-front-page`, for the same reason.
 *   - `PERM_BRANDING_MAIL_APP_NAMES` / `PERM_BRANDING_MAIL_CUSTOMIZATION` — the brand `perm-branding-mail` writes, for the same reason.
 *   - `PERM_CONTENT_PAGES_PREFIX` / `PERM_CONTENT_PAGES_CUSTOMIZATION` / `PERM_QUESTION_WEIGHTS_PREFIX` / `PERM_OPTIONAL_FEATURES_PREFIX` — the inputs of `perm-content-pages`, `perm-question-weights` and `perm-optional-features`, for the same reason.
 *
 * CLI surface (exported so `tests/` drives the same code the CLIs do):
 *   - `resolveTemplate(arg, builtIns)` — built-in-name-first, filesystem-path fallback resolution, validating whatever it returns.
 *   - `runTeardown(prefix, client)` — pure teardown orchestration, no `process.exit` / env reads / stdout writes.
 *   - `assertTeardownPrefix(prefix, callerLabel)` — the 2-character mass-delete guard. Exported so out-of-package callers re-check the SAME invariant instead of keeping a copy that can drift.
 *   - `ALLOWED_TEARDOWN_TABLES` — the 10 tables `bulk_delete` clears.
 *   - `formatSummary(input)` — the post-seed stdout summary.
 *   - `SEED_CLI_USAGE` / `TEARDOWN_USAGE` — the two `--help` texts.
 *
 * Locales:
 *   - `LOCALES` — the supported locale codes the fan-out expands to.
 *   - `fanOutLocales(rows, template, seed)` — 4-locale JSONB expansion; a no-op when `generateTranslationsForAllLocales` is off.
 *
 * app_settings external-id resolution:
 *   - `settingsContainsExternalIdRefs(settings)` — does this settings tree carry any `{ externalId }` shape?
 *   - `resolveAppSettingsExternalIds(...)` — resolve those refs to UUIDs at seed time.
 *
 * Types:
 *   - `Template` — validated template type (`z.infer<typeof TemplateSchema>`).
 *   - `Ctx` — pipeline ctx (seam).
 *   - `AnswerEmitter` — seam function pointer type.
 *   - `Fragment<TRow>` — per-entity template-fragment shape.
 *   - `Overrides` — override map shape.
 *   - `FindDataResult` — admin-client query result (consumed by the tests/subclass).
 *   - `AuthUserRow` — an Auth user as `SupabaseAdminClient.listAuthUsers` returns it (consumed by the tests/subclass).
 *   - `InvitationSeedItem`, `InvitationNominationSeed`, `SeededInvitation` — the argument and return shapes of `SupabaseAdminClient.createInvitations`.
 *   - `TableName` — union of the 14 table names in TOPO_ORDER.
 *   - `LatentHooks` — swappable seam on `ctx.latent`.
 *   - `LocaleCode` — union of the `LOCALES` entries.
 *   - `TemplateCustomization` — the `customization` of an `app_settings` row, its images and font faces named by asset file.
 *   - `SummaryInput` — argument shape of `formatSummary`.
 *   - `TeardownResult` — `{ rowsDeleted, storageRemoved }` from `runTeardown`.
 *
 * Notes:
 *   - Private workspace; no npm publish.
 *   - tsx-only runner; no tsup build step. Consumers import via `"@openvaa/dev-seed": "workspace:^"`; tsx + Turborepo resolve transparently.
 *   - Individual generator classes are NOT re-exported — overrides use the `{ [table]: (fragment, ctx) => Rows }` map shape, not class imports.
 */

// Runtime exports
export { assertKnownRowProps } from './assertKnownRowProps';
export { USAGE as SEED_CLI_USAGE } from './cli/help';
export { resolveTemplate } from './cli/resolve-template';
export { formatSummary } from './cli/summary';
// `ALLOWED_TEARDOWN_TABLES` is exported so the tests/ row-count probe iterates the same ten tables `bulk_delete` clears, rather than keeping a second copy.
export { ALLOWED_TEARDOWN_TABLES, assertTeardownPrefix, runTeardown } from './cli/teardown';
export { TEARDOWN_USAGE } from './cli/teardown-help';
export { buildCtx, SEED_ELECTION_DATE, SEED_REF_DATE, seedElectionDate } from './ctx';
export { defaultRandomValidEmit } from './emitters/answers';
export { latentAnswerEmitter } from './emitters/latent/latentEmitter';
export { fanOutLocales, LOCALES } from './locales';
export { runPipeline, TOPO_ORDER } from './pipeline';
export { resolveAppSettingsExternalIds, settingsContainsExternalIdRefs } from './resolveAppSettingsExternalIds';
export {
  createServiceRoleClient,
  E2E_ACCOUNT_ID,
  E2E_PROJECT_ID,
  resolveE2eProjectId,
  SupabaseAdminClient,
  supabaseSecretKey,
  TEST_PROJECT_ID
} from './supabaseAdminClient';
export { LINK_SENTINELS } from './template/linkSentinels';
export {
  COLLECTION_NON_COLUMNS,
  DENIED_BY_TABLE,
  deniedKeys,
  NON_COLUMN_FIELDS,
  permittedKeys,
  RELATIONSHIP_REFS,
  resolveCollectionName,
  SKIP_COLUMNS_NOT_DENIED,
  SKIP_COLUMNS_SOURCE
} from './template/permittedKeys';
export { TemplateSchema, validateTemplate } from './template/schema';
export {
  BASE_APP_SETTINGS,
  baseTemplate,
  BUILT_IN_OVERRIDES,
  BUILT_IN_TEMPLATES,
  defaultOverrides,
  defaultTemplate,
  PERM_BRANDING_ADMIN_POSTER_ALT,
  PERM_BRANDING_CONTESTANT_POSTER_ALT,
  PERM_BRANDING_CUSTOMIZATION,
  PERM_BRANDING_FONT_FAMILY,
  PERM_BRANDING_MAIL_APP_NAMES,
  PERM_BRANDING_MAIL_CUSTOMIZATION,
  PERM_BRANDING_POSTER_ALT,
  PERM_BRANDING_THEME,
  PERM_CONTENT_PAGES_CUSTOMIZATION,
  PERM_CONTENT_PAGES_PREFIX,
  PERM_FRONT_PAGE_CUSTOMIZATION,
  PERM_FRONT_PAGE_OVERRIDES,
  PERM_FRONT_PAGE_PARTNERS,
  PERM_FRONT_PAGE_PREFIX,
  PERM_FRONT_PAGE_SHARE_ALT,
  PERM_OPTIONAL_FEATURES_PREFIX,
  PERM_QUESTION_WEIGHTS_PREFIX
} from './templates';
export { Writer } from './writer';

// Type exports
export type { TemplateCustomization } from './brandingAssets';
export type { SummaryInput } from './cli/summary';
export type { TeardownResult } from './cli/teardown';
export type { Ctx } from './ctx';
export type { AnswerEmitter } from './emitters/answers';
export type { LatentHooks } from './emitters/latent/latentTypes';
export type { LocaleCode } from './locales';
export type { TableName } from './pipeline';
export type {
  AuthUserRow,
  FindDataResult,
  InvitationNominationSeed,
  InvitationSeedItem,
  SeededInvitation
} from './supabaseAdminClient';
export type { LinkSentinelRule, LinkTarget, SentinelPayload } from './template/linkSentinels';
export type {
  AlliancesFixedRow,
  AppSettingsFixedRow,
  CandidatesFixedRow,
  CollectionKey,
  ConstituenciesFixedRow,
  ConstituencyGroupsFixedRow,
  ElectionsFixedRow,
  ExternalRef,
  FactionsFixedRow,
  FeedbackFixedRow,
  FixedRow,
  GuardedCollectionKey,
  NominationsFixedRow,
  OrganizationsFixedRow,
  PassThroughCollectionKey,
  QuestionCategoriesFixedRow,
  QuestionsFixedRow,
  SentinelValue
} from './template/permittedKeys';
export type { Template } from './template/types';
export type { Fragment, Overrides } from './types';
