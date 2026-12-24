/**
 * @openvaa/dev-seed Writer — orchestrates the write sequence.
 *
 * `Writer` composes `SupabaseAdminClient` (does NOT subclass) and routes pipeline output through the correct admin-client methods:
 *
 *   - `accounts` / `projects` — stripped from payload (bootstrap-only; dev-seed never CREATES rows in those tables). The one exception is `projects.open_for_voters` on an existing project, which the final pass sets through `setProjectOpenForVoters` when a template declares `openForVoters`.
 *   - `feedback` — SKIPPED with a `ctx.logger` warning. Writer uses ONLY the public `SupabaseAdminClient` methods, and no `feedback` helper exists on the admin client. Feedback has no `external_id`, so it is not teardown-friendly either way; a narrow `insertFeedback` helper could be added if demand surfaces.
 *   - `app_settings` — routed through `updateAppSettings` (merge_jsonb_column RPC). Direct `bulk_import` of `app_settings` fails with duplicate-key on the `UNIQUE(project_id)` constraint because `seed.sql` pre-inserts a row. Every row is parsed with the shared `StoredSettingsSchema`, the schema the application reads the stored settings with, before the writer writes anything at all; a row the schema refuses, or whose invalid value it would drop alone, is a defect of the template, and the write stops with the database untouched.
 *   - `app_settings.customization` — the branding. A row that declares it names its assets by file in `BRANDING_ASSETS_DIR`. Pass 0c validates it with `validateStoredCustomization`, its paths stood in for by placeholders, before anything is written; Pass 5b removes the project's old branding objects, uploads the assets, validates again with the real paths and replaces the column whole. A row without the key leaves the column and the branding objects as they are.
 *   - 10 other tables (elections, constituency_groups, constituencies, organizations, alliances, factions, question_categories, questions,
 *     candidates, nominations) — flow through `bulkImport` → `importAnswers`, the two-pass sequence. The `custom_data.video` of every question and question category is parsed with the shared `StoredVideoFieldSchema` first (Pass 0d): a video without caption files must be flagged `noSpeech` and carry a description, and a refused video stops the write with the database untouched.
 *
 * Env enforcement: the constructor reads `SUPABASE_URL` and `SUPABASE_SECRET_KEY` from `process.env` and THROWS with a descriptive error if either is missing. The admin client it then builds refuses a non-local `SUPABASE_URL` unless `WriterOptions.allowRemote` or `DEV_SEED_ALLOW_REMOTE=1` opts out. Env enforcement is intentionally at construction (not at module import) so pure generators remain env-free — `yarn test:unit` can exercise them without an env fixture. Callers that need the write path (the CLI, and the tests/ subclass integration tests) see a loud, actionable error before any admin client is created.
 *
 * Rollback semantics:
 *   - A dataset of at most `BULK_CALL_MAX_ROWS` (1,000) rows, which is every E2E template and the `default` template, goes to `bulk_import` in ONE call, a single PL/pgSQL transaction (SECURITY INVOKER). A mid-collection FK / constraint violation aborts the RPC and nothing commits — the 10 bulk-import tables roll back atomically.
 *   - A larger dataset, such as the `load` template's election-scale candidate list, goes in several calls of at most that many rows (`planImportCalls` in `./bulkCalls`), because one call would outlast a hosted project's `statement_timeout`. Each call is its own transaction: a failed call leaves the calls before it committed, and its error names the call. Re-running the seed completes the write, since `bulk_import` upserts by external id; `seed:teardown` removes it.
 *   - `importAnswers` runs in a SEPARATE transaction. A failure there leaves `bulk_import` rows committed. That is acceptable because generators pre-validate refs in memory, so most orphan-FK cases are caught client-side before the RPC fires.
 *   - `updateAppSettings` runs one `merge_jsonb_column` RPC per row, or two for a row that names a `SETTINGS_REPLACED_WHOLE` member: first a merge that sets that path to `null`, then the row. Each RPC is its own transaction, so a failure between the two leaves that member `null`.
 *   - The settings and the customization are validated before Pass 1, so a refused row writes nothing. Pass 5b removes the old branding objects before it uploads and writes the column, so a failure inside it leaves the column naming removed objects until the next write.
 *   - The settings are parsed before Pass 1, so a refused settings row writes nothing. A question reference that names no question is found only at Pass 5, once the questions are written, so it fails the write after the entity rows are committed.
 *
 * Writer is pure I/O. No generation / randomness / template merging happens here — that is the pipeline's concern.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CustomizationValidationError,
  discardedSettingsPaths,
  formatIssuePath,
  isPlainObject,
  StoredSettingsSchema,
  StoredVideoFieldSchema,
  validateStoredCustomization
} from '@openvaa/app-shared';
import { assertKnownRowProps } from './assertKnownRowProps';
import { resolveBrandingAssets } from './brandingAssets';
import { resolveAppSettingsExternalIds, settingsContainsExternalIdRefs } from './resolveAppSettingsExternalIds';
import { SupabaseAdminClient, supabaseSecretKey } from './supabaseAdminClient';
import type { StoredCustomization } from '@openvaa/app-shared';
import type { PlaceBrandingAsset, TemplateCustomization } from './brandingAssets';

/**
 * Absolute path to the committed portrait assets directory.
 *
 * Resolved once at module load time from `import.meta.url` so the path is stable whether the package is invoked via `yarn db:seed` (root) or `yarn workspace @openvaa/dev-seed seed` (workspace). Thirty `portrait-NN.jpg` files are committed at this location.
 */
const PORTRAITS_DIR = join(dirname(fileURLToPath(import.meta.url)), 'assets', 'portraits');

/**
 * Options passed to the `Writer` constructor.
 *
 *  - `projectId` — defaults to `TEST_PROJECT_ID` (`00000000-0000-0000-0000-000000000001`, the bootstrap project UUID from seed.sql).
 *  - `logger` — sink for writer warnings (currently the feedback-skip notice). Defaults to a no-op so production usage doesn't need to wire one.
 *  - `allowRemote` — permits a non-local `SUPABASE_URL`. Defaults to refusing one.
 */
export interface WriterOptions {
  projectId?: string;
  logger?: (msg: string) => void;
  /** Permit a non-local `SUPABASE_URL` for the service-role client. The seed CLI sets it from `--allow-remote`. */
  allowRemote?: boolean;
}

export class Writer {
  private client: SupabaseAdminClient;
  private logger: (msg: string) => void;

  /**
   * Construct a Writer.
   *
   * THROWS if `SUPABASE_URL` or `SUPABASE_SECRET_KEY` is missing from `process.env`, or if `SUPABASE_URL` is not local and neither `opts.allowRemote` nor `DEV_SEED_ALLOW_REMOTE=1` opts out. Env enforcement at construction means the pure generators stay env-free.
   *
   * @throws Error when `SUPABASE_URL` is missing; the message points to `supabase start`.
   * @throws Error when `SUPABASE_SECRET_KEY` is missing, thrown by {@link supabaseSecretKey}; the message names the retired
   *         variable it replaces and points to `yarn workspace @openvaa/supabase supabase status -o env`.
   * @throws Error when `SUPABASE_URL` is not local and no opt-out is set.
   */
  constructor(opts: WriterOptions = {}) {
    // Fail loudly before any admin client is constructed.
    if (!process.env.SUPABASE_URL) {
      throw new Error(
        'SUPABASE_URL env var is required but not set. ' +
          'Did you forget to run `supabase start`? ' +
          'Expected format: http://127.0.0.1:54321'
      );
    }
    this.client = new SupabaseAdminClient(process.env.SUPABASE_URL, supabaseSecretKey(), opts.projectId, {
      allowRemote: opts.allowRemote
    });
    this.logger = opts.logger ?? (() => {});
  }

  /**
   * Execute the full write path for a pipeline's output.
   *
   * Accepts the raw output of `runPipeline` (`Record<string, Array<Record<string, unknown>>>`).
   *
   * Sequence:
   *   1. Strip routing-exempt tables (`accounts`, `projects`) from the bulk payload.
   *   2. Remove `feedback` and `app_settings` — handled separately.
   *   2b. **Pass 0** — `assertKnownRowProps`, called on the pre-deletion `data` Throws on the first row property the pipeline does not read, or that the RPC's `skip_columns` would discard, naming the key, the collection and the row's `external_id`. Runs on the PRE-DELETION `data`, so `app_settings`, `feedback`, `accounts` and `projects` are guarded rather than silently exempt — see the call site.
   *   2c. **Pass 0b** — every `app_settings` row is parsed with `StoredSettingsSchema`, its question references stood in for by a placeholder id, since the questions are not written yet. A refused row, or one with an invalid value the schema would read as absent, throws, naming the template and each refused path, before anything is written.
   *   2d. **Pass 0c** — every `app_settings` row with its own `customization` key: its asset refs are resolved to placeholder branding paths (each file read, font metrics computed) and the result is validated with `validateStoredCustomization`. A missing or unsafe asset or a refused customization throws, naming the template and, for a refusal, each refused path (for a palette: the scheme, the pair and the ratio), before anything is written.
   *   2e. **Pass 0d** — the `custom_data.video` of every `questions` and `question_categories` row is parsed with `StoredVideoFieldSchema`: a video needs caption files unless it is flagged `noSpeech: true`, and a `noSpeech` video needs a `description`. A refused video throws, naming the template, the collection, the row and each refused path, before anything is written.
   *   3. `bulkImport` — the write of 10 tables: one transaction for a dataset of at most `BULK_CALL_MAX_ROWS` rows, so any collection-level failure rolls back the entire batch; for a larger dataset one transaction per call, as stated under the rollback semantics above.
   *      `bulk_import`'s internal `processing_order` resolves ref sentinels between collections. An election's constituency groups and a constituency group's constituencies travel as the items' link keys, and `bulk_import` writes `election_constituency_groups` and `constituency_group_constituencies` after the constituencies and before the first nomination, in the same transaction. The `_elections` / `_constituencies` sentinels of question categories and questions travel as their scope keys, which `bulk_import` resolves into `election_ids` / `constituency_ids`.
   *   4. `importAnswers` — stitches `candidate.answersByExternalId` → `candidate.answers` JSONB by resolving question external_ids to UUIDs (separate transaction).
   *   5. **Pass 4** — candidate portraits, skipped when `options.portraits` is `false`.
   *   6. **Pass 5** — the question references of every `app_settings` row are resolved to the ids of the questions written by step 3, and `updateAppSettings` writes each row (`merge_jsonb_column` RPC) — routes around the `UNIQUE(project_id)` conflict that `bulk_import` cannot handle for this table. The rows are written as the template states them, not as the schema's parse normalises them.
   *   6b. **Pass 5b** — every `app_settings` row with its own `customization` key: `removeBrandingObjects`, then each asset is uploaded once (`uploadBrandingAsset`), the stored customization is validated again with the real paths, and `replaceAppCustomization` writes it. The column is replaced whole, never merged; `customization: {}` clears it.
   *   7. `feedback` rows are SKIPPED with a logger warning.
   *   8. **Pass 7** — project openness: `setProjectOpenForVoters(options.openForVoters)`, ONLY when the caller passes the template's `openForVoters`. Absent, no `projects` write is issued. Runs last, so a closed project is closed only after every row is in place.
   *
   * @param options.openForVoters - the resolved template's `openForVoters`; both callers (`cli/seed.ts`, the E2E `setupFromTemplate`) pass it, because this method receives rows, not the template.
   * @param options.portraits - the resolved template's `portraits`; `false` skips the portrait pass, absent uploads as usual; both callers pass it.
   * @param options.templateName - the template's name or path, which a refusal of its settings names.
   * @throws Error when an `app_settings` row is refused by `StoredSettingsSchema` or holds a value it would drop, or its customization by `validateStoredCustomization`; nothing is written then.
   * @throws Error when a question's or question category's `custom_data.video` is refused by `StoredVideoFieldSchema`; nothing is written then.
   * @throws Error naming the asset when a branding asset cannot be read or uploaded.
   */
  async write(
    data: Record<string, Array<Record<string, unknown>>>,
    externalIdPrefix = 'seed_',
    options: { openForVoters?: boolean; portraits?: boolean; templateName?: string } = {}
  ): Promise<{ portraits: number }> {
    const bulkData: Record<string, Array<Record<string, unknown>>> = { ...data };

    // strip pass-through tables. `accounts` / `projects` are bootstrapped by seed.sql; dev-seed never writes them.
    delete bulkData.accounts;
    delete bulkData.projects;

    // Hold feedback aside — deliberately out of the write path.
    const feedbackRows = bulkData.feedback;
    delete bulkData.feedback;

    // Hold app_settings aside — routed through updateAppSettings.
    const appSettingsRows = bulkData.app_settings;
    delete bulkData.app_settings;

    // Pass 0: unknown-property guard.
    //
    // ⚠ Deliberately reads `data`, the PRE-DELETION map, not `bulkData`. The four `delete bulkData.*` statements above have already removed `accounts`, `projects`, `feedback` and `app_settings`, so a guard reading `bulkData` here cannot see any of them. `app_settings` is the one that matters: it is a first-class, template-authorable fragment and every built-in template emits exactly one row of it, so reading `bulkData` would leave the guard blind to a collection every single template uses. Guarding `data` covers all twelve template-declarable collections and picks up `accounts` / `projects` for free.
    //
    // Placed above Pass 0b and Pass 1, so nothing reaches `bulkImport`'s two silent-strip rules unrecognised.
    assertKnownRowProps(data);

    // Pass 0b: the settings, parsed before anything is written, so that a template whose settings the schema refuses leaves the database as it was. The question references are resolved to a placeholder: the schema reads them as any string, and the questions are written by Pass 1.
    for (const row of appSettingsRows ?? []) {
      const settings = row.settings;
      if (!settings || typeof settings !== 'object' || Array.isArray(settings)) continue;
      const resolved = resolveAppSettingsExternalIds(settings as Record<string, unknown>, {
        get: () => QUESTION_ID_PLACEHOLDER
      });
      const parsed = StoredSettingsSchema.safeParse(resolved);
      if (!parsed.success) throw new Error(settingsRefusal(options.templateName, row, parsed.error.issues));
      const discarded = discardedSettingsPaths(resolved, parsed.data);
      if (discarded.length > 0)
        throw new Error(
          settingsRefusal(
            options.templateName,
            row,
            discarded.map((path) => ({ path: [path], message: 'Invalid value, which the application would ignore' }))
          )
        );
    }

    // Pass 0c: the customization, resolved against placeholder paths and validated before anything is written.
    const customizationRows = (appSettingsRows ?? []).filter((row) => Object.hasOwn(row, 'customization'));
    for (const row of customizationRows) {
      await this.resolveCustomization(row.customization, options.templateName, placeholderBrandingPath());
    }

    // Pass 0d: the videos of questions and question categories, parsed before anything is written, so that a template with a refused video — one without caption files that is not flagged `noSpeech`, or a `noSpeech` video without a description — leaves the database as it was.
    for (const collection of VIDEO_COLLECTIONS) {
      for (const row of bulkData[collection] ?? []) {
        const customData = row.custom_data;
        if (!isPlainObject(customData) || customData.video === undefined) continue;
        const parsed = StoredVideoFieldSchema.safeParse(customData.video);
        if (!parsed.success) throw new Error(videoRefusal(options.templateName, collection, row, parsed.error.issues));
      }
    }

    // Pass 1: bulk_import (10 tables, one PL/pgSQL transaction).
    await this.client.bulkImport(bulkData);

    // Pass 2: candidate answers — stitches answersByExternalId → answers JSONB.
    await this.client.importAnswers(bulkData);

    // Pass 4: portrait upload, unless the template turns portraits off.
    // Runs AFTER bulkImport (candidates have UUIDs assigned by bulk_import) and BEFORE updateAppSettings. Skips silently if no candidates present; throws on upload/update errors to keep the run atomic.
    const portraits =
      options.portraits === false
        ? 0
        : await this.uploadPortraits(externalIdPrefix, writtenExternalIds(bulkData.candidates));

    // Pass 5: app_settings via merge_jsonb_column.
    // Each row is deep-merged into the stored settings, except that a row naming `contestantApp.servedEntityTypes` replaces the stored map whole (`SETTINGS_REPLACED_WHOLE`), so the project serves exactly the types the row lists.
    // Resolve {externalId: '<id>'} → UUID inside cardContents BEFORE the merge.
    // The questions-table SELECT is gated on a cheap pre-walk, so payloads without externalId references pay zero overhead.
    if (appSettingsRows && appSettingsRows.length > 0) {
      const needsResolution = appSettingsRows.some((row) => settingsContainsExternalIdRefs(row.settings));
      const externalIdToUuid = needsResolution
        ? await this.client.selectQuestionExternalIds()
        : new Map<string, string>();
      const resolvedRows: Array<Record<string, unknown>> = [];
      for (const row of appSettingsRows) {
        const settings = row.settings;
        if (settings && typeof settings === 'object' && !Array.isArray(settings)) {
          resolvedRows.push(resolveAppSettingsExternalIds(settings as Record<string, unknown>, externalIdToUuid));
        }
      }
      for (const resolved of resolvedRows) {
        await this.client.updateAppSettings(resolved);
      }
    }

    // Pass 5b: the customization, its old branding objects removed, its assets uploaded and the column replaced whole.
    for (const row of customizationRows) {
      const removed = await this.client.removeBrandingObjects();
      let uploaded = 0;
      const stored = await this.resolveCustomization(row.customization, options.templateName, (bytes, ext) => {
        uploaded++;
        return this.client.uploadBrandingAsset(bytes, ext);
      });
      await this.client.replaceAppCustomization(stored);
      this.logger(
        `[dev-seed] Writer: customization replaced (${uploaded} branding assets uploaded, ${removed} old objects removed).`
      );
    }

    // Pass 6: feedback — SKIPPED; see the class docblock for why.
    if (feedbackRows && feedbackRows.length > 0) {
      this.logger(
        `[dev-seed] Writer: feedback writes skipped (${feedbackRows.length} rows ignored). ` +
          'Feedback has no external_id column and is not teardown-friendly; direct upsert support may be added later.'
      );
    }

    // Pass 7: project openness — only when the template declares it.
    // Absent means untouched: every template without the slot leaves its project exactly as it found it.
    if (options.openForVoters !== undefined) {
      await this.client.setProjectOpenForVoters(options.openForVoters);
    }

    return { portraits };
  }

  /**
   * Resolve a template's customization with `place` and validate the result with `validateStoredCustomization`.
   *
   * @param customization - The row's `customization` value.
   * @param templateName - The template's name or path, which an error names.
   * @param place - Stores one asset file and returns its storage path.
   * @returns The validated customization in its stored shape.
   * @throws Error naming the template when an asset cannot be resolved or the customization is refused.
   */
  private async resolveCustomization(
    customization: unknown,
    templateName: string | undefined,
    place: PlaceBrandingAsset
  ): Promise<StoredCustomization> {
    let stored: unknown = customization;
    if (customization && typeof customization === 'object' && !Array.isArray(customization)) {
      try {
        stored = await resolveBrandingAssets(customization as TemplateCustomization, place);
      } catch (error) {
        throw new Error(
          `${templateLabel(templateName)} names branding the writer cannot store: ${(error as Error).message}`,
          {
            cause: error
          }
        );
      }
    }
    try {
      return validateStoredCustomization(stored);
    } catch (error) {
      if (error instanceof CustomizationValidationError)
        throw new Error(customizationRefusal(templateName, error), { cause: error });
      throw error;
    }
  }

  /**
   * Upload candidate portraits to Supabase Storage + populate the `candidates.image` JSONB column.
   *
   * Sequence:
   *   1. List portrait files from the committed assets dir, sorted, because `fs.readdirSync` order is platform-specific. Throws if the dir is missing or empty.
   *   2. Select the project's candidates by external_id prefix — `bulk_import` does not return UUIDs inline — and keep only those whose `external_id` this write sent. Another writer's candidate in the same project, which the prefix alone would match whenever the prefix is empty, gets no portrait and takes no place in the cycling, so the written candidates' portraits do not depend on what else the project holds.
   *   3. If no candidates remain, skip silently (templates with count=0 are valid).
   *   4. For each candidate, upload `portraits[i % portraits.length]` to `${projectId}/candidates/${id}/${crypto.randomUUID()}.jpg` and write the image JSONB.
   *      The random UUID name is the convention the application's own uploads use (`supabaseDataWriter.#uploadCandidateFile`), for two reasons: the storage cleanup trigger deletes only object names on its UUID whitelist, and a fixed name would be guessable.
   *      A re-seed therefore uploads a fresh object per candidate, and the cleanup trigger deletes the one the `image` update just unreferenced.
   *
   * Failure modes:
   *   - Missing assets dir → throws `Error('No portrait assets found at ...')`.
   *   - Upload error → rethrown with candidate-scoped message (seed-blocking).
   *   - Update error → rethrown similarly.
   *
   * Determinism:
   *   - Written candidates sorted by `external_id` ascending (SQL `ORDER BY`) so cycling is stable across runs.
   *   - Portrait filenames sorted alphabetically (`fs.readdirSync` order is platform-specific).
   *   - Cycling is simple `i % N` — reproducible. The object NAMES are random by design; which portrait a candidate gets is not.
   *
   * Runs AFTER `bulkImport` (candidates have UUIDs assigned by `bulk_import`) and BEFORE `updateAppSettings`.
   *
   * @param externalIdPrefix - the prefix the write's external ids carry; it narrows the selection query.
   * @param written - the `external_id`s of the candidates this write sent; only these get a portrait.
   * @returns number of portraits uploaded (consumed by the CLI summary).
   */
  private async uploadPortraits(externalIdPrefix: string, written: ReadonlySet<string>): Promise<number> {
    // 1. Enumerate portrait files (sorted for determinism).
    let portraitFiles: Array<string>;
    try {
      portraitFiles = readdirSync(PORTRAITS_DIR)
        .filter((f) => /^portrait-\d{2}\.jpg$/.test(f))
        .sort();
    } catch (err) {
      throw new Error(
        `Failed to read portrait assets at ${PORTRAITS_DIR}: ${(err as Error).message}. ` +
          'Run `yarn workspace @openvaa/dev-seed tsx scripts/download-portraits.ts` to populate the pool.',
        { cause: err }
      );
    }
    if (portraitFiles.length === 0) {
      throw new Error(
        `No portrait assets found at ${PORTRAITS_DIR}. ` +
          'Run `yarn workspace @openvaa/dev-seed tsx scripts/download-portraits.ts` to populate the pool.'
      );
    }

    // 2. Select candidates — bulk_import does not return UUIDs — and keep the written ones, in the selection's order.
    const candidates = (await this.client.selectCandidatesForPortraitUpload(externalIdPrefix)).filter((c) =>
      written.has(c.external_id)
    );

    // 3. Skip silently if no candidates (valid for count=0 templates).
    if (candidates.length === 0) {
      return 0;
    }

    // 4. Upload each portrait + write image JSONB (sequential — keeps order
    //    deterministic + error messages candidate-scoped; Promise.all would interleave logs and reshuffle cycling).
    let uploaded = 0;
    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      const portraitFile = portraitFiles[i % portraitFiles.length];
      const bytes = readFileSync(join(PORTRAITS_DIR, portraitFile));
      const path = await this.client.uploadPortrait(cand.id, cand.external_id, `${crypto.randomUUID()}.jpg`, bytes);
      // WCAG 2.1 AA: alt MUST be populated. Fall back to external_id when both names are empty so the field is never blank.
      const nameAlt = `${cand.first_name ?? ''} ${cand.last_name ?? ''}`.trim();
      const alt = nameAlt.length > 0 ? nameAlt : cand.external_id;
      await this.client.updateCandidateImage(cand.id, cand.external_id, { path, alt });
      uploaded++;
    }
    return uploaded;
  }
}

/**
 * The `external_id`s of the candidate rows a write sends.
 *
 * @param rows - the write's `candidates` rows, absent when it writes none.
 */
function writtenExternalIds(rows: Array<Record<string, unknown>> | undefined): Set<string> {
  const ids = new Set<string>();
  for (const row of rows ?? []) if (typeof row.external_id === 'string') ids.add(row.external_id);
  return ids;
}

/**
 * What every question reference of an `app_settings` row stands for while the row is parsed before the first write: the questions have no ids yet, and the schema reads a question reference as any string.
 */
const QUESTION_ID_PLACEHOLDER = '00000000-0000-0000-0000-000000000000';

/**
 * A `place` callback that stores nothing and returns a placeholder branding path, distinct per call, of the shape `validateStoredCustomization` accepts. Pass 0c validates with these paths because the real ones exist only once the assets are uploaded.
 * @returns The callback.
 */
function placeholderBrandingPath(): PlaceBrandingAsset {
  let index = 0;
  return async (_bytes, ext) =>
    `00000000-0000-4000-8000-000000000000/project/branding/00000000-0000-4000-8000-${(index++).toString(16).padStart(12, '0')}.${ext}`;
}

/**
 * How a message names the template.
 * @param templateName - the template's name or path, when the caller gave it.
 * @returns The label.
 */
function templateLabel(templateName: string | undefined): string {
  return templateName ? `Template '${templateName}'` : 'The template';
}

/**
 * The message a refused customization fails the write with: the template and the validator's message, which names every refused path.
 * @param templateName - the template's name or path, when the caller gave it.
 * @param error - the validator's error.
 * @returns the message.
 */
function customizationRefusal(templateName: string | undefined, error: CustomizationValidationError): string {
  return (
    `${templateLabel(templateName)} writes an app_settings customization that validateStoredCustomization refuses, ` +
    `so nothing was written. ${error.message}. Correct the template.`
  );
}

/** The collections whose rows may carry a video in `custom_data.video`. */
const VIDEO_COLLECTIONS = ['questions', 'question_categories'] as const;

/**
 * The message of a refused `custom_data.video`: the template, the collection, the row and each refused path.
 */
function videoRefusal(
  templateName: string | undefined,
  collection: (typeof VIDEO_COLLECTIONS)[number],
  row: Record<string, unknown>,
  issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>
): string {
  const template = templateName ? `Template "${templateName}"` : 'The template';
  const rowName = typeof row.external_id === 'string' ? ` "${row.external_id}"` : '';
  const refused = issues.map((issue) => `${formatIssuePath(issue)}: ${issue.message}`).join('; ');
  return `${template}: ${collection} row${rowName} has an invalid custom_data.video: ${refused}`;
}

/**
 * The message a refused `app_settings` row fails the write with: the template, the row and every refused path with the schema's reason.
 *
 * @param templateName - the template's name or path, when the caller gave it.
 * @param row - the refused row.
 * @param issues - the schema's issues for the row.
 * @returns the message.
 */
function settingsRefusal(
  templateName: string | undefined,
  row: Record<string, unknown>,
  issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>
): string {
  const template = templateLabel(templateName);
  const rowName = typeof row.external_id === 'string' ? ` '${row.external_id}'` : '';
  const refused = issues.map((issue) => `${formatIssuePath(issue)}: ${issue.message}`).join('; ');
  return (
    `${template} writes app_settings row${rowName} with settings the shared StoredSettingsSchema refuses, ` +
    `so nothing was written: ${refused}. Correct the template; the application reads the stored settings with this schema.`
  );
}
