/**
 * The constituencies of a project as one list: by constituency group, and where one group implies another, as when its constituencies lie inside the other's, the two groups as one band with the smaller ones under the larger.
 */

import { isGroupImpliedBy } from '@openvaa/data';
import { toSearchKey } from '#lib/utils/text/toSearchKey.ts';

/** A constituency, a group or an election as the list reads it. */
export type TreeSource = {
  constituencies: ReadonlyArray<{
    id: string;
    version: string;
    name: string;
    shortName: string;
    parentId: string | null;
  }>;
  groups: ReadonlyArray<{ id: string; name: string; constituencyIds: ReadonlyArray<string> }>;
  elections: ReadonlyArray<{ name: string; groupIds: ReadonlyArray<string> }>;
};

/** A row of the list. */
export type TreeRow = {
  id: string;
  version: string;
  name: string;
  shortName: string;
  /** The larger constituency it lies inside, when that one is listed right above it. */
  parentId: string | null;
  /** The band it is listed in. */
  band: string;
  /** How many smaller ones are listed under it. */
  children: number;
};

/** A band of the list: one group, or the group of the larger constituencies with the group of the smaller ones. */
export type TreeBand = {
  id: string;
  /** The groups, the larger constituencies' first. None for the constituencies in no group. */
  groups: ReadonlyArray<{ id: string; name: string }>;
  /** The names of the elections held in any of the groups. */
  elections: ReadonlyArray<string>;
  /** How many constituencies are listed on each level. */
  counts: ReadonlyArray<number>;
};

/** The band of the constituencies that are in no group. */
export const UNGROUPED_BAND = 'none';

/**
 * Arrange the constituencies into bands and rows. Every constituency is listed once for each band it belongs to, and the rows keep the order they were read in, the smaller ones right after their larger one.
 */
export function constituencyTree({ constituencies, groups, elections }: TreeSource): {
  bands: Array<TreeBand>;
  rows: Array<TreeRow>;
} {
  const byId = new Map(constituencies.map((constituency) => [constituency.id, constituency]));
  const members = new Map(groups.map((group) => [group.id, new Set(group.constituencyIds)]));
  // A group is drawn inside another that the voter's choice in it implies. A larger constituency may have no smaller one yet.
  const outerOf = new Map<string, string>();
  for (const inner of groups) {
    if (inner.constituencyIds.length === 0 || [...outerOf.values()].includes(inner.id)) continue;
    const outer = groups.find(
      (candidate) =>
        candidate.id !== inner.id &&
        !outerOf.has(candidate.id) &&
        isGroupImpliedBy(candidate.constituencyIds, inner.constituencyIds, (id) => byId.get(id)?.parentId, {
          allowEmpty: true
        })
    );
    if (outer) outerOf.set(inner.id, outer.id);
  }
  const bands: Array<TreeBand> = [];
  const rows: Array<TreeRow> = [];
  const grouped = new Set<string>();
  for (const group of groups) {
    if (outerOf.has(group.id)) continue;
    const inner = groups.filter((candidate) => outerOf.get(candidate.id) === group.id);
    // A constituency of both groups is listed once, among the larger ones.
    const inside = new Set(
      inner.flatMap(({ constituencyIds }) => constituencyIds).filter((id) => !members.get(group.id)!.has(id))
    );
    const listed = [group, ...inner];
    const own = constituencies.filter((constituency) => members.get(group.id)!.has(constituency.id));
    for (const constituency of own) {
      const smaller = constituencies.filter(({ id, parentId }) => parentId === constituency.id && inside.has(id));
      rows.push({ ...constituency, parentId: null, band: group.id, children: smaller.length });
      for (const child of smaller) rows.push({ ...child, band: group.id, children: 0 });
    }
    for (const { constituencyIds } of listed) for (const id of constituencyIds) grouped.add(id);
    bands.push({
      id: group.id,
      groups: listed.map(({ id, name }) => ({ id, name })),
      elections: elections
        .filter(({ groupIds }) => listed.some(({ id }) => groupIds.includes(id)))
        .map(({ name }) => name),
      counts: inside.size > 0 ? [own.length, inside.size] : [own.length]
    });
  }
  const loose = constituencies.filter(({ id }) => !grouped.has(id));
  if (loose.length > 0) {
    for (const constituency of loose) rows.push({ ...constituency, parentId: null, band: UNGROUPED_BAND, children: 0 });
    bands.push({ id: UNGROUPED_BAND, groups: [], elections: [], counts: [loose.length] });
  }
  return { bands, rows };
}

/**
 * The rows a search leaves: those whose name or short name holds the text, each smaller one with its larger one.
 */
export function searchTree(rows: ReadonlyArray<TreeRow>, text: string): Array<TreeRow> {
  const term = toSearchKey(text);
  if (!term) return [...rows];
  const kept = new Set<string>();
  for (const row of rows) {
    if (!toSearchKey(`${row.name}\n${row.shortName}`).includes(term)) continue;
    kept.add(`${row.band}/${row.id}`);
    if (row.parentId) kept.add(`${row.band}/${row.parentId}`);
  }
  return rows.filter((row) => kept.has(`${row.band}/${row.id}`));
}

/**
 * The larger constituencies the chosen rows can be moved to: those of their band, when all the chosen are smaller ones of one band.
 */
export function moveTargets(rows: ReadonlyArray<TreeRow>, ids: ReadonlySet<string>): Array<TreeRow> {
  const chosen = rows.filter((row) => ids.has(row.id));
  const band = chosen[0]?.band;
  if (!band || chosen.some((row) => !row.parentId || row.band !== band)) return [];
  return rows.filter((row) => row.band === band && !row.parentId);
}
