/** The stored entities of a project as an export writes them and an import is planned against them: with their nominations, answers and invitations, all by external id. */

import { ENTITY_FORMAT, entriesOf, isPlainObject, STRUCTURE_FORMAT } from '@openvaa/app-shared';
import { QUESTION_TYPE } from '@openvaa/data';
import { isEmptyValue } from '#lib/admin/collections/import/importValues.ts';
import { ENTITY_EXPORT_OPTIONS } from '#lib/admin/entities/entityTransfer.ts';
import {
  ANSWER_COLLECTIONS,
  ENTITY_TYPE_BY_COLLECTION,
  PARENT_KEYS
} from '#lib/admin/entities/import/entityCollections.ts';
import { electionsByExternalId, questionsByExternalId } from '#lib/admin/entities/import/entityImportContext.ts';
import { ENTITY_PLANNER_KEYS } from '#lib/admin/entities/import/entityRules.ts';
import { nominationKey } from '#lib/admin/entities/import/mergeNominations.ts';
import { idToExternalId } from './collectionImport';
import { readStoredRows } from './storedRows';
import type { AnyImportPatch, ServedEntityType } from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type { ImportStoredRows, StoredRecords } from '#lib/admin/collections/import/importPlan.type.ts';
import type { ImportItem } from '#lib/admin/collections/import/importValues.ts';
import type { EntityImportContext, ImportQuestion } from '#lib/admin/entities/import/entityImportContext.ts';
import type { CollectionRow, createAdminWriter, EntityReach, NominationRow } from '#lib/api/adminWriter.ts';
import type { QuestionRowsRead } from './questionReader';
import type { RowCompletion, StoredRead, StoredReader, StoredRequest } from './storedRows';

/** The writer's methods that a read of entities uses. */
export type EntityReadWriter = Pick<
  ReturnType<typeof createAdminWriter>,
  'listCollectionRows' | 'listNominationRows' | 'listQuestionInterchangeRows' | 'getEntityReach' | 'callerMayOnProject'
>;

const ENTITY_COLLECTIONS = Object.keys(ENTITY_TYPE_BY_COLLECTION);

/**
 * What reads the stored entities. An import gets every nomination, the answers when its file gives any, and the context its rules need, which names who can be reached but no address. An export holds the collections that its options name, or all when they name none, the answers and the addresses only when asked for, and leaves out the test candidates and parties with their nominations, and the nominations that ask for a parent the project does not have.
 * @param writer - The admin's writer.
 * @param locales - The project's locales: text of an answer in any other is left out of an export.
 */
export function entityReader(writer: EntityReadWriter, locales: ReadonlyArray<string>): StoredReader {
  return (request) =>
    readEntities(request, writer, locales, {
      structure: readStoredRows(STRUCTURE_FORMAT, writer, locales),
      questionRows: writer.listQuestionInterchangeRows()
    });
}

/**
 * Read the stored entities as {@link entityReader} does, with reads of the electoral structure and the question rows that are made already.
 * @param request - What they are read for.
 * @param writer - The admin's writer.
 * @param locales - The project's locales.
 * @param reads - The reads.
 */
export async function readEntities(
  request: StoredRequest,
  writer: EntityReadWriter,
  locales: ReadonlyArray<string>,
  reads: { structure: Promise<StoredRead>; questionRows: QuestionRowsRead }
): Promise<StoredRead> {
  const options = 'options' in request ? new Set(request.options) : undefined;
  const withAnswers =
    'patch' in request ? givesAnswers(request.patch) : request.options.includes(ENTITY_EXPORT_OPTIONS.answers);
  const withAddresses = !!options?.has(ENTITY_EXPORT_OPTIONS.addresses);
  const [structure, questionRows, nominations, reach, mayConfirm] = await Promise.all([
    reads.structure,
    reads.questionRows,
    writer.listNominationRows(),
    !options || withAddresses ? writer.getEntityReach() : undefined,
    options ? undefined : readMayConfirm(writer)
  ]);
  if (structure.type !== 'success') return structure;
  if (nominations.type !== 'success' || questionRows.type !== 'success' || (reach && reach.type !== 'success'))
    return { type: 'failure' };

  const questions = questionsByExternalId(
    questionRows.categories.map(({ id, draft }) => ({ external_id: id, draft })),
    questionRows.questions.flatMap(({ external_id, category_id, type, choices, custom_data, draft }) =>
      external_id === null ? [] : [{ external_id, category: category_id, type, choices, custom_data, draft }]
    )
  );
  const answered: AnswerReading = {
    externalIds: new Map(questionRows.questions.map(({ id, external_id }) => [id, external_id])),
    questions,
    locales: options ? locales : undefined,
    unservedLocales: new Set(),
    omitted: 0
  };
  const pending = nominations.rows.filter(
    ({ requests_parent, parent_nomination_id }) => requests_parent !== null && parent_nomination_id === null
  );
  const listed = options ? nominations.rows.filter((row) => !pending.includes(row)) : nominations.rows;
  const chosen = ENTITY_COLLECTIONS.filter((name) => options?.has(name));

  let pendingParents = 0;
  const completion: RowCompletion = {
    virtual: withAnswers ? ENTITY_PLANNER_KEYS.filter((key) => key !== 'answers') : ENTITY_PLANNER_KEYS,
    omitTest: !!options,
    complete: (rows) => {
      const held = new Set(ENTITY_COLLECTIONS.flatMap((name) => rows[name].map(({ id }) => id)));
      pendingParents = pending.filter((row) => held.has(nomineeOf(row).id)).length;
      if (withAnswers)
        for (const name of ANSWER_COLLECTIONS.filter((each) => chosen.length === 0 || chosen.includes(each)))
          for (const row of rows[name])
            if (isPlainObject(row.answers)) row.answers = interchangeAnswers(row.answers, answered);
      if (withAddresses && reach) giveAddresses(rows, reach.reach.reached);
      return { type: 'success', records: giveNominations(rows, listed, nominations.rows) };
    }
  };
  const read = await readStoredRows(ENTITY_FORMAT, writer, locales, completion);
  if (read.type !== 'success') return read;

  if (!reach || !mayConfirm) {
    const { document } = read;
    if (chosen.length > 0) for (const name of ENTITY_COLLECTIONS) if (!chosen.includes(name)) document[name] = [];
    const unservedLocales = [...answered.unservedLocales.union(new Set(read.stored.unservedLocales))].sort();
    return {
      ...read,
      stored: { ...read.stored, unservedLocales },
      pendingParents,
      answersOmitted: answered.omitted
    };
  }
  const context: EntityImportContext = {
    elections: electionsByExternalId(
      structure.stored.items.elections.map(({ item }) => item),
      structure.stored.items.constituency_groups.map(({ item }) => item)
    ),
    questions,
    reached: { candidate: reachedOf(reach.reach, 'candidate'), organization: reachedOf(reach.reach, 'organization') },
    modes: reach.reach.modes,
    mayConfirm,
    nominated: nominatedParents(read.stored),
    parties: Object.fromEntries(
      read.stored.items.factions.map(({ item }) => [item.external_id, item.organization as string])
    )
  };
  return { ...read, stored: { ...read.stored, context } };
}

/** What the caller may confirm. */
async function readMayConfirm(writer: EntityReadWriter): Promise<EntityImportContext['mayConfirm']> {
  const [entities, nominations] = await Promise.all([
    writer.callerMayOnProject('entity.confirm'),
    writer.callerMayOnProject('nomination.confirm')
  ]);
  return { entities, nominations };
}

/** Whether a patch gives any answer. */
function givesAnswers(patch: AnyImportPatch): boolean {
  return ANSWER_COLLECTIONS.some((name) => entriesOf(patch, name).some(({ item }) => item.answers !== undefined));
}

/** The nominations of the entities that another nomination can name as its parent. */
function nominatedParents({ items }: ImportStoredRows): Array<string> {
  const parents = new Set(Object.values(PARENT_KEYS).flat());
  return Object.entries(ENTITY_TYPE_BY_COLLECTION)
    .filter(([, type]) => parents.has(type))
    .flatMap(([name, type]) =>
      items[name].flatMap(({ item }) =>
        ((item.nominations ?? []) as Array<ImportItem>).map((nomination) =>
          nominationKey(type, item.external_id as string, nomination)
        )
      )
    );
}

/** The external ids of the contestants of a type that can be reached. */
function reachedOf({ reached }: EntityReach, type: ServedEntityType): Array<string> {
  return reached.filter((each) => each.type === type).map(({ external_id }) => external_id);
}

/** Give each contestant that can be reached at an address the address. */
function giveAddresses(rows: Readonly<Record<string, Array<CollectionRow>>>, reached: EntityReach['reached']): void {
  const addresses = new Map(reached.map(({ type, external_id, email }) => [`${type}:${external_id}`, email]));
  for (const [name, own] of Object.entries(rows)) {
    const type = ENTITY_TYPE_BY_COLLECTION[name];
    if (type) for (const row of own) row.invitation = addresses.get(`${type}:${row.external_id}`) ?? null;
  }
}

/**
 * Give each entity its nominations, ordered by election, round and constituency.
 * @param rows - The rows of the entities, the elections and the constituencies.
 * @param listed - The nominations to give.
 * @param all - Every nomination, which names the parents.
 * @returns For each entity, the rows its nominations are stored as.
 */
function giveNominations(
  rows: Readonly<Record<string, Array<CollectionRow>>>,
  listed: ReadonlyArray<NominationRow>,
  all: ReadonlyArray<NominationRow>
): Record<string, Array<StoredRecords | undefined>> {
  const externalIds = new Map(Object.entries(rows).map(([name, own]) => [name, idToExternalId(own)]));
  const nominees = new Map(all.map((row) => [row.id, nomineeOf(row)]));
  const byEntity = new Map<string, Array<{ item: ImportItem; row: NominationRow }>>();
  for (const row of listed) {
    const { id: entityId } = nominees.get(row.id)!;
    const parent = row.parent_nomination_id === null ? undefined : nominees.get(row.parent_nomination_id);
    // A faction's party is told by the faction's own row.
    const named = parent && row.faction_id === null;
    const item: ImportItem = {
      election: externalIds.get('elections')?.get(row.election_id),
      constituency: externalIds.get('constituencies')?.get(row.constituency_id),
      ...(named ? { [parent.type]: externalIds.get(`${parent.type}s`)?.get(parent.id) } : {}),
      election_round: row.election_round ?? 1,
      ...(row.election_symbol === null ? {} : { election_symbol: row.election_symbol }),
      confirmed: row.confirmed
    };
    const own = byEntity.get(entityId) ?? [];
    byEntity.set(entityId, own);
    own.push({ item, row });
  }
  return Object.fromEntries(
    ENTITY_COLLECTIONS.map((name) => [
      name,
      rows[name].map((entity) => {
        const own = byEntity.get(entity.id);
        if (!own) return undefined;
        own.sort((a, b) => sortKey(a.item).localeCompare(sortKey(b.item)));
        entity.nominations = own.map(({ item }) => item);
        return {
          nominations: own.map(({ row: { id, updated_at, requests_parent, parent_nomination_id } }) => ({
            id,
            updated_at,
            ...(requests_parent !== null && parent_nomination_id === null ? { requestsParent: true } : {})
          }))
        };
      })
    ])
  );
}

function sortKey({ election, election_round, constituency }: ImportItem): string {
  return [election, String(election_round).padStart(4, '0'), constituency].join('\n');
}

/** The entity a nomination nominates. */
function nomineeOf(row: NominationRow): { type: EntityType; id: string } {
  const type = Object.values(ENTITY_TYPE_BY_COLLECTION).find((each) => row[`${each}_id`] !== null)!;
  return { type, id: row[`${type}_id`]! };
}

/**
 * What stored answers are read with, and what the read leaves out of them.
 * - `externalIds`: every question's external id by its id.
 * - `locales`: the locales whose text is kept; every one when left out.
 * - `unservedLocales`: gets the locales whose text is left out.
 * - `omitted`: counts the answers left out because their question is a draft or has no external id.
 */
type AnswerReading = {
  externalIds: ReadonlyMap<string, string | null>;
  questions: Readonly<Record<string, ImportQuestion>>;
  locales?: ReadonlyArray<string>;
  unservedLocales: Set<string>;
  omitted: number;
};

/**
 * Stored answers by the questions' external ids, without the images and the answers to drafts and to questions that are gone or have no external id, none of which an import takes.
 * @param answers - The answers by the questions' ids.
 * @param reading - See {@link AnswerReading}.
 */
function interchangeAnswers(answers: Record<string, unknown>, reading: AnswerReading): Record<string, unknown> | null {
  const { externalIds, questions, locales, unservedLocales } = reading;

  function served(value: unknown): unknown {
    if (!locales || !isPlainObject(value)) return value ?? undefined;
    const kept = Object.entries(value).filter(([locale]) => {
      if (locales.includes(locale)) return true;
      unservedLocales.add(locale);
      return false;
    });
    return kept.length > 0 ? Object.fromEntries(kept) : undefined;
  }

  const entries = Object.entries(answers).flatMap(([id, answer]): Array<[string, unknown]> => {
    const externalId = externalIds.get(id);
    if (externalId === undefined || !isPlainObject(answer)) return [];
    const question = externalId === null ? undefined : questions[externalId];
    if (!question || question.draft) {
      if (!isEmptyValue(answer.value)) reading.omitted++;
      return [];
    }
    if (question.type === QUESTION_TYPE.Image) return [];
    const value = served(answer.value);
    const info = served(answer.info);
    return value === undefined ? [] : [[externalId!, { value, ...(info === undefined ? {} : { info }) }]];
  });
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}
