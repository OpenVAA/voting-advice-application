/**
 * The load of the Constituencies page, and the move of constituencies to another larger one.
 *
 * - `loadConstituencyTree`: the list, null for one the project does not admit, with `error` when a read failed; a 403 without the permission.
 * - `moveConstituencies`: `{ type: 'moved', moved }`, or `fail(409, { type: 'moveRefused', reason: 'changed', moved })`, `fail(422, { …, reason: 'cycle' | 'nominations' | 'invalid', moved })`, a 403 or a 500. `moved` counts those that were moved before one was refused.
 */

import { fail } from '@sveltejs/kit';
import { constituencyTree } from '#lib/admin/structure/constituencyTree.ts';
import { CONSTITUENCIES } from '#lib/admin/structure/structure.ts';
import { getLocale, t, translate } from '#lib/i18n/index.ts';
import { forbidden, internalError } from './actionFailures';
import { mayRead } from './collectionPages';
import { linkedIds } from './structureRows';
import type { LocalizedString } from '@openvaa/app-shared';
import type { TreeBand, TreeRow } from '#lib/admin/structure/constituencyTree.ts';
import type { createAdminWriter } from '#lib/api/adminWriter.ts';
import type { PageAccess } from './collectionPages';

const LOG_PREFIX = '[Admin App constituencies]';

type TreeWriter = Pick<ReturnType<typeof createAdminWriter>, 'listCollectionRows' | 'saveCollectionRow'>;

/** What the Constituencies page's load answers. */
export type ConstituencyTreeData = { tree: { bands: Array<TreeBand>; rows: Array<TreeRow> } | null; error: boolean };

/**
 * Read the constituencies, the groups and the elections held in them, and arrange them as the list shows them.
 * @param writer - The admin's writer.
 * @param access - See {@link PageAccess}.
 */
export async function loadConstituencyTree(writer: TreeWriter, access: PageAccess): Promise<ConstituencyTreeData> {
  if (!mayRead(access, CONSTITUENCIES.permission)) return { tree: null, error: false };
  const [constituencies, groups, elections] = await Promise.all([
    writer.listCollectionRows('constituencies', ['name', 'short_name', 'parent_id']),
    writer.listCollectionRows('constituency_groups', ['name', 'constituency_ids']),
    writer.listCollectionRows('elections', ['name', 'constituency_group_ids'])
  ]);
  if (constituencies.type !== 'success' || groups.type !== 'success' || elections.type !== 'success')
    return { tree: null, error: true };
  const locale = getLocale();
  function text(value: unknown): string {
    return translate(value as LocalizedString | null, locale);
  }
  return {
    error: false,
    tree: constituencyTree({
      constituencies: constituencies.rows.map((row) => ({
        id: row.id,
        version: row.updated_at,
        name: text(row.name) || t(CONSTITUENCIES.texts.untitled),
        shortName: text(row.short_name),
        parentId: (row.parent_id as string | null) ?? null
      })),
      groups: groups.rows.map((row) => ({
        id: row.id,
        name: text(row.name),
        constituencyIds: linkedIds(row.constituency_ids)
      })),
      elections: elections.rows.map((row) => ({
        name: text(row.name),
        groupIds: linkedIds(row.constituency_group_ids)
      }))
    })
  };
}

/**
 * Move constituencies to lie inside another one, each while it still holds the version it was read with. The database refuses a cycle and a move that stored nominations contradict.
 * @param writer - The admin's writer.
 * @param rows - The constituencies, each with the version it was read with.
 * @param parent - The larger constituency.
 */
export async function moveConstituencies(
  writer: TreeWriter,
  rows: ReadonlyArray<{ id: string; expectedVersion: string }>,
  parent: string
) {
  let moved = 0;
  for (const { id, expectedVersion } of rows) {
    const outcome = await writer.saveCollectionRow('constituencies', id, { parent_id: parent }, expectedVersion);
    switch (outcome.type) {
      case 'saved':
        moved++;
        continue;
      case 'forbidden':
        return forbidden();
      case 'changed':
        return fail(409, { type: 'moveRefused' as const, reason: 'changed' as const, moved });
      case 'cycle':
      case 'nominations':
      case 'invalid':
        return fail(422, { type: 'moveRefused' as const, reason: outcome.type, moved });
      default:
        return internalError(LOG_PREFIX, 'moveConstituencies');
    }
  }
  return { type: 'moved' as const, moved };
}
