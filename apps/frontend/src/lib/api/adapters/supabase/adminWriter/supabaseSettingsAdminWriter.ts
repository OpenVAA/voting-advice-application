import { RESULTS_SECTIONS } from '@openvaa/app-shared';
import { z } from 'zod';
import { reportAnswerFailure, reportRpcFailure, rpcRefusalOf } from './adminRpcOutcome';
import { SupabaseImportAdminWriter } from './supabaseImportAdminWriter';
import type { ResultsSection } from '@openvaa/app-shared';
import type { Json } from '@openvaa/supabase-types';
import type { AdminRpcRefusal } from './adminRpcOutcome';

/** The columns of a project that its settings pages show. */
const ProjectSettingsSchema = z.object({
  name: z.string(),
  open_for_voters: z.boolean(),
  locales: z.array(z.string()).nullable(),
  default_locale: z.string(),
  status: z.enum(['active', 'suspended', 'archived'])
});

/** A project's own settings, and its status, which an account's administrator sets. */
export type ProjectSettings = z.infer<typeof ProjectSettingsSchema>;

/** A stored member of the app settings at a path; one without a `value` is not stored. */
export type SettingMember = { path: Array<string>; value?: unknown };

/** Texts of the applications by locale, by key; null for one the project does not override. */
export type TextOverrides = Record<string, Record<string, string | null>>;

/** The outcome of a save of settings. `changed`: a setting that the save names has been stored with another value since it was read, and nothing was saved. */
export type SaveSettingsOutcome = { type: 'saved' } | { type: 'changed' } | AdminRpcRefusal;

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
   * Read which types of entity have a confirmed nomination in the project, which is what the results can list.
   * @returns Whether there is one, by type, or a failure.
   */
  async getNominatedTypes(): Promise<
    { type: 'success'; nominated: Record<ResultsSection, boolean> } | { type: 'failure' }
  > {
    const reads = await Promise.all(
      RESULTS_SECTIONS.map((type) =>
        this.scopedFrom('nominations').select('id').eq('entity_type', type).eq('confirmed', true).limit(1)
      )
    );
    const failure = reads.find(({ error }) => error)?.error;
    if (failure) {
      reportRpcFailure('nominations.select', failure.code);
      return { type: 'failure' };
    }
    return {
      type: 'success',
      nominated: Object.fromEntries(
        RESULTS_SECTIONS.map((type, i) => [type, (reads[i].data?.length ?? 0) > 0])
      ) as Record<ResultsSection, boolean>
    };
  }

  /**
   * Set and remove members of the stored app settings. Every other member is kept.
   * @param expected - The members the save was made against, at least those of `changes`.
   * @param changes - The members to write; one without a `value` is removed.
   */
  async saveAppSettings(expected: Array<SettingMember>, changes: Array<SettingMember>): Promise<SaveSettingsOutcome> {
    const { error } = await this.supabase.rpc('admin_save_app_settings', {
      p_project_id: this.projectId,
      p_expected: expected as Json,
      p_changes: changes as Json
    });
    return saveOutcome('admin_save_app_settings', error);
  }

  /**
   * Read the stored customization as it is, unchecked.
   * @returns The stored object, empty for a project without one, or a failure.
   */
  async getStoredCustomization(): Promise<{ type: 'success'; customization: unknown } | { type: 'failure' }> {
    const { data, error } = await this.scopedFrom('app_settings').select('customization').maybeSingle();
    if (error) {
      reportRpcFailure('app_settings.select', error.code);
      return { type: 'failure' };
    }
    return { type: 'success', customization: data?.customization ?? {} };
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

/** What the answer of a save means. */
function saveOutcome(call: string, error: { code?: string } | null): SaveSettingsOutcome {
  if (!error) return { type: 'saved' };
  const refusal = rpcRefusalOf(error, ['rowChanged', 'invalid', 'checkViolation', 'forbidden']);
  if (refusal.type !== 'changed') reportRpcFailure(call, error.code);
  return refusal;
}
