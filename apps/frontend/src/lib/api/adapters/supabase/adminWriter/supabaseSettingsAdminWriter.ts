import { fetchAllRows } from '@openvaa/app-shared';
import { z } from 'zod';
import { isMarkedStep } from '#lib/admin/setup/gettingStarted.ts';
import { reportAnswerFailure, reportRpcFailure, rpcRefusalOf } from './adminRpcOutcome';
import { SupabaseImportAdminWriter } from './supabaseImportAdminWriter';
import { SUPABASE_PAGE_SIZE } from '../pageSize';
import type { ResultsSection } from '@openvaa/app-shared';
import type { Json } from '@openvaa/supabase-types';
import type { StoredMember } from '#lib/admin/settings/settingsForm.ts';
import type { MarkedStep } from '#lib/admin/setup/gettingStarted.ts';
import type { AdminRefusal } from '#lib/api/base/adminWriter/outcomes.type.ts';
import type {
  ProjectSettings,
  SaveAppSettingsOutcome,
  SaveSettingsOutcome,
  SettingsAdminWriter,
  TextOverrides
} from '#lib/api/base/adminWriter/settings.type.ts';
import type { OutcomeRefusalKey, RefusalType } from './adminRpcOutcome';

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

/**
 * Supabase implementation of reading and saving the settings of this adapter's project, on the admin's own session. A save names the values it was made against, and the database writes only the changed ones.
 */
export class SupabaseSettingsAdminWriter extends SupabaseImportAdminWriter implements SettingsAdminWriter {
  async getStoredSettings(): Promise<{ type: 'success'; settings: unknown } | { type: 'failure' }> {
    const { data, error } = await this.scopedFrom('app_settings').select('settings').maybeSingle();
    if (error) {
      reportRpcFailure('app_settings.select', error.code);
      return { type: 'failure' };
    }
    return { type: 'success', settings: data?.settings ?? {} };
  }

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

  async saveAppSettings(expected: Array<StoredMember>, changes: Array<StoredMember>): Promise<SaveAppSettingsOutcome> {
    const { error } = await this.supabase.rpc('admin_save_app_settings', {
      p_project_id: this.projectId,
      p_expected: expected as Json,
      p_changes: changes as Json
    });
    return saveOutcome('admin_save_app_settings', error, ['contestantLimit']);
  }

  async saveTextOverrides(expected: TextOverrides, changes: TextOverrides): Promise<SaveSettingsOutcome> {
    const { error } = await this.supabase.rpc('admin_save_text_overrides', {
      p_project_id: this.projectId,
      p_expected: expected,
      p_changes: changes
    });
    return saveOutcome('admin_save_text_overrides', error);
  }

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

  async saveSettingsTogether(
    app: { expected: Array<StoredMember>; changes: Array<StoredMember> } | null,
    project: { expected: Record<string, unknown>; changes: Record<string, unknown> } | null
  ): Promise<SaveAppSettingsOutcome> {
    const { error } = await this.supabase.rpc('admin_save_settings', {
      p_project_id: this.projectId,
      p_app_expected: (app?.expected ?? null) as Json,
      p_app_changes: (app?.changes ?? null) as Json,
      p_project_expected: (project?.expected ?? null) as Json,
      p_project_changes: (project?.changes ?? null) as Json
    });
    return saveOutcome('admin_save_settings', error, ['contestantLimit']);
  }

  async getMarkedSteps(): Promise<{ type: 'success'; steps: Array<MarkedStep> } | { type: 'failure' }> {
    const { data, error } = await this.supabase
      .from('projects')
      .select('getting_started_done')
      .eq('id', this.projectId)
      .maybeSingle();
    if (error) {
      reportRpcFailure('projects.select', error.code);
      return { type: 'failure' };
    }
    const parsed = z.object({ getting_started_done: z.array(z.string()) }).safeParse(data);
    return parsed.success
      ? { type: 'success', steps: parsed.data.getting_started_done.filter(isMarkedStep) }
      : reportAnswerFailure('projects.select', parsed.error);
  }

  async markStep(step: MarkedStep, done: boolean): Promise<{ type: 'saved' } | AdminRefusal> {
    const { error } = await this.supabase.rpc('mark_getting_started_step', {
      p_project_id: this.projectId,
      p_step: step,
      p_done: done
    });
    if (!error) return { type: 'saved' };
    reportRpcFailure('mark_getting_started_step', error.code);
    return rpcRefusalOf(error, ['invalid', 'checkViolation', 'forbidden']);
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
