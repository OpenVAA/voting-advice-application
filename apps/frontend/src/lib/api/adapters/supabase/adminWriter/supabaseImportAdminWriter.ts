import { fetchAllRows } from '@openvaa/app-shared';
import { z } from 'zod';
import { reportAnswerFailure, reportRpcFailure, rpcRefusalOf } from './adminRpcOutcome';
import { structureRefusalOf } from './supabaseCollectionAdminWriter';
import { SupabaseNominationAdminWriter } from './supabaseNominationAdminWriter';
import { SUPABASE_PAGE_SIZE } from '../pageSize';
import { CONFIRM_ANSWER_CHANGE } from '../utils/refusalCodes';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { Json } from '@openvaa/supabase-types';
import type { PostgrestError } from '@supabase/supabase-js';
import type {
  CollectionRowVersion,
  ImportCommit,
  ImportRowVersion
} from '#lib/admin/collections/import/importPlan.type.ts';
import type { InvitationMode } from '#lib/admin/contestants/invitationModes.ts';
import type {
  EntityReachOutcome,
  ImportAdminWriter,
  ImportEntitiesOutcome,
  NominationRowsOutcome
} from '#lib/api/base/adminWriter/imports.type.ts';

const NominationRowSchema = z.object({
  id: z.string(),
  updated_at: z.string(),
  candidate_id: z.string().nullable(),
  organization_id: z.string().nullable(),
  faction_id: z.string().nullable(),
  alliance_id: z.string().nullable(),
  election_id: z.string(),
  constituency_id: z.string(),
  election_round: z.number().nullable(),
  election_symbol: z.string().nullable(),
  confirmed: z.boolean(),
  parent_nomination_id: z.string().nullable(),
  requests_parent: z.string().nullable()
});

const ServedTypeSchema = z.enum(['candidate', 'organization']) satisfies z.ZodType<ServedEntityType>;

const EntityReachSchema = z.object({
  modes: z.record(ServedTypeSchema, z.array(z.enum(['email', 'code']) satisfies z.ZodType<InvitationMode>)),
  reached: z.array(
    z.object({ type: ServedTypeSchema, external_id: z.string(), account: z.boolean(), email: z.string().nullable() })
  )
});

const EntityImportResultSchema = z.object({
  created: z.number(),
  updated: z.number(),
  nominations: z.number(),
  invited: z.number(),
  codes: z.array(z.object({ type: ServedTypeSchema, external_id: z.string(), code: z.string() }))
});

/**
 * Supabase implementation of what an export and an import of entities need beyond their rows: every nomination, who can already be reached, and the writes of an import in one transaction.
 */
export class SupabaseImportAdminWriter extends SupabaseNominationAdminWriter implements ImportAdminWriter {
  async listNominationRows(): Promise<NominationRowsOutcome> {
    let rows: Array<unknown>;
    try {
      rows = await fetchAllRows<unknown>(
        (from, to) =>
          this.scopedFrom('nominations')
            .select(
              'id, updated_at, candidate_id, organization_id, faction_id, alliance_id, election_id, constituency_id, election_round, election_symbol, confirmed, parent_nomination_id, requests_parent:custom_data->>requestedParentOrganization'
            )
            .order('id')
            .range(from, to),
        { pageSize: SUPABASE_PAGE_SIZE, label: 'listNominationRows' }
      );
    } catch {
      reportRpcFailure('nominations.select', 'read');
      return { type: 'failure' };
    }
    const parsed = NominationRowSchema.array().safeParse(rows);
    return parsed.success
      ? { type: 'success', rows: parsed.data }
      : reportAnswerFailure('nominations.select', parsed.error);
  }

  async getEntityReach(): Promise<EntityReachOutcome> {
    const { data, error } = await this.supabase.rpc('admin_entity_reach', { p_project_id: this.projectId });
    if (error) {
      reportRpcFailure('admin_entity_reach', error.code);
      return rpcRefusalOf(error, ['forbidden']);
    }
    const parsed = EntityReachSchema.safeParse(data);
    return parsed.success
      ? { type: 'success', reach: parsed.data }
      : reportAnswerFailure('admin_entity_reach', parsed.error);
  }

  importEntities(commit: Pick<ImportCommit, 'items' | 'versions'>): Promise<ImportEntitiesOutcome> {
    return importOutcome(
      'admin_import_entities',
      this.supabase.rpc('admin_import_entities', { p_project_id: this.projectId, ...argumentsOf(commit) })
    );
  }

  importProject(commit: ImportCommit): Promise<ImportEntitiesOutcome> {
    const write = this.supabase.rpc('admin_import_project', { p_project_id: this.projectId, ...argumentsOf(commit) });
    if (commit.confirmed.length > 0) write.setHeader(...CONFIRM_ANSWER_CHANGE);
    return importOutcome('admin_import_project', write);
  }
}

/** The items and versions as an import function takes them. */
function argumentsOf({ items, versions }: Pick<ImportCommit, 'items' | 'versions'>): {
  p_data: Json;
  p_versions: Json;
} {
  return { p_data: items as Json, p_versions: versions.filter(isRowOfCollection) as Json };
}

/** What the answer of an import function means. */
async function importOutcome(
  call: 'admin_import_entities' | 'admin_import_project',
  answer: PromiseLike<{ data: unknown; error: PostgrestError | null }>
): Promise<ImportEntitiesOutcome> {
  const { data, error } = await answer;
  if (error) {
    reportRpcFailure(call, error.code);
    const refusal = rpcRefusalOf(error, [
      'answersInvalidated',
      'unconfirmed',
      'incomplete',
      'parentUnconfirmed',
      'testMarkMismatch',
      'contestantLimit',
      'parentRequired',
      'shapeRefused',
      'modeNotAllowed'
    ]);
    if (
      refusal.type === 'changed' ||
      refusal.type === 'answersInvalidated' ||
      refusal.type === 'incomplete' ||
      refusal.type === 'parent-unconfirmed' ||
      refusal.type === 'contestant-limit'
    )
      return { type: refusal.type };
    if (refusal.type !== 'failure') return { type: 'invalid' };
    return structureRefusalOf(error, ['rowChanged', 'forbidden', 'parentCycle']);
  }
  const parsed = EntityImportResultSchema.safeParse(data);
  return parsed.success ? { type: 'imported', ...parsed.data } : reportAnswerFailure(call, parsed.error);
}

/** Whether a version is of a row of a collection. A nomination's version goes with the nomination in its entity's item. */
function isRowOfCollection(version: ImportRowVersion): version is CollectionRowVersion {
  return 'external_id' in version;
}
