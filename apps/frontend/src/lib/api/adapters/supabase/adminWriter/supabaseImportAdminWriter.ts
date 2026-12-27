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
import type { AdminRpcRefusal } from './adminRpcOutcome';
import type { NominationsRefusal } from './supabaseCollectionAdminWriter';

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

/** A nomination as an export and an import read it, its `updated_at` exactly as PostgREST delivered it. `requests_parent`: the name of a parent it asks for that is not in the system. */
export type NominationRow = z.infer<typeof NominationRowSchema>;

/** The outcome of reading every nomination. */
export type NominationRowsOutcome = { type: 'success'; rows: Array<NominationRow> } | { type: 'failure' };

const ServedTypeSchema = z.enum(['candidate', 'organization']) satisfies z.ZodType<ServedEntityType>;

const EntityReachSchema = z.object({
  modes: z.record(ServedTypeSchema, z.array(z.enum(['email', 'code']) satisfies z.ZodType<InvitationMode>)),
  reached: z.array(
    z.object({ type: ServedTypeSchema, external_id: z.string(), account: z.boolean(), email: z.string().nullable() })
  )
});

/** Who of the contestants has an account or an open invitation, with the address it goes to, and the ways of inviting others that the project allows. */
export type EntityReach = z.infer<typeof EntityReachSchema>;

/** The outcome of reading who can be reached. */
export type EntityReachOutcome = { type: 'success'; reach: EntityReach } | { type: 'forbidden' | 'failure' };

const EntityImportResultSchema = z.object({
  created: z.number(),
  updated: z.number(),
  nominations: z.number(),
  invited: z.number(),
  codes: z.array(z.object({ type: ServedTypeSchema, external_id: z.string(), code: z.string() }))
});

/** What an import of entities did. `invited`: the invitations made to an address. `codes`: the registration codes made, which can be read nowhere else. */
export type EntityImportResult = z.infer<typeof EntityImportResultSchema>;

/** The outcome of an import of entities or of a whole project. `changed`: a row was written, or an external id taken, since the plan's versions were read. `answersInvalidated`: a stored answer would no longer fit its question. `parent-unconfirmed`: a nomination is confirmed under a parent that is not. `contestant-limit`: the project would have more contestants than it may. */
export type ImportEntitiesOutcome =
  | ({ type: 'imported' } & EntityImportResult)
  | { type: 'changed' | 'cycle' | 'answersInvalidated' | 'incomplete' | 'parent-unconfirmed' | 'contestant-limit' }
  | NominationsRefusal
  | AdminRpcRefusal;

/**
 * Supabase implementation of what an export and an import of entities need beyond their rows: every nomination, who can already be reached, and the writes of an import in one transaction.
 */
export class SupabaseImportAdminWriter extends SupabaseNominationAdminWriter {
  /** Read every nomination of the project that the admin can see. */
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

  /** Read which candidates and organizations have an account or an open invitation, and the ways of inviting that the project allows. */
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

  /**
   * Commit an import of entities with their answers, nominations and invitations in one transaction. Nothing is mailed. The codes are in the answer alone and are never logged.
   * @param commit - The items, referencing each other by external id, and the version of every row the import touches.
   */
  importEntities(commit: Pick<ImportCommit, 'items' | 'versions'>): Promise<ImportEntitiesOutcome> {
    return importOutcome(
      'admin_import_entities',
      this.supabase.rpc('admin_import_entities', { p_project_id: this.projectId, ...argumentsOf(commit) })
    );
  }

  /**
   * Commit an import of the electoral structure, the questions and the entities in one transaction, as {@link importEntities} does the entities.
   * @param commit - The items of all their collections, the versions, and the confirmed questions: when there is any, the write states that the person confirmed them.
   */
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
