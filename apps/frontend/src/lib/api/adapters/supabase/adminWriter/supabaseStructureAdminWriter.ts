import { z } from 'zod';
import { isInvalidValue, reportAnswerFailure, reportRpcFailure, rpcRefusalOf } from './adminRpcOutcome';
import { SupabaseCollectionAdminWriter } from './supabaseCollectionAdminWriter';
import type { LocalizedString } from '@openvaa/app-shared';
import type { Json } from '@openvaa/supabase-types';
import type { ImportCommit, ImportRowVersion } from '#lib/admin/collections/import/importPlan.type.ts';
import type { AdminRpcRefusal, DeleteOutcome } from './adminRpcOutcome';
import type {
  CollectionTable,
  CreateCollectionRowOutcome,
  NominationsRefusal,
  SaveCollectionRowOutcome
} from './supabaseCollectionAdminWriter';

/** The tables of the electoral structure, whose rows are written with their links. */
const STRUCTURE_TABLES = ['elections', 'constituency_groups', 'constituencies'] as const;

/** A table of the electoral structure. */
export type StructureTable = (typeof STRUCTURE_TABLES)[number];

/** What a saved row is answered with. */
const SavedRowSchema = z.object({ id: z.string(), updated_at: z.string() });

/** The detail of a refusal over stored nominations. */
const NominationsDetailSchema = z.object({ total: z.number(), ids: z.array(z.string()) });

/** What deleting a row does, as `admin_structure_deletion` in `514-structure-rpcs.sql` counts it. */
export const StructureDeletionSchema = z.strictObject({
  nominations: z.number(),
  links: z.number(),
  constituencies: z.number(),
  scopes: z.number(),
  strandedNominations: z.number(),
  soleScopes: z.number()
});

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

/** What deleting a row does: the nominations that go with it, the links and the nested or grouped constituencies that lose it, and the questions and categories that apply to it among others. `strandedNominations` and `soleScopes` are what stands in the way of the delete. */
export type StructureDeletion = z.infer<typeof StructureDeletionSchema>;

/** One of the counts of a {@link StructureDeletion}. */
export type StructureCount = keyof StructureDeletion;

/** The outcome of asking what a delete does. */
export type StructureDeletionOutcome =
  | { type: 'success'; deletion: StructureDeletion }
  | { type: 'not-found' }
  | { type: 'forbidden' }
  | { type: 'failure' };

/** The outcome of deleting a row of the structure. `changed`: the delete would do anything else than was shown. `notEmpty`: nominations or questions depend on the row alone. */
export type DeleteStructureRowOutcome = DeleteOutcome | { type: 'changed' } | { type: 'notEmpty' };

/** The outcome of an import of the structure. `changed`: a row was written, or an external id taken, since the plan's versions were read. `cycle` and `nominations`: as in {@link SaveCollectionRowOutcome}. */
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
 * Supabase implementation of writing the electoral structure: elections, constituency groups and constituencies. A row and its links are written together, a delete is made only as it was shown, and an import is one transaction, each by a function of the database that runs on the admin's own session and takes this adapter's project.
 */
export class SupabaseStructureAdminWriter extends SupabaseCollectionAdminWriter {
  override async createCollectionRow(
    table: CollectionTable,
    values: Record<string, unknown>
  ): Promise<CreateCollectionRowOutcome> {
    if (!isStructureTable(table)) return super.createCollectionRow(table, values);
    const { data, error } = await this.supabase.rpc('admin_save_structure_row', {
      p_project_id: this.projectId,
      p_collection: table,
      // reason: the generated argument type leaves out that a new row's id is null
      p_id: null as unknown as string,
      p_values: values as Json
    });
    if (error) {
      const refusal = rpcRefusalOf(error, ['duplicate', 'forbidden']);
      if (refusal.type !== 'failure') return refusal;
      reportRpcFailure('admin_save_structure_row', error.code);
      return isInvalidValue(error) ? { type: 'invalid' } : refusal;
    }
    const saved = SavedRowSchema.safeParse(data);
    return saved.success
      ? { type: 'created', id: saved.data.id }
      : reportAnswerFailure('admin_save_structure_row', saved.error);
  }

  override async saveCollectionRow(
    table: CollectionTable,
    id: string,
    changes: Record<string, unknown>,
    expectedVersion: string
  ): Promise<SaveCollectionRowOutcome> {
    if (!isStructureTable(table)) return super.saveCollectionRow(table, id, changes, expectedVersion);
    const { data, error } = await this.supabase.rpc('admin_save_structure_row', {
      p_project_id: this.projectId,
      p_collection: table,
      p_id: id,
      p_values: changes as Json,
      p_expected_version: expectedVersion
    });
    if (error) {
      const refusal = structureRefusalOf(error, ['rowChanged', 'duplicate', 'forbidden', 'parentCycle']);
      if (refusal.type === 'failure' || refusal.type === 'invalid')
        reportRpcFailure('admin_save_structure_row', error.code);
      return refusal;
    }
    const saved = SavedRowSchema.safeParse(data);
    return saved.success
      ? { type: 'saved', version: saved.data.updated_at }
      : reportAnswerFailure('admin_save_structure_row', saved.error);
  }

  /**
   * Ask what deleting a row of the structure does, without deleting it.
   * @param table - The table.
   * @param id - The row.
   * @returns The counts, `not-found`, `forbidden` (42501), or a failure.
   */
  async getStructureDeletion(table: StructureTable, id: string): Promise<StructureDeletionOutcome> {
    const { data, error } = await this.supabase.rpc('admin_structure_deletion', {
      p_project_id: this.projectId,
      p_collection: table,
      p_id: id
    });
    if (error) {
      const refusal = rpcRefusalOf(error, ['notFound', 'forbidden']);
      if (refusal.type !== 'not-found') reportRpcFailure('admin_structure_deletion', error.code);
      return refusal;
    }
    const parsed = StructureDeletionSchema.safeParse(data);
    return parsed.success
      ? { type: 'success', deletion: parsed.data }
      : reportAnswerFailure('admin_structure_deletion', parsed.error);
  }

  /**
   * Delete a row of the structure, if the delete still does what was shown.
   * @param table - The table.
   * @param id - The row.
   * @param expected - What {@link getStructureDeletion} answered when it was shown.
   */
  async deleteStructureRow(
    table: StructureTable,
    id: string,
    expected: StructureDeletion
  ): Promise<DeleteStructureRowOutcome> {
    const { error } = await this.supabase.rpc('admin_delete_structure_row', {
      p_project_id: this.projectId,
      p_collection: table,
      p_id: id,
      p_expected: expected
    });
    if (!error) return { type: 'deleted' };
    const refusal = rpcRefusalOf(error, ['rowChanged', 'referenced', 'notFound', 'forbidden']);
    if (refusal.type === 'failure' || refusal.type === 'forbidden')
      reportRpcFailure('admin_delete_structure_row', error.code);
    return refusal;
  }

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
          ? `${candidates.first_name} ${candidates.last_name}`
          : ((organizations ?? factions ?? alliances)?.name ?? null),
        constituency: constituencies?.name ?? null
      }))
    };
  }
}

/**
 * Whether a table holds a part of the electoral structure.
 * @param table - The table.
 */
export function isStructureTable(table: string): table is StructureTable {
  return (STRUCTURE_TABLES as ReadonlyArray<string>).includes(table);
}

/** The outcome of a refused write of the structure: the nominations that stand in its way, an accepted refusal, a value the database does not take, or a failure. */
function structureRefusalOf<TKey extends 'rowChanged' | 'duplicate' | 'forbidden' | 'parentCycle'>(
  error: { code?: string; details?: string | null },
  accepted: ReadonlyArray<TKey>
) {
  if (rpcRefusalOf(error, ['nominationsContradict']).type === 'nominations') {
    const detail = NominationsDetailSchema.safeParse(jsonOf(error.details));
    return { type: 'nominations' as const, ...(detail.success ? detail.data : { total: 0, ids: [] }) };
  }
  const refusal = rpcRefusalOf(error, accepted);
  return refusal.type === 'failure' && isInvalidValue(error) ? { type: 'invalid' as const } : refusal;
}

/** The value of a JSON text, or undefined when it is not one. */
function jsonOf(text: string | null | undefined): unknown {
  try {
    return JSON.parse(text ?? '');
  } catch {
    return undefined;
  }
}

/** A related row of which only the name is read. */
function namedSchema() {
  return z.object({ name: z.record(z.string(), z.string()).nullable() }).nullable();
}
