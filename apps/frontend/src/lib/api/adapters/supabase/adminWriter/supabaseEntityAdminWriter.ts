import { fetchAllRows } from '@openvaa/app-shared';
import { z } from 'zod';
import { constants } from '#lib/utils/constants.ts';
import { checkedAnswer, reportAnswerFailure, reportRpcFailure } from './adminRpcOutcome';
import { SupabaseStructureAdminWriter } from './supabaseStructureAdminWriter';
import { SUPABASE_PAGE_SIZE } from '../pageSize';
import { removeUploadedEntityImages, uploadEntityImage } from '../utils/entityImageUpload';
import { StorageFullError } from '../utils/storageFullError';
import { parseStoredImage } from '../utils/storageUrl';
import type { Json } from '@openvaa/supabase-types';
import type {
  CollectionName,
  CollectionRowOutcome,
  CollectionRowsOutcome,
  EntityCollection,
  EntityFiles,
  SaveCollectionRowOutcome,
  VoterVisibility,
  VoterVisibilityOutcome
} from '#lib/api/base/adminWriter/collections.type.ts';
import type {
  AddTestContestantsOutcome,
  CreatePreviewLinkOutcome,
  NewTestContestants,
  PreviewLink,
  PreviewLinkDays,
  TestContestantsOutcome
} from '#lib/api/base/adminWriter/contestants.type.ts';
import type { AdminRefusal } from '#lib/api/base/adminWriter/outcomes.type.ts';

/** What `admin_add_test_contestants` answers. */
const AddedTestContestantsSchema = z.object({ organizations: z.array(z.string()), candidates: z.array(z.string()) });

/** What `admin_list_preview_links` answers. */
const PreviewLinksSchema = z.array(
  z.object({ id: z.string(), name: z.string(), expires_at: z.string(), opened: z.number(), created_at: z.string() })
);

/** What `admin_create_preview_link` answers. */
const CreatedPreviewLinkSchema = z.object({ id: z.string(), secret: z.string(), expires_at: z.string() });

/** The rows `listTestContestants` reads. */
const TestOrganizationsSchema = z.array(
  z.object({ id: z.string(), name: z.record(z.string(), z.string()).nullable() })
);
const TestCandidatesSchema = z.array(z.object({ id: z.string(), first_name: z.string(), last_name: z.string() }));

/**
 * Supabase implementation of what the entities need beyond their rows: their files, who is in an alliance, and whether voters see them.
 */
export class SupabaseEntityAdminWriter extends SupabaseStructureAdminWriter {
  /** As in the base class. An alliance's `member_ids` are the organizations nominated under it, sorted, or null for none. */
  override async listCollectionRows(
    table: CollectionName,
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
    table: CollectionName,
    id: string,
    columns: ReadonlyArray<string>
  ): Promise<CollectionRowOutcome> {
    if (!hasMembers(table, columns)) return super.getCollectionRow(table, id, columns);
    const [read, members] = await Promise.all([
      super.getCollectionRow(table, id, withoutMembers(columns)),
      this.#allianceMembers(id)
    ]);
    if (read.type !== 'success') return read;
    if (members.type !== 'success') return members;
    return { type: 'success', row: { ...read.row, [MEMBER_COLUMN]: members.of.get(id) ?? null } };
  }

  /**
   * As in the base class, with the entity's files, which are uploaded first and named by the row the save writes. When the save does not land they are removed again, best effort. A file the project's account has no room for answers `storage-full`.
   * @param files - See {@link EntityFiles}. Only an entity takes any.
   */
  override async saveCollectionRow(
    table: CollectionName,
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
    } catch (e) {
      if (e instanceof StorageFullError) outcome = { type: 'storage-full' };
      else reportRpcFailure('storage.upload', undefined);
    }
    if (outcome.type !== 'saved') await removeUploadedEntityImages(this.supabase, uploaded);
    return outcome;
  }

  storedImageUrl(stored: unknown): string | null {
    // reason: `parseStoredImage` validates the shape itself and answers nothing for any other.
    return (
      parseStoredImage(stored as Parameters<typeof parseStoredImage>[0], constants.PUBLIC_SUPABASE_URL)?.url ?? null
    );
  }

  async getVoterVisibility(table: EntityCollection, id?: string): Promise<VoterVisibilityOutcome> {
    const [open, nominations] = await Promise.all([
      this.supabase.rpc('project_open_without_preview', { p_project_id: this.projectId }),
      id === undefined ? { data: [], error: null } : this.#confirmedNominations(table, id)
    ]);
    const error = open.error ?? nominations.error;
    if (error) {
      reportRpcFailure('voterVisibility', error.code);
      return { type: 'failure' };
    }
    const parsed = ConfirmedNominationSchema.array().safeParse(nominations.data);
    if (!parsed.success) return reportAnswerFailure('voterVisibility', parsed.error);
    return { type: 'success', visibility: { open: open.data === true, nomination: visibilityOf(parsed.data) } };
  }

  /** The confirmed nominations of an entity, with the confirmed ones under them for a faction or an alliance. */
  #confirmedNominations(table: EntityCollection, id: string) {
    const query = this.scopedFrom('nominations')
      .select(
        needsChildren(table)
          ? 'id, children:nominations!parent_nomination_id(candidates(confirmed), organizations(confirmed))'
          : 'id'
      )
      .eq(NOMINEE_COLUMNS[table], id)
      .eq('confirmed', true);
    return needsChildren(table) ? query.eq('children.confirmed', true) : query;
  }

  async listTestContestants(): Promise<TestContestantsOutcome> {
    const [organizations, candidates] = await Promise.all([
      this.scopedFrom('organizations').select('id, name').eq('is_test', true).order('created_at').order('id'),
      this.scopedFrom('candidates')
        .select('id, first_name, last_name')
        .eq('is_test', true)
        .order('last_name')
        .order('first_name')
        .order('id')
    ]);
    const error = organizations.error ?? candidates.error;
    if (error) {
      reportRpcFailure('testContestants.select', error.code);
      return { type: 'failure' };
    }
    const parsedOrganizations = TestOrganizationsSchema.safeParse(organizations.data);
    if (!parsedOrganizations.success) return reportAnswerFailure('testContestants.select', parsedOrganizations.error);
    const parsedCandidates = TestCandidatesSchema.safeParse(candidates.data);
    if (!parsedCandidates.success) return reportAnswerFailure('testContestants.select', parsedCandidates.error);
    return {
      type: 'success',
      organizations: parsedOrganizations.data,
      candidates: parsedCandidates.data.map(({ id, first_name, last_name }) => ({
        id,
        firstName: first_name,
        lastName: last_name
      }))
    };
  }

  async addTestContestants({ organizations, candidates }: NewTestContestants): Promise<AddTestContestantsOutcome> {
    const outcome = checkedAnswer(
      'admin_add_test_contestants',
      await this.supabase.rpc('admin_add_test_contestants', {
        p_project_id: this.projectId,
        p_organizations: organizations as Json,
        p_candidates: candidates as Json
      }),
      AddedTestContestantsSchema,
      ['testContestantLimit', 'featureNotAllowed', 'invalid', 'forbidden']
    );
    if (outcome.type !== 'success') return outcome;
    return {
      type: 'success',
      organizations: outcome.value.organizations.length,
      candidates: outcome.value.candidates.length
    };
  }

  async removeTestContestants(): Promise<{ type: 'success'; removed: number } | AdminRefusal> {
    const outcome = checkedAnswer(
      'admin_remove_test_contestants',
      await this.supabase.rpc('admin_remove_test_contestants', { p_project_id: this.projectId }),
      z.number(),
      ['forbidden']
    );
    return outcome.type === 'success' ? { type: 'success', removed: outcome.value } : outcome;
  }

  async listPreviewLinks(): Promise<{ type: 'success'; links: Array<PreviewLink> } | AdminRefusal> {
    const outcome = checkedAnswer(
      'admin_list_preview_links',
      await this.supabase.rpc('admin_list_preview_links', { p_project_id: this.projectId }),
      PreviewLinksSchema,
      ['forbidden']
    );
    if (outcome.type !== 'success') return outcome;
    return {
      type: 'success',
      links: outcome.value.map(({ id, name, expires_at, opened, created_at }) => ({
        id,
        name,
        expiresAt: expires_at,
        opened,
        createdAt: created_at
      }))
    };
  }

  async createPreviewLink(name: string, days: PreviewLinkDays): Promise<CreatePreviewLinkOutcome> {
    const outcome = checkedAnswer(
      'admin_create_preview_link',
      await this.supabase.rpc('admin_create_preview_link', {
        p_project_id: this.projectId,
        p_name: name,
        p_days: days
      }),
      CreatedPreviewLinkSchema,
      ['previewLinkLimit', 'featureNotAllowed', 'invalid', 'forbidden']
    );
    if (outcome.type !== 'success') return outcome;
    const { id, secret, expires_at } = outcome.value;
    return { type: 'success', id, secret, expiresAt: expires_at };
  }

  async removePreviewLink(id: string): Promise<{ type: 'success'; removed: boolean } | AdminRefusal> {
    const outcome = checkedAnswer(
      'admin_remove_preview_link',
      await this.supabase.rpc('admin_remove_preview_link', { p_project_id: this.projectId, p_link_id: id }),
      z.boolean(),
      ['forbidden']
    );
    return outcome.type === 'success' ? { type: 'success', removed: outcome.value } : outcome;
  }

  /**
   * The organizations nominated under each alliance, sorted.
   * @param allianceId - The only alliance to read them of. Default: every alliance
   */
  async #allianceMembers(
    allianceId?: string
  ): Promise<{ type: 'success'; of: Map<string, Array<string>> } | { type: 'failure' }> {
    let rows: Array<unknown>;
    try {
      rows = await fetchAllRows<unknown>(
        (from, to) => {
          const query = this.scopedFrom('nominations')
            .select('organization_id, parent:parent_nomination_id!inner(alliance_id)')
            .not('organization_id', 'is', null)
            .not('parent.alliance_id', 'is', null);
          return (allianceId === undefined ? query : query.eq('parent.alliance_id', allianceId))
            .order('id')
            .range(from, to);
        },
        { pageSize: SUPABASE_PAGE_SIZE, label: 'allianceMembers' }
      );
    } catch {
      reportRpcFailure('nominations.select', 'read');
      return { type: 'failure' };
    }
    const parsed = MemberNominationsSchema.safeParse(rows);
    if (!parsed.success) return reportAnswerFailure('nominations.select', parsed.error);
    const members = new Map<string, Set<string>>();
    for (const { organization_id, parent } of parsed.data)
      members.set(parent.alliance_id, (members.get(parent.alliance_id) ?? new Set()).add(organization_id));
    return { type: 'success', of: new Map([...members].map(([id, ids]) => [id, [...ids].sort()])) };
  }
}

/** The column an alliance's member organizations are read as, which its table does not have: the organizations nominated under the alliance. */
const MEMBER_COLUMN = 'member_ids';

/** Whether a read asks for the members of alliances. */
function hasMembers(table: CollectionName, columns: ReadonlyArray<string>): boolean {
  return table === 'alliances' && columns.includes(MEMBER_COLUMN);
}

function withoutMembers(columns: ReadonlyArray<string>): Array<string> {
  return columns.filter((name) => name !== MEMBER_COLUMN);
}

/** Whether a table holds entities. */
function isEntityTable(table: CollectionName): table is EntityCollection {
  return Object.hasOwn(NOMINEE_COLUMNS, table);
}

/** The column of `nominations` that names an entity of each table. */
const NOMINEE_COLUMNS = {
  organizations: 'organization_id',
  candidates: 'candidate_id',
  factions: 'faction_id',
  alliances: 'alliance_id'
} as const satisfies Record<EntityCollection, string>;

const ConfirmedSchema = z.object({ confirmed: z.boolean() }).nullish();

/** A confirmed nomination, which is only ever under confirmed ones. `children`: the confirmed nominations under it, read for a type that voters see only with one. */
const ConfirmedNominationSchema = z.object({
  children: z.array(z.object({ candidates: ConfirmedSchema, organizations: ConfirmedSchema })).optional()
});

/** What an entity's confirmed nominations come to for voters. See {@link VoterVisibility}. */
function visibilityOf(
  nominations: ReadonlyArray<z.infer<typeof ConfirmedNominationSchema>>
): VoterVisibility['nomination'] {
  if (nominations.length === 0) return 'none';
  return nominations.some(
    ({ children }) =>
      !children || children.some(({ candidates, organizations }) => (candidates ?? organizations)?.confirmed)
  )
    ? 'shown'
    : 'empty';
}

/** Whether voters see a nomination of a table's entities only with one under it. */
function needsChildren(table: EntityCollection): boolean {
  return table === 'factions' || table === 'alliances';
}

/** The nominations read for the members of alliances. */
const MemberNominationsSchema = z.array(
  z.object({ organization_id: z.string(), parent: z.object({ alliance_id: z.string() }) })
);
