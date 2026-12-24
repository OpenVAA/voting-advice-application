import { CODE_INVITATION, isEqualJson, SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
import { isEmptyValue } from '#lib/admin/collections/import/importValues.ts';
import { locateIssue } from '#lib/admin/collections/import/planRows.ts';
import { mergeAnswers } from './mergeAnswers';
import { isSameNomination, mergeNominations, PARENT_KEYS } from './mergeNominations';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type { ImportCommitItem } from '#lib/admin/collections/import/importPlan.type.ts';
import type { ImportItem } from '#lib/admin/collections/import/importValues.ts';
import type { ImportRules } from '#lib/admin/collections/import/planImport.ts';
import type { ItemIssue, PlanningRow } from '#lib/admin/collections/import/planRows.ts';
import type { EntityImportContext } from './entityImportContext';
import type { InterchangeAnswers } from './mergeAnswers';

/** The keys of an entity that the rules decide. */
export const ENTITY_PLANNER_KEYS: ReadonlyArray<string> = ['nominations', 'answers', 'invitation'];

/** What the rules read besides the rows. */
export type EntityRulesInput = {
  /** The context, asked for when the first entity is planned. */
  context: () => EntityImportContext;
  locales: ReadonlyArray<string>;
  defaultLocale: string;
};

/** The import rules of entities, whose collections' kinds are their types. */
export type EntityRules = Required<
  Pick<ImportRules, 'plannerKeys' | 'adjust' | 'fileNotices' | 'commitItem' | 'versions'>
>;

/**
 * The rules an import of entities adds to the planner's: how the nominations, answers and invitations of the file join the stored ones, who may confirm, and what the commit writes of each. An invitation for a contestant with an account or an open invitation is left out, so a file can be imported again.
 * @param input - See {@link EntityRulesInput}.
 */
export function entityRules({ context, locales, defaultLocale }: EntityRulesInput): EntityRules {
  const unserved = new Set<string>();
  let invitationsSkipped = 0;
  let reached: Record<ServedEntityType, ReadonlySet<string>> | undefined;

  function adjust(planned: PlanningRow): void {
    const { row, patchItem, merged, stored } = planned;
    const type = row.kind as EntityType;
    const { elections, questions, modes, mayConfirm, ...access } = context();
    reached ??= { candidate: new Set(access.reached.candidate), organization: new Set(access.reached.organization) };

    function refuse(key: string, issues: ReadonlyArray<ItemIssue>): void {
      row.issues.push(
        ...issues.map((issue) => locateIssue({ ...issue, path: [key, ...issue.path] }, planned, { fromFile: true }))
      );
    }

    if (type === 'candidate') row.names = candidateNames(planned, defaultLocale);

    if (!mayConfirm.entities && (merged.confirmed ?? false) !== (stored?.item.confirmed ?? false))
      refuse('confirmed', [{ code: 'confirm_not_allowed', path: [] }]);

    const given = patchItem.nominations as ReadonlyArray<ImportItem> | undefined;
    if (given?.length) {
      const { nominations, pairs, kept, issues } = mergeNominations({
        type,
        given,
        stored: (stored?.item.nominations ?? []) as Array<ImportItem>,
        records: stored?.records?.nominations ?? [],
        elections,
        mayConfirm: mayConfirm.nominations
      });
      merged.nominations = nominations;
      planned.recordPairs = { nominations: pairs };
      if (kept > 0) row.notices.push({ code: 'nominationsKept', params: { count: kept } });
      refuse('nominations', issues);
    }
    if (!isEmptyValue(patchItem.answers)) {
      const result = mergeAnswers(
        patchItem.answers as Record<string, unknown>,
        (stored?.item.answers ?? {}) as InterchangeAnswers,
        { questions, locales, defaultLocale }
      );
      merged.answers = result.answers;
      for (const locale of result.unserved) unserved.add(locale);
      refuse('answers', result.issues);
    }
    if (isServed(type) && typeof patchItem.invitation === 'string' && patchItem.invitation.trim() !== '') {
      const invitation = patchItem.invitation.trim();
      const mode = invitation.toLowerCase() === CODE_INVITATION ? 'code' : 'email';
      if (reached[type].has(row.externalId)) invitationsSkipped++;
      else if (mode === 'email' && !ADDRESS.test(invitation))
        refuse('invitation', [{ code: 'invalid_invitation', path: [] }]);
      else if (!modes[type].includes(mode)) refuse('invitation', [{ code: `invitation_${mode}_off`, path: [] }]);
      else merged.invitation = mode === 'code' ? CODE_INVITATION : invitation;
    }
  }

  return {
    plannerKeys: ENTITY_PLANNER_KEYS,
    adjust,
    fileNotices: () => [
      ...(invitationsSkipped > 0 ? [{ code: 'invitationsSkipped', params: { count: invitationsSkipped } }] : []),
      ...(unserved.size > 0 ? [{ code: 'unservedLocales', params: { languages: [...unserved].sort() } }] : [])
    ],
    commitItem: (planned, item) => entityCommitItem(planned, item, context().mayConfirm.entities),
    versions: (planned) =>
      changedNominations(planned).flatMap(({ record }) =>
        record ? [{ kind: 'nomination', external_id: record.id, updated_at: record.updated_at }] : []
      )
  };
}

/** Whether a type of entity has editors of its own. */
function isServed(type: EntityType): type is ServedEntityType {
  return (SERVED_ENTITY_TYPES as ReadonlyArray<EntityType>).includes(type);
}

/** The titles of a candidate's row, whose names are no localized texts. */
function candidateNames({ patchItem, merged, stored }: PlanningRow, locale: string): PlanningRow['row']['names'] {
  function nameOf(item: ImportItem | undefined): string {
    return [item?.first_name, item?.last_name].filter((part) => typeof part === 'string' && part !== '').join(' ');
  }
  const file = nameOf(patchItem) && nameOf(merged);
  const before = nameOf(stored?.item);
  return { ...(file ? { file: { [locale]: file } } : {}), ...(before ? { stored: { [locale]: before } } : {}) };
}

/** What an address looks like; the database decides. */
const ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The nominations of a row that are new or changed, each with the row it is stored as. */
function changedNominations({ stored, merged, recordPairs }: PlanningRow) {
  const before = (stored?.item.nominations ?? []) as Array<ImportItem>;
  const pairs = recordPairs?.nominations;
  if (!pairs) return [];
  return ((merged.nominations ?? []) as Array<ImportItem>).flatMap((nomination, index) => {
    const position = pairs[index];
    const from = position === undefined ? undefined : before[position];
    if (from && isSameNomination(from, nomination)) return [];
    return [{ nomination, from, record: position === undefined ? undefined : stored!.records!.nominations[position] }];
  });
}

/** What the commit writes of an entity: its changed columns, the nominations and answers that change, and its invitation. */
function entityCommitItem(planned: PlanningRow, item: ImportCommitItem, mayConfirm: boolean): ImportCommitItem {
  const { nominations: _nominations, answers: _answers, invitation: _invitation, ...columns } = item;
  const { row, stored, merged } = planned;
  const type = row.kind as EntityType;
  // Naming the flag at all takes the permission to confirm, and a new entity is unconfirmed without it.
  if (!stored && !mayConfirm) delete columns.confirmed;
  const nominations = changedNominations(planned).map(({ nomination, from, record }) => ({
    ...(record ? { id: record.id, updated_at: record.updated_at } : {}),
    election: { external_id: nomination.election },
    constituency: { external_id: nomination.constituency },
    election_round: nomination.election_round,
    election_symbol: nomination.election_symbol ?? null,
    ...parentOf(type, nomination, !!record?.requestsParent),
    ...((nomination.confirmed ?? false) === (from?.confirmed ?? false)
      ? {}
      : { confirmed: nomination.confirmed ?? false })
  }));
  const answers = changedAnswers(
    (stored?.item.answers ?? {}) as InterchangeAnswers,
    (merged.answers ?? {}) as InterchangeAnswers
  );
  const { invitation } = merged;
  return {
    ...columns,
    ...(nominations.length > 0 ? { nominations } : {}),
    ...(isEmptyValue(answers) ? {} : { answers }),
    ...(typeof invitation === 'string'
      ? { invitation: invitation === CODE_INVITATION ? { mode: 'code' } : { mode: 'email', email: invitation } }
      : {})
  };
}

/** The parent a nomination is written with. One that asks for a parent that is not in the project goes on asking. */
function parentOf(type: EntityType, nomination: ImportItem, requestsParent: boolean): { parent?: object | null } {
  const keys = PARENT_KEYS[type];
  const key = keys.find((parent) => nomination[parent] !== undefined);
  if (key) return { parent: { type: key, external_id: nomination[key] } };
  return keys.length === 0 || requestsParent ? {} : { parent: null };
}

/** The answers that differ, a removed one as `null`. */
function changedAnswers(before: InterchangeAnswers, after: InterchangeAnswers): Record<string, unknown> {
  return Object.fromEntries(
    [...new Set([...Object.keys(before), ...Object.keys(after)])]
      .filter((id) => !isEqualJson(before[id], after[id]))
      .map((id) => [id, after[id] ?? null])
  );
}
