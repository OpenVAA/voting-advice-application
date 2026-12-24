import { isClearToken } from '@openvaa/app-shared';
import { ENTITY_TYPE } from '@openvaa/data';
import { isEmptyValue } from '#lib/admin/collections/import/importValues.ts';
import { admits, parentRule } from '#lib/admin/nominations/nominationDraft.ts';
import type { EntityType } from '@openvaa/data';
import type { StoredRecord } from '#lib/admin/collections/import/importPlan.type.ts';
import type { ImportItem } from '#lib/admin/collections/import/importValues.ts';
import type { ItemIssue } from '#lib/admin/collections/import/planRows.ts';
import type { ImportElection } from './entityImportContext';

/**
 * The nominations of one entity of an import joined with its stored ones. An import adds and changes nominations and never removes one.
 */

/** The parents a nomination of each type of entity can name, by the key that names them. A faction stands under its own party, which its row tells. */
export const PARENT_KEYS: Readonly<Record<EntityType, ReadonlyArray<EntityType>>> = {
  [ENTITY_TYPE.Candidate]: [ENTITY_TYPE.Organization, ENTITY_TYPE.Faction],
  [ENTITY_TYPE.Organization]: [ENTITY_TYPE.Alliance],
  [ENTITY_TYPE.Faction]: [],
  [ENTITY_TYPE.Alliance]: []
};

/** The longest election symbol the database takes. */
const MAX_SYMBOL_LENGTH = 50;

/** What a merge of nominations reads. */
export type NominationMergeInput = {
  type: EntityType;
  /** The nominations the file gives, whose values may be the clear token. */
  given: ReadonlyArray<ImportItem>;
  stored: ReadonlyArray<ImportItem>;
  /** The stored nominations' rows, in the same order. */
  records: ReadonlyArray<StoredRecord>;
  /** The project's elections by external id, those the file adds included. */
  elections: Readonly<Record<string, ImportElection>>;
  mayConfirm: boolean;
};

/**
 * The result of a merge.
 * - `nominations`: the given nominations in file order, then the stored ones the file does not name.
 * - `pairs`: the place of each among the stored ones, `undefined` for a new one.
 * - `kept`: how many stored ones the file does not name.
 * - `issues`: the problems, each at `[position, key]`.
 */
export type NominationMerge = {
  nominations: Array<ImportItem>;
  pairs: Array<number | undefined>;
  kept: number;
  issues: Array<ItemIssue>;
};

/**
 * Join the given nominations with the stored ones.
 *
 * An election or a constituency the file leaves out is filled in when only one is possible, and a round with the election's current one. A given nomination is the stored one of the same election, constituency, round and parent. With another parent, or none given, it is the only stored one of that contest that the file does not name otherwise; without such a one it is new.
 * @param input - See {@link NominationMergeInput}.
 */
export function mergeNominations({
  type,
  given,
  stored,
  records,
  elections,
  mayConfirm
}: NominationMergeInput): NominationMerge {
  const issues: Array<ItemIssue> = [];
  const parentKeys = PARENT_KEYS[type];
  const completed = given.map((nomination) => withContest(nomination, type, elections));
  const free = new Set(stored.keys());

  /** The free stored nominations of a given one's contest. */
  function ofContest(nomination: ImportItem): Array<number> {
    return [...free].filter((index) => contestOf(stored[index]) === contestOf(nomination));
  }

  const pairs = new Array<number | undefined>(completed.length).fill(undefined);
  completed.forEach((nomination, position) => {
    if (!parentKeys.some((key) => !isEmptyValue(nomination[key]))) return;
    const match = ofContest(nomination).find((index) =>
      parentKeys.every((key) => (stored[index][key] ?? null) === (textOf(nomination[key]) ?? null))
    );
    if (match === undefined) return;
    pairs[position] = match;
    free.delete(match);
  });
  completed.forEach((nomination, position) => {
    if (pairs[position] !== undefined) return;
    const contest = contestOf(nomination);
    const rivals = completed.filter((other, index) => pairs[index] === undefined && contestOf(other) === contest);
    const candidates = ofContest(nomination);
    if (candidates.length === 1 && rivals.length === 1) {
      pairs[position] = candidates[0];
      free.delete(candidates[0]);
    } else if (candidates.length > 0 && !parentKeys.some((key) => !isEmptyValue(nomination[key])))
      issues.push({ code: 'nomination_ambiguous', path: [position, 'election'] });
  });

  const nominations = completed.map((nomination, position) => {
    const index = pairs[position];
    return mergeOne(index === undefined ? {} : stored[index], nomination, parentKeys);
  });
  nominations.forEach((nomination, position) => {
    const index = pairs[position];
    const before = index === undefined ? undefined : stored[index];
    if (before && isSameNomination(before, nomination)) return;
    issues.push(
      ...nominationIssues(nomination, {
        type,
        before,
        election: elections[nomination.election as string],
        requestsParent: index !== undefined && !!records[index]?.requestsParent,
        mayConfirm
      }).map((issue) => ({ ...issue, path: [position, ...issue.path] }))
    );
  });

  const unnamed = [...free];
  const all = [...nominations, ...unnamed.map((index) => stored[index])];
  const seen = new Set<string>();
  all.slice(0, nominations.length).forEach((nomination, position) => {
    const key = JSON.stringify([contestOf(nomination), ...parentKeys.map((parent) => nomination[parent] ?? null)]);
    if (seen.has(key)) issues.push({ code: 'nomination_duplicate', path: [position, 'election'] });
    seen.add(key);
  });
  return {
    nominations: all,
    pairs: [...pairs, ...unnamed],
    kept: given.length > 0 ? unnamed.length : 0,
    issues
  };
}

/** Whether two nominations say the same. */
export function isSameNomination(a: ImportItem, b: ImportItem): boolean {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) =>
    key === 'confirmed' ? (a[key] ?? false) === (b[key] ?? false) : a[key] === b[key]
  );
}

/** A nomination's election, constituency and round, as one value. */
function contestOf({ election, constituency, election_round }: ImportItem): string {
  return JSON.stringify([election, constituency, election_round ?? 1]);
}

/** A given nomination with what can only be one thing filled in. */
function withContest(
  nomination: ImportItem,
  type: EntityType,
  elections: Readonly<Record<string, ImportElection>>
): ImportItem {
  const possible = isEmptyValue(nomination.election)
    ? Object.keys(elections).filter((id) => admits(elections[id].shape, type))
    : [nomination.election as string];
  const election = possible.length === 1 ? possible[0] : undefined;
  const { constituencies = [], round } = (election === undefined ? undefined : elections[election]) ?? {};
  const constituency = isEmptyValue(nomination.constituency)
    ? constituencies.length === 1
      ? constituencies[0]
      : undefined
    : nomination.constituency;
  const election_round = textOf(nomination.election_round) ?? round ?? 1;
  return { ...nomination, election, constituency, election_round };
}

/** A stored nomination, or an empty one, with a given one's values. */
function mergeOne(stored: ImportItem, given: ImportItem, parentKeys: ReadonlyArray<string>): ImportItem {
  const merged: ImportItem = { ...stored };
  const givesParent = parentKeys.some((key) => !isEmptyValue(given[key]) && !isClearToken(given[key]));
  if (givesParent) for (const key of parentKeys) delete merged[key];
  for (const [key, value] of Object.entries(given)) {
    if (isClearToken(value)) delete merged[key];
    else if (!isEmptyValue(value)) merged[key] = value;
  }
  return merged;
}

/** The problems of a new or changed nomination, each at `[key]`. A reference that names no row is the planner's to report. */
function nominationIssues(
  nomination: ImportItem,
  {
    type,
    before,
    election,
    requestsParent,
    mayConfirm
  }: {
    type: EntityType;
    before?: ImportItem;
    election?: ImportElection;
    requestsParent: boolean;
    mayConfirm: boolean;
  }
): Array<ItemIssue> {
  const issues: Array<ItemIssue> = [];
  const symbol = nomination.election_symbol;
  if (typeof symbol === 'string' && symbol.length > MAX_SYMBOL_LENGTH)
    issues.push({ code: 'symbol_too_long', path: ['election_symbol'], params: { max: MAX_SYMBOL_LENGTH } });
  if (!mayConfirm && (nomination.confirmed ?? false) !== (before?.confirmed ?? false))
    issues.push({ code: 'confirm_not_allowed', path: ['confirmed'] });
  if (!election) return issues;
  if (!admits(election.shape, type))
    return [...issues, { code: 'nomination_not_admitted', path: ['election'], params: { id: nomination.election } }];
  const { constituency } = nomination;
  if (typeof constituency === 'string' && !election.constituencies.includes(constituency))
    issues.push({
      code: 'constituency_not_in_election',
      path: ['constituency'],
      params: { id: constituency, election: nomination.election }
    });
  const parents = PARENT_KEYS[type].filter((key) => nomination[key] !== undefined);
  const { types, required } = parentRule(election.shape, type);
  if (parents.length > 1) issues.push({ code: 'nomination_two_parents', path: [parents[1]] });
  const refused = parents.find((key) => !types.includes(key));
  if (refused) issues.push({ code: 'nomination_parent_refused', path: [refused], params: { id: nomination.election } });
  else if (parents.length === 0 && required && (!requestsParent || nomination.confirmed === true))
    issues.push({
      code: 'nomination_parent_required',
      path: [PARENT_KEYS[type][0]],
      params: { id: nomination.election }
    });
  return issues;
}

/** A given value, or `undefined` when it is empty or the clear token. */
function textOf(value: unknown): unknown {
  return isEmptyValue(value) || isClearToken(value) ? undefined : value;
}
