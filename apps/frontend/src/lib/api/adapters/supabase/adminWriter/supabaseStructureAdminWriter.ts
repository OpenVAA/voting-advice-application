import { formatName } from '@openvaa/data';
import { z } from 'zod';
import { reportAnswerFailure, reportRpcFailure } from './adminRpcOutcome';
import { structureRefusalOf, SupabaseCollectionAdminWriter } from './supabaseCollectionAdminWriter';
import type { LocalizedString } from '@openvaa/app-shared';
import type { Json } from '@openvaa/supabase-types';
import type { ImportCommit, ImportRowVersion } from '#lib/admin/collections/import/importPlan.type.ts';
import type { AdminRpcRefusal } from './adminRpcOutcome';
import type { NominationsRefusal } from './supabaseCollectionAdminWriter';

/** The created and updated rows of each collection of an import. */
const ImportResultSchema = z.record(z.string(), z.object({ created: z.number(), updated: z.number() }));

/** The nominations read by {@link SupabaseStructureAdminWriter.listNominationNames}. */
const NominationNamesSchema = z.array(
  z.object({
    id: z.string(),
    candidates: z.object({ first_name: z.string(), last_name: z.string() }).nullable(),
    organizations: namedSchema(),
    factions: namedSchema(),
    alliances: namedSchema(),
    constituencies: namedSchema()
  })
);

/** The outcome of an import of the structure. `changed`: a row was written, or an external id taken, since the plan's versions were read. `cycle`: a constituency would be nested in itself. */
export type ImportStructureOutcome =
  | { type: 'imported'; created: number; updated: number }
  | { type: 'changed' }
  | { type: 'cycle' }
  | NominationsRefusal
  | AdminRpcRefusal;

/** Who is nominated and where. */
export type NominationName = {
  id: string;
  name: string | LocalizedString | null;
  constituency: LocalizedString | null;
};

/** The outcome of reading the names of nominations. */
export type NominationNamesOutcome =
  { type: 'success'; nominations: ReadonlyArray<NominationName> } | { type: 'failure' };

/**
 * Supabase implementation of what the electoral structure needs beyond its rows: an import of elections, constituency groups and constituencies in one transaction, by a function of the database that runs on the admin's own session and takes this adapter's project, and the names of the nominations that stand in the way of a change.
 */
export class SupabaseStructureAdminWriter extends SupabaseCollectionAdminWriter {
  /**
   * Commit an import of the structure in one transaction.
   * @param items - The rows to write by collection, referencing each other by external id.
   * @param versions - The version of every row the import touches, exactly as PostgREST delivered it.
   */
  async importStructure(
    items: ImportCommit['items'],
    versions: ReadonlyArray<ImportRowVersion>
  ): Promise<ImportStructureOutcome> {
    const { data, error } = await this.supabase.rpc('admin_import_structure', {
      p_project_id: this.projectId,
      p_data: items as Json,
      p_versions: [...versions] as Json
    });
    if (error) {
      reportRpcFailure('admin_import_structure', error.code);
      return structureRefusalOf(error, ['rowChanged', 'forbidden', 'parentCycle']);
    }
    const parsed = ImportResultSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('admin_import_structure', parsed.error);
    const counts = Object.values(parsed.data);
    return {
      type: 'imported',
      created: counts.reduce((sum, { created }) => sum + created, 0),
      updated: counts.reduce((sum, { updated }) => sum + updated, 0)
    };
  }

  /**
   * Read who is nominated and where, for the nominations of the project among the given ones that the admin can see.
   * @param ids - The nominations.
   */
  async listNominationNames(ids: ReadonlyArray<string>): Promise<NominationNamesOutcome> {
    const { data, error } = await this.scopedFrom('nominations')
      .select(
        'id, candidates(first_name, last_name), organizations(name), factions(name), alliances(name), constituencies(name)'
      )
      .in('id', [...ids]);
    if (error) {
      reportRpcFailure('nominations.select', error.code);
      return { type: 'failure' };
    }
    const parsed = NominationNamesSchema.safeParse(data);
    if (!parsed.success) return reportAnswerFailure('nominations.select', parsed.error);
    return {
      type: 'success',
      nominations: parsed.data.map(({ id, candidates, organizations, factions, alliances, constituencies }) => ({
        id,
        name: candidates
          ? formatName({ object: { firstName: candidates.first_name, lastName: candidates.last_name } })
          : ((organizations ?? factions ?? alliances)?.name ?? null),
        constituency: constituencies?.name ?? null
      }))
    };
  }
}

/** A related row of which only the name is read. */
function namedSchema() {
  return z.object({ name: z.record(z.string(), z.string()).nullable() }).nullable();
}
