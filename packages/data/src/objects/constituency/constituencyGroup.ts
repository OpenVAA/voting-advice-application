import { DataObject, OBJECT_TYPE } from '../../internal';
import type { Constituency, ConstituencyGroupData, DataAccessor, Id } from '../../internal';

/**
 * A group of `Constituency` objects that the voter can choose from. An `Election` usually has only one such group, but in some cases the voters may be eligible to cast their vote in both a geographical and an ethnic `Constituency`.
 */
export class ConstituencyGroup
  extends DataObject<ConstituencyGroupData>
  implements DataAccessor<ConstituencyGroupData>
{
  readonly objectType = OBJECT_TYPE.ConstituencyGroup;

  //////////////////////////////////////////////////////////////////////////////
  // Property getters
  //////////////////////////////////////////////////////////////////////////////

  /**
   * The constituencies that belong to this group.
   */
  get constituencies(): Array<Constituency> {
    return this.data.constituencyIds.map((id) => this.root.getConstituency(id));
  }

  /**
   * Returns the single `Constituency` if the group only has a one, `null` otherwise.
   */
  get singleConstituency(): Constituency | null {
    return this.data.constituencyIds.length === 1 ? this.root.getConstituency(this.data.constituencyIds[0]) : null;
  }

  //////////////////////////////////////////////////////////////////////////////
  // Implied Constituencies
  //////////////////////////////////////////////////////////////////////////////

  /**
   * Returns `true` if this group is implied by the other group, `false` otherwise. This means that instead of selecting a `Constituency` for both this and the other group, selecting one in the other can always be used imply a `Constituency` in this group and that this is true for all of the `Constituency`s in this group.
   * The implication is either direct, i.e., that a `Constituency` is in both groups or via parentage such that the `Constituency` in this group is a parent of a one in the other group.
   * NB. This method only checks for direct implication, e.g, grand parents are not included.
   * @param group - The group to check for implication.
   */
  impliedBy(group: ConstituencyGroup): boolean {
    return isGroupImpliedBy(
      this.data.constituencyIds,
      group.data.constituencyIds,
      (id) => this.root.getConstituency(id).parentConstituency?.id
    );
  }

  /**
   * Returns an implied (as defined in `impliedBy`) `Constituency` in this group if it exists, `null` otherwise.
   * NB. In contrast to `impliedBy`, this method does include grand parents.
   * @param constituency - The constituency to check for implication, i.e., a member of this group or one this group’s members children.
   */
  getImpliedConstituency(constituency: Constituency): Constituency | null {
    const lineageIds = new Array<Id>();
    let current: Constituency | null = constituency;
    while (current != null) {
      lineageIds.push(current.id);
      current = current.parentConstituency;
    }
    const results = this.constituencies.filter((c) => lineageIds.includes(c.id));
    if (results.length > 1) throw new Error(`Multiple constituencies match the lineage: ${lineageIds.join(', ')}`);
    return results[0] ?? null;
  }
}

/**
 * Tell whether one group of constituencies is implied by another, as {@link ConstituencyGroup.impliedBy} defines it, from ids alone. For stored rows that are not in a `DataRoot`.
 * @param own - The constituencies of the group that may be implied.
 * @param other - The constituencies of the group that may imply it.
 * @param parentOf - Gives the constituency that one of `other` is nested within, if any.
 * @param options.allowEmpty - Whether a constituency of `own` may have none in `other`, as while the constituencies are still being entered. @defaultValue false
 * @returns `true` if every constituency of `other` is in `own` or has its parent there and, unless `allowEmpty` is set, every constituency of `own` is in `other` or is the parent of one there.
 */
export function isGroupImpliedBy(
  own: ReadonlyArray<Id>,
  other: ReadonlyArray<Id>,
  parentOf: (id: Id) => Id | null | undefined,
  { allowEmpty = false }: { allowEmpty?: boolean } = {}
): boolean {
  // Only a group of the same or larger size can imply this.
  if (!allowEmpty && own.length > other.length) return false;
  const ownIds = new Set(own);
  const implied = new Set<Id>();
  for (const id of other) {
    const parentId = parentOf(id);
    const isOwn = ownIds.has(id);
    const isParentOwn = parentId != null && ownIds.has(parentId);
    if (!isOwn && !isParentOwn) return false;
    if (isOwn) implied.add(id);
    if (isParentOwn) implied.add(parentId);
  }
  return allowEmpty || own.every((id) => implied.has(id));
}
