import { SERVED_ENTITY_TYPES } from '@openvaa/app-shared';

/**
 * The scope rules the Admin App's category and question forms share: when two stored scopes mean the same, and which stored entity types a save keeps although the form does not offer them.
 */

/** The elections and constituencies a category's or question's scope may name. */
export type EditorScope = {
  elections: ReadonlyArray<{ id: string }>;
  constituencies: ReadonlyArray<{ id: string }>;
};

/** The entity types the admin's category and question forms offer. */
export const FORM_ENTITY_TYPES = SERVED_ENTITY_TYPES;

/** A scope group of the forms' `ScopeFields`. */
export type ScopeGroup = 'elections' | 'constituencies' | 'entityTypes';

/**
 * The ids of the scope groups `ScopeFields` renders under a base id; each group's first option has the group's id with `-first`.
 * @param id - The base id.
 * @returns Each group's id.
 */
export function scopeGroupIds(id: string): Readonly<Record<ScopeGroup, string>> {
  return { elections: `${id}-elections`, constituencies: `${id}-constituencies`, entityTypes: `${id}-entity-types` };
}

/**
 * The scope group an `unknownScope` error is shown on: the first one shown. The elections are shown only when there is more than one, the constituencies only when there are any.
 * @param scope - The project's elections and constituencies.
 * @returns The group.
 */
export function scopeErrorGroup(scope: EditorScope): ScopeGroup {
  return scope.elections.length > 1 ? 'elections' : scope.constituencies.length > 0 ? 'constituencies' : 'entityTypes';
}

/**
 * The checked entity types with the stored ones the form does not offer, unless the check means all.
 * @param checked - The entity types checked in the form, or `null` when none was, which means all.
 * @param stored - The entity types as stored.
 * @returns The checked types followed by the stored types outside {@link FORM_ENTITY_TYPES}, or `null`.
 */
export function withUnofferedTypes<TType extends string>(
  checked: Array<TType> | null,
  stored: ReadonlyArray<TType> | null
): Array<TType> | null {
  if (checked === null) return null;
  const unoffered = (stored ?? []).filter((type) => !(FORM_ENTITY_TYPES as ReadonlyArray<string>).includes(type));
  return [...checked, ...unoffered];
}

/**
 * Whether two scope lists mean the same: the same ids in any order, or both all (`null` or empty).
 * @param a - One list.
 * @param b - The other list.
 * @returns `true` when both name the same set of ids.
 */
export function sameIdList(a: ReadonlyArray<string> | null, b: ReadonlyArray<string> | null): boolean {
  const first = new Set(a ?? []);
  const second = new Set(b ?? []);
  return first.size === second.size && [...first].every((id) => second.has(id));
}
