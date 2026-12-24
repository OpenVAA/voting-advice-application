import { fetchAllRows } from '@openvaa/app-shared';
import { z } from 'zod';
import { constants } from '#lib/utils/constants.ts';
import { reportAnswerFailure, reportRpcFailure } from './adminRpcOutcome';
import { SupabaseStructureAdminWriter } from './supabaseStructureAdminWriter';
import { SUPABASE_PAGE_SIZE } from '../pageSize';
import { removeUploadedEntityImages, uploadEntityImage } from '../utils/entityImageUpload';
import { parseStoredImage } from '../utils/storageUrl';
import type {
  CollectionRowOutcome,
  CollectionRowsOutcome,
  CollectionTable,
  EntityTable,
  SaveCollectionRowOutcome
} from './supabaseCollectionAdminWriter';

/** The column of `nominations` that names an entity of each table. */
const NOMINEE_COLUMNS = {
  organizations: 'organization_id',
  candidates: 'candidate_id',
  factions: 'faction_id',
  alliances: 'alliance_id'
} as const satisfies Record<EntityTable, string>;

/** The column an alliance's member organizations are read as, which its table does not have: the organizations nominated under the alliance. */
const MEMBER_COLUMN = 'member_ids';

/** The nominations read for the members of alliances. */
const MemberNominationsSchema = z.array(
  z.object({
    id: z.string(),
    alliance_id: z.string().nullable(),
    organization_id: z.string().nullable(),
    parent_nomination_id: z.string().nullable()
  })
);

/** A nomination with those it is under. A candidate can be under a faction, that under an organization and that under an alliance. */
type NominationWithParents = {
  confirmed: boolean;
  organizations?: { confirmed: boolean } | null;
  factions?: { confirmed: boolean } | null;
  alliances?: { confirmed: boolean } | null;
  parent?: NominationWithParents | null;
};

const ConfirmedSchema = z.object({ confirmed: z.boolean() }).nullish();

const NominationWithParentsSchema: z.ZodType<NominationWithParents> = z.object({
  confirmed: z.boolean(),
  organizations: ConfirmedSchema,
  factions: ConfirmedSchema,
  alliances: ConfirmedSchema,
  get parent() {
    return NominationWithParentsSchema.nullish();
  }
});

/** The select list of a nomination with those it is under. */
const PARENT_COLUMNS = 'confirmed, organizations(confirmed), factions(confirmed), alliances(confirmed)';
const CONFIRMED_WITH_PARENTS = `confirmed, parent:parent_nomination_id(${PARENT_COLUMNS}, parent:parent_nomination_id(${PARENT_COLUMNS}, parent:parent_nomination_id(${PARENT_COLUMNS})))`;

/** Whether a nomination, its nominee and all it is under are confirmed. */
function isShown({ confirmed, organizations, factions, alliances, parent }: NominationWithParents): boolean {
  return confirmed && !!(organizations ?? factions ?? alliances)?.confirmed && (!parent || isShown(parent));
}

/** The files of a save: the entity's image, and the answers that are images by question. */
export type EntityFiles = { image?: File; answers?: Readonly<Record<string, File>> };

/** What decides, besides its confirmation, whether voters see an entity. */
export type VoterVisibility = {
  /** Whether the project is open to voters. */
  open: boolean;
  /** Whether the entity has a confirmed nomination: `none`, or `hidden` when every one is under a party or alliance voters do not see. */
  nomination: 'none' | 'hidden' | 'shown';
};

export type VoterVisibilityOutcome = { type: 'success'; visibility: VoterVisibility } | { type: 'failure' };

/**
 * Supabase implementation of what the entities need beyond their rows: their files, who is in an alliance, and whether voters see them.
 */
export class SupabaseEntityAdminWriter extends SupabaseStructureAdminWriter {
  /** As in the base class. An alliance's `member_ids` are the organizations nominated under it, sorted, or null for none. */
  override async listCollectionRows(
    table: CollectionTable,
    columns: ReadonlyArray<string>
  ): Promise<CollectionRowsOutcome> {
    if (!hasMembers(table, columns)) return super.listCollectionRows(table, columns);
    const [read, members] = await Promise.all([
      super.listCollectionRows(table, withoutMembers(columns)),
      this.#allianceMembers()
    ]);
    if (read.type !== 'success' || members.type !== 'success') return { type: 'failure' };
    return {
      type: 'success',
      rows: read.rows.map((row) => ({ ...row, [MEMBER_COLUMN]: members.of.get(row.id) ?? null }))
    };
  }

  /** As in the base class, with `member_ids` as in {@link listCollectionRows}. */
  override async getCollectionRow(
    table: CollectionTable,
    id: string,
    columns: ReadonlyArray<string>
  ): Promise<CollectionRowOutcome> {
    if (!hasMembers(table, columns)) return super.getCollectionRow(table, id, columns);
    const [read, members] = await Promise.all([
      super.getCollectionRow(table, id, withoutMembers(columns)),
      this.#allianceMembers()
    ]);
    if (read.type !== 'success') return read;
    if (members.type !== 'success') return members;
    return { type: 'success', row: { ...read.row, [MEMBER_COLUMN]: members.of.get(id) ?? null } };
  }

  /**
   * As in the base class, with the entity's files, which are uploaded first and named by the row the save writes. When the save does not land they are removed again, best effort.
   * @param files - See {@link EntityFiles}. Only an entity takes any.
   */
  override async saveCollectionRow(
    table: CollectionTable,
    id: string,
    changes: Record<string, unknown>,
    expectedVersion: string,
    files: EntityFiles = {}
  ): Promise<SaveCollectionRowOutcome> {
    const answerFiles = Object.entries(files.answers ?? {});
    if (!files.image && answerFiles.length === 0) return super.saveCollectionRow(table, id, changes, expectedVersion);
    if (!isEntityTable(table)) return { type: 'invalid' };

    const uploaded: Array<string> = [];
    const upload = async (file: File): Promise<{ path: string }> => {
      const path = await uploadEntityImage({
        client: this.supabase,
        projectId: this.projectId,
        table,
        id,
        file
      });
      uploaded.push(path);
      return { path };
    };
    let outcome: SaveCollectionRowOutcome = { type: 'failure' };
    try {
      const values = { ...changes };
      if (files.image) values.image = await upload(files.image);
      if (answerFiles.length > 0) {
        const answers = { ...(changes.answers as Record<string, unknown> | undefined) };
        for (const [questionId, file] of answerFiles) answers[questionId] = { value: await upload(file) };
        values.answers = answers;
      }
      outcome = await super.saveCollectionRow(table, id, values, expectedVersion);
    } catch {
      reportRpcFailure('storage.upload', undefined);
    }
    if (outcome.type !== 'saved') await removeUploadedEntityImages(this.supabase, uploaded);
    return outcome;
  }

  /**
   * The public address of a stored image.
   * @param stored - The column's value or an image answer's.
   * @returns The address, or null for no image or one out of shape.
   */
  storedImageUrl(stored: unknown): string | null {
    // reason: `parseStoredImage` validates the shape itself and answers nothing for any other.
    return (
      parseStoredImage(stored as Parameters<typeof parseStoredImage>[0], constants.PUBLIC_SUPABASE_URL)?.url ?? null
    );
  }

  /**
   * Read what decides, besides its confirmation, whether voters see an entity.
   * @param table - The entity's table.
   * @param id - The entity; none for one that is being added, which has no nomination.
   */
  async getVoterVisibility(table: EntityTable, id?: string): Promise<VoterVisibilityOutcome> {
    const [open, nominations] = await Promise.all([
      this.supabase.rpc('project_open_for_voters', { p_project_id: this.projectId }),
      id === undefined
        ? { data: [], error: null }
        : this.scopedFrom('nominations')
            .select(CONFIRMED_WITH_PARENTS)
            .eq(NOMINEE_COLUMNS[table], id)
            .eq('confirmed', true)
    ]);
    const error = open.error ?? nominations.error;
    if (error) {
      reportRpcFailure('voterVisibility', error.code);
      return { type: 'failure' };
    }
    const parsed = NominationWithParentsSchema.array().safeParse(nominations.data);
    if (!parsed.success) return reportAnswerFailure('voterVisibility', parsed.error);
    const nomination =
      parsed.data.length === 0
        ? 'none'
        : parsed.data.some(({ parent }) => !parent || isShown(parent))
          ? 'shown'
          : 'hidden';
    return { type: 'success', visibility: { open: open.data === true, nomination } };
  }

  /** The organizations nominated under each alliance, sorted. */
  async #allianceMembers(): Promise<{ type: 'success'; of: Map<string, Array<string>> } | { type: 'failure' }> {
    let rows: Array<unknown>;
    try {
      rows = await fetchAllRows<unknown>(
        (from, to) =>
          this.scopedFrom('nominations')
            .select('id, alliance_id, organization_id, parent_nomination_id')
            .or('alliance_id.not.is.null,and(organization_id.not.is.null,parent_nomination_id.not.is.null)')
            .order('id')
            .range(from, to),
        { pageSize: SUPABASE_PAGE_SIZE, label: 'allianceMembers' }
      );
    } catch {
      reportRpcFailure('nominations.select', 'read');
      return { type: 'failure' };
    }
    const parsed = MemberNominationsSchema.safeParse(rows);
    if (!parsed.success) return reportAnswerFailure('nominations.select', parsed.error);
    const allianceOf = new Map(parsed.data.flatMap(({ id, alliance_id }) => (alliance_id ? [[id, alliance_id]] : [])));
    const members = new Map<string, Set<string>>();
    for (const { organization_id, parent_nomination_id } of parsed.data) {
      const alliance = parent_nomination_id && allianceOf.get(parent_nomination_id);
      if (!alliance || !organization_id) continue;
      members.set(alliance, (members.get(alliance) ?? new Set()).add(organization_id));
    }
    return { type: 'success', of: new Map([...members].map(([id, ids]) => [id, [...ids].sort()])) };
  }
}

/** Whether a read asks for the members of alliances. */
function hasMembers(table: CollectionTable, columns: ReadonlyArray<string>): boolean {
  return table === 'alliances' && columns.includes(MEMBER_COLUMN);
}

function withoutMembers(columns: ReadonlyArray<string>): Array<string> {
  return columns.filter((name) => name !== MEMBER_COLUMN);
}

/** Whether a table holds entities. */
function isEntityTable(table: CollectionTable): table is EntityTable {
  return Object.hasOwn(NOMINEE_COLUMNS, table);
}
