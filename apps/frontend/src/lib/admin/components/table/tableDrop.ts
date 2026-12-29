import type { AdminTableDrop } from './AdminTable.type';

/** What a table's body shows from top to bottom: rows, and the headings of their groups. */
export type TableEntry = {
  /** The row's id, or the group's after {@link GROUP_PREFIX}. */
  key: string;
  /** The id of the group a heading is of. */
  group?: string;
};

/** What parts the key of a group's heading from a row's id. */
export const GROUP_PREFIX = 'group:';

/**
 * Whether a dragged row or group may be dropped into a gap: a row into any group, below its heading, and a group before another group or last.
 * @param entries - The entries of the body.
 * @param key - The key of the dragged entry.
 * @param gap - The gap, 0 being before the first entry.
 */
export function allowsDrop(entries: ReadonlyArray<TableEntry>, key: string, gap: number): boolean {
  const from = entries.findIndex((entry) => entry.key === key);
  const dragged = entries[from];
  if (!dragged) return false;
  if (dragged.group === undefined) return gap > 0 || entries[0].group === undefined;
  if (gap < entries.length && entries[gap].group === undefined) return false;
  return gap !== from && gap !== endOfGroup(entries, from);
}

/**
 * What a drop into a gap means.
 * @param entries - The entries of the body.
 * @param key - The key of the dragged entry.
 * @param gap - A gap that {@link allowsDrop} allows.
 * @param sizeOf - How many rows a group has, those of a folded group too.
 */
export function dropAt(
  entries: ReadonlyArray<TableEntry>,
  key: string,
  gap: number,
  sizeOf: (group: string) => number
): AdminTableDrop {
  const dragged = entries.find((entry) => entry.key === key)!;
  const before = entries.slice(0, gap);
  if (dragged.group !== undefined) {
    const index = before.filter(({ group }) => group !== undefined && group !== dragged.group).length;
    return { type: 'group', id: dragged.group, index };
  }
  const heading = before.findLastIndex(({ group }) => group !== undefined);
  const group = heading < 0 ? undefined : entries[heading].group;
  const others = before.slice(heading + 1).filter((entry) => entry.key !== key).length;
  const folded = heading >= 0 && endOfGroup(entries, heading) === heading + 1;
  return { type: 'row', id: key, group, index: folded ? sizeOf(group!) : others };
}

/** The gap after the last row of the group whose heading is at `heading`. */
function endOfGroup(entries: ReadonlyArray<TableEntry>, heading: number): number {
  const next = entries.findIndex(({ group }, index) => index > heading && group !== undefined);
  return next < 0 ? entries.length : next;
}
