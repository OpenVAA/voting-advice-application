import { CODE_INVITATION, SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
import { isEmptyValue } from '#lib/admin/collections/import/importValues.ts';
import { locateIssue } from '#lib/admin/collections/import/planRows.ts';
import { isEmailLike } from '#lib/utils/email.ts';
import { ENTITY_TYPE_BY_COLLECTION, PARENT_KEYS } from './entityCollections';
import { mergeAnswers } from './mergeAnswers';
import { mergeNominations, nominationKey } from './mergeNominations';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type {
  ImportCommitItem,
  ImportNotice,
  SharedNoticeCode,
  StoredRecord
} from '#lib/admin/collections/import/importPlan.type.ts';
import type { ImportItem } from '#lib/admin/collections/import/importValues.ts';
import type { ImportRules } from '#lib/admin/collections/import/planImport.ts';
import type { PlanningRow } from '#lib/admin/collections/import/planRows.ts';
import type { EntityIssue, EntityNoticeCode } from './entityImportCodes';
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

    function refuse(key: string, issues: ReadonlyArray<EntityIssue>): void {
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
      if (kept > 0) row.notices.push(entityNotice('nominationsKept', { count: kept }));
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
      else if (mode === 'email' && !isEmailLike(invitation))
        refuse('invitation', [{ code: 'invalid_invitation', path: [] }]);
      else if (!modes[type].includes(mode)) refuse('invitation', [{ code: `invitation_${mode}_off`, path: [] }]);
      else merged.invitation = mode === 'code' ? CODE_INVITATION : invitation;
    }
  }

  return {
    plannerKeys: ENTITY_PLANNER_KEYS,
    adjust,
    fileNotices: (rows) => {
      const parents = createdParents(rows, context);
      return [
        ...(parents.length > 0 ? [entityNotice('parentsCreated', { count: parents.length, ids: parents })] : []),
        ...(invitationsSkipped > 0 ? [entityNotice('invitationsSkipped', { count: invitationsSkipped })] : []),
        ...(unserved.size > 0 ? [entityNotice('unservedLocales', { languages: [...unserved].sort() })] : [])
      ];
    },
    commitItem: (planned, item) => entityCommitItem(planned, item, context().mayConfirm.entities),
    versions: (planned) =>
      changedNominations(planned).flatMap(({ record }) =>
        record ? [{ kind: 'nomination', id: record.id, updated_at: record.updated_at }] : []
      )
  };
}

function entityNotice(code: EntityNoticeCode | SharedNoticeCode, params: ImportNotice['params']): ImportNotice {
  return { code, params };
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

/** The nominations of a row that are new or that its changes name, each with the row it is stored as. */
function changedNominations({ row, stored, merged, recordPairs }: PlanningRow): Array<{
  nomination: ImportItem;
  from?: ImportItem;
  record?: StoredRecord;
}> {
  const before = (stored?.item.nominations ?? []) as Array<ImportItem>;
  const pairs = recordPairs?.nominations;
  if (!pairs) return [];
  const changed = new Set(row.changes.map(({ ref }) => (ref.at === 'record' ? ref.index : undefined)));
  return ((merged.nominations ?? []) as Array<ImportItem>).flatMap((nomination, index) => {
    const position = pairs[index];
    if (position === undefined) return [{ nomination }];
    return changed.has(index)
      ? [{ nomination, from: before[position], record: stored!.records!.nominations[position] }]
      : [];
  });
}

/**
 * The external ids of the parents for which the database creates a nomination, because a new or changed nomination names them and neither the project nor the file nominates them there. A faction's nomination needs one of its party.
 */
function createdParents(rows: ReadonlyArray<PlanningRow>, context: () => EntityImportContext): Array<string> {
  const entities = rows.filter(
    ({ collection, row }) => Object.hasOwn(ENTITY_TYPE_BY_COLLECTION, collection) && row.outcome !== 'error'
  );
  if (entities.length === 0) return [];
  const nominated = new Set(context().nominated);
  const parties = new Map(Object.entries(context().parties));
  for (const { row, merged } of entities) {
    const type = row.kind as EntityType;
    if (type === 'faction') parties.set(row.externalId, merged.organization as string);
    for (const nomination of (merged.nominations ?? []) as Array<ImportItem>)
      nominated.add(nominationKey(type, row.externalId, nomination));
  }
  const created = new Map<string, string>();

  function need(type: EntityType, externalId: string | undefined, nomination: ImportItem): void {
    if (externalId === undefined) return;
    const key = nominationKey(type, externalId, nomination);
    if (nominated.has(key)) return;
    nominated.add(key);
    created.set(`${type}:${externalId}`, externalId);
    if (type === 'faction') need('organization', parties.get(externalId), nomination);
  }

  for (const planned of entities) {
    const type = planned.row.kind as EntityType;
    for (const { nomination } of changedNominations(planned)) {
      if (type === 'faction') need('organization', parties.get(planned.row.externalId), nomination);
      for (const key of PARENT_KEYS[type]) need(key, nomination[key] as string | undefined, nomination);
    }
  }
  return [...created.values()];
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
  const after = (merged.answers ?? {}) as InterchangeAnswers;
  const answers = Object.fromEntries(
    row.changes.flatMap(({ ref }) => (ref.at === 'answer' ? [[ref.question, after[ref.question] ?? null]] : []))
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
