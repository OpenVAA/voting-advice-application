import { fetchAllRows } from '@openvaa/app-shared';
import { z } from 'zod';
import { reportAnswerFailure, reportRpcFailure, rpcRefusalOf } from './adminRpcOutcome';
import { SupabaseImportAdminWriter } from './supabaseImportAdminWriter';
import { SUPABASE_PAGE_SIZE } from '../pageSize';
import type { ResultsSection } from '@openvaa/app-shared';
import type { Json } from '@openvaa/supabase-types';
import type { StoredMember } from '#lib/admin/settings/settingsForm.ts';
import type { AdminRpcRefusal, OutcomeRefusalKey, RefusalType } from './adminRpcOutcome';

/** The columns of a project that its settings pages show. */
const ProjectSettingsSchema = z.object({
  name: z.string(),
  open_for_voters: z.boolean(),
  locales: z.array(z.string()).nullable(),
  default_locale: z.string(),
  status: z.enum(['active', 'suspended', 'archived'])
});

const NomineeSchema = z.object({ confirmed: z.boolean() }).nullable();

/** Confirmed nominations, each with whether the one entity it nominates is confirmed. */
const ConfirmedNominationsSchema = z.array(
  z.object({
    id: z.string(),
    entity_type: z.enum(['candidate', 'organization', 'faction', 'alliance']),
    parent_nomination_id: z.string().nullable(),
    candidates: NomineeSchema,
    organizations: NomineeSchema,
    factions: NomineeSchema,
    alliances: NomineeSchema
  })
);

type ConfirmedNomination = z.infer<typeof ConfirmedNominationsSchema>[number];

/** A project's own settings, and its status, which an account's administrator sets. */
export type ProjectSettings = z.infer<typeof ProjectSettingsSchema>;

/** Texts of the applications by locale, by key; null for one the project does not override. */
export type TextOverrides = Record<string, Record<string, string | null>>;

/** The outcome of a save of settings. `changed`: a setting that the save names has been stored with another value since it was read, and nothing was saved. */
export type SaveSettingsOutcome = { type: 'saved' } | { type: 'changed' } | AdminRpcRefusal;

/** The outcome of a save of app settings. `contestant-limit`: the Contestant App would serve an entity type that it does not serve now, and the project then has more contestants than it may. Nothing was saved. */
export type SaveAppSettingsOutcome = SaveSettingsOutcome | { type: 'contestant-limit' };

/**
 * Supabase implementation of reading and saving the settings of this adapter's project, on the admin's own session. A save names the values it was made against, and the database writes only the changed ones.
 */
export class SupabaseSettingsAdminWriter extends SupabaseImportAdminWriter {
  /**
   * Read the stored app settings as they are, unchecked and without the defaults.
   * @returns The stored object, empty for a project without a row, or a failure.
   */
  async getStoredSettings(): Promise<{ type: 'success'; settings: unknown } | { type: 'failure' }> {
    const { data, error } = await this.scopedFrom('app_settings').select('settings').maybeSingle();
    if (error) {
      reportRpcFailure('app_settings.select', error.code);
      return { type: 'failure' };
    }
    return { type: 'success', settings: data?.settings ?? {} };
  }

  /**
   * Read the project's own settings.
   * @returns The columns, or a failure.
   */
  async getProjectSettings(): Promise<{ type: 'success'; project: ProjectSettings } | { type: 'failure' }> {
    const { data, error } = await this.supabase
      .from('projects')
      .select('name, open_for_voters, locales, default_locale, status')
      .eq('id', this.projectId)
      .maybeSingle();
    if (error) {
      reportRpcFailure('projects.select', error.code);
      return { type: 'failure' };
    }
    const parsed = ProjectSettingsSchema.safeParse(data);
    return parsed.success
      ? { type: 'success', project: parsed.data }
      : reportAnswerFailure('projects.select', parsed.error);
  }

  /**
   * Read which types of entity voters can find in the results: those with a confirmed nomination whose entity, and everything it is under, is confirmed, and for alliances one with such an organization under it.
   * @returns Whether there is one, by type, or a failure.
   */
  async getNominatedTypes(): Promise<
    { type: 'success'; nominated: Record<ResultsSection, boolean> } | { type: 'failure' }
  > {
    let rows: Array<unknown>;
    try {
      rows = await fetchAllRows<unknown>(
        (from, to) =>
          this.scopedFrom('nominations')
            .select(
              'id, entity_type, parent_nomination_id, candidates(confirmed), organizations(confirmed), factions(confirmed), alliances(confirmed)'
            )
            .eq('confirmed', true)
            .order('id')
            .range(from, to),
        { pageSize: SUPABASE_PAGE_SIZE, label: 'nominatedTypes' }
      );
    } catch {
      reportRpcFailure('nominations.select', 'read');
      return { type: 'failure' };
    }
    const parsed = ConfirmedNominationsSchema.safeParse(rows);
    if (!parsed.success) return reportAnswerFailure('nominations.select', parsed.error);
    const byId = new Map(parsed.data.map((row) => [row.id, row]));
    function parentOf({ parent_nomination_id }: ConfirmedNomination): ConfirmedNomination | undefined {
      return byId.get(parent_nomination_id ?? '');
    }
    function isShown(row: ConfirmedNomination | undefined): boolean {
      const entity = row?.candidates ?? row?.organizations ?? row?.factions ?? row?.alliances;
      return !!row && !!entity?.confirmed && (row.parent_nomination_id === null || isShown(parentOf(row)));
    }
    const shown = parsed.data.filter(isShown);
    return {
      type: 'success',
      nominated: {
        candidate: shown.some(({ entity_type }) => entity_type === 'candidate'),
        organization: shown.some(({ entity_type }) => entity_type === 'organization'),
        alliance: shown.some((row) => row.entity_type === 'organization' && parentOf(row)?.entity_type === 'alliance')
      }
    };
  }

  /**
   * Set and remove members of the stored app settings. Every other member is kept.
   * @param expected - The members the save was made against, at least those of `changes`.
   * @param changes - The members to write; one without a `value` is removed.
   */
  async saveAppSettings(expected: Array<StoredMember>, changes: Array<StoredMember>): Promise<SaveAppSettingsOutcome> {
    const { error } = await this.supabase.rpc('admin_save_app_settings', {
      p_project_id: this.projectId,
      p_expected: expected as Json,
      p_changes: changes as Json
    });
    return saveOutcome('admin_save_app_settings', error, ['contestantLimit']);
  }

  /**
   * Set and remove texts of the project's stored translation overrides. Every other text is kept.
   * @param expected - The texts the save was made against, at least those of `changes`.
   * @param changes - The texts to write; null removes one.
   */
  async saveTextOverrides(expected: TextOverrides, changes: TextOverrides): Promise<SaveSettingsOutcome> {
    const { error } = await this.supabase.rpc('admin_save_text_overrides', {
      p_project_id: this.projectId,
      p_expected: expected,
      p_changes: changes
    });
    return saveOutcome('admin_save_text_overrides', error);
  }

  /**
   * Save the project's name, languages and openness to voters.
   * @param expected - The values the save was made against, at least those of `changes`, by column.
   * @param changes - The new values, by column.
   */
  async saveProjectSettings(
    expected: Record<string, unknown>,
    changes: Record<string, unknown>
  ): Promise<SaveSettingsOutcome> {
    const { error } = await this.supabase.rpc('admin_save_project_settings', {
      p_project_id: this.projectId,
      p_expected: expected as Json,
      p_changes: changes as Json
    });
    return saveOutcome('admin_save_project_settings', error);
  }
}

/** What the answer of a save means, where `also` are the refusals only this save can meet. */
function saveOutcome<TKey extends OutcomeRefusalKey = never>(
  call: string,
  error: { code?: string } | null,
  also: ReadonlyArray<TKey> = []
): SaveSettingsOutcome | { type: RefusalType<TKey> } {
  if (!error) return { type: 'saved' };
  const refusal: SaveSettingsOutcome = rpcRefusalOf(error, [
    'rowChanged',
    'invalid',
    'checkViolation',
    'localeNotSupported',
    'forbidden'
  ]);
  if (refusal.type !== 'changed') reportRpcFailure(call, error.code);
  return refusal.type === 'failure' ? rpcRefusalOf(error, also) : refusal;
}
