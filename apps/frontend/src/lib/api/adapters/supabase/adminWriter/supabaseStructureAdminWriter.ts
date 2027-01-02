import { formatName } from '@openvaa/data';
import { z } from 'zod';
import { emptyReplyOutcome, reportAnswerFailure, reportRpcFailure } from './adminRpcOutcome';
import { structureRefusalOf, SupabaseCollectionAdminWriter } from './supabaseCollectionAdminWriter';
import type { Json } from '@openvaa/supabase-types';
import type { ImportCommit, ImportRowVersion } from '#lib/admin/collections/import/importPlan.type.ts';
import type { MoveConstituenciesOutcome } from '#lib/api/base/adminWriter/collections.type.ts';
import type { ImportStructureOutcome, NominationNamesOutcome } from '#lib/api/base/adminWriter/imports.type.ts';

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

/**
 * Supabase implementation of what the electoral structure needs beyond its rows: an import of elections, constituency groups and constituencies and a move of constituencies, each in one transaction, by a function of the database that runs on the admin's own session and takes this adapter's project, and the names of the nominations that stand in the way of a change.
 */
export class SupabaseStructureAdminWriter extends SupabaseCollectionAdminWriter {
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

  async moveConstituencies(
    rows: ReadonlyArray<{ id: string; expectedVersion: string }>,
    parent: string
  ): Promise<MoveConstituenciesOutcome> {
    const { error } = await this.supabase.rpc('admin_move_constituencies', {
      p_project_id: this.projectId,
      p_parent_id: parent,
      p_rows: rows.map(({ id, expectedVersion }) => ({ id, updated_at: expectedVersion }))
    });
    return emptyReplyOutcome('admin_move_constituencies', error, [
      'rowChanged',
      'parentCycle',
      'forbidden',
      'checkViolation',
      'invalid'
    ]);
  }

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
