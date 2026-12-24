/** The stored entities of a project as an export writes them and an import is planned against them: with their nominations, answers and invitations, all by external id. */

import { ENTITY_FORMAT, isPlainObject, STRUCTURE_FORMAT } from '@openvaa/app-shared';
import { ENTITY_TYPE, QUESTION_TYPE } from '@openvaa/data';
import { ENTITY_EXPORT_OPTIONS } from '#lib/admin/entities/entityTransfer.ts';
import { importElections, importQuestions } from '#lib/admin/entities/import/entityImportContext.ts';
import { ENTITY_PLANNER_KEYS } from '#lib/admin/entities/import/entityRules.ts';
import { idToExternalId } from './collectionImport';
import { readStoredRows } from './storedRows';
import type { AnyImportPatch, ServedEntityType } from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type { StoredRecords } from '#lib/admin/collections/import/importPlan.type.ts';
import type { ImportItem } from '#lib/admin/collections/import/importValues.ts';
import type { EntityImportContext, ImportQuestion } from '#lib/admin/entities/import/entityImportContext.ts';
import type { CollectionRow, createAdminWriter, EntityReach, NominationRow } from '#lib/api/adminWriter.ts';
import type { RowCompletion, StoredReader } from './storedRows';

/** The writer's methods that a read of entities uses. */
export type EntityReadWriter = Pick<
  ReturnType<typeof createAdminWriter>,
  'listCollectionRows' | 'listNominationRows' | 'listQuestionInterchangeRows' | 'getEntityReach' | 'callerMayOnProject'
>;

/** The type of the entities of each collection. */
const TYPE_BY_COLLECTION: Readonly<Record<string, EntityType>> = {
  organizations: ENTITY_TYPE.Organization,
  candidates: ENTITY_TYPE.Candidate,
  factions: ENTITY_TYPE.Faction,
  alliances: ENTITY_TYPE.Alliance
};

/**
 * What reads the stored entities. An import gets every nomination, the answers when its file gives any, and the context its rules need, which names who can be reached but no address. An export holds the collections that its options name, or all when they name none, the answers and the addresses only when asked for, and leaves out the nominations that ask for a parent the project does not have.
 * @param writer - The admin's writer.
 * @param locales - The project's locales: text of an answer in any other is left out of an export.
 */
export function entityReader(writer: EntityReadWriter, locales: ReadonlyArray<string>): StoredReader {
  return async (request) => {
    const options = 'options' in request ? new Set(request.options) : undefined;
    const withAnswers = options
      ? options.has(ENTITY_EXPORT_OPTIONS.answers)
      : givesAnswers((request as { patch: AnyImportPatch }).patch);
    const [structure, nominations, questionRows, reach, mayConfirmEntities, mayConfirmNominations] = await Promise.all([
      readStoredRows(STRUCTURE_FORMAT, writer, locales),
      writer.listNominationRows(),
      writer.listQuestionInterchangeRows(),
      writer.getEntityReach(),
      writer.callerMayOnProject('entity.confirm'),
      writer.callerMayOnProject('nomination.confirm')
    ]);
    if (structure.type !== 'success') return structure;
    if (nominations.type !== 'success' || questionRows.type !== 'success' || reach.type !== 'success')
      return { type: 'failure' };

    const questions = importQuestions(
      questionRows.categories.map(({ id, draft }) => ({ external_id: id, draft })),
      questionRows.questions.flatMap(({ external_id, category_id, type, choices, custom_data, draft }) =>
        external_id === null ? [] : [{ external_id, category: category_id, type, choices, custom_data, draft }]
      )
    );
    const answered = {
      externalIds: idToExternalId(questionRows.questions),
      questions,
      locales: options ? locales : undefined
    };
    const pending = nominations.rows.filter(
      ({ requests_parent, parent_nomination_id }) => requests_parent !== null && parent_nomination_id === null
    );
    const listed = options ? nominations.rows.filter((row) => !pending.includes(row)) : nominations.rows;

    const completion: RowCompletion = {
      virtual: withAnswers ? ENTITY_PLANNER_KEYS.filter((key) => key !== 'answers') : ENTITY_PLANNER_KEYS,
      complete: (rows) => {
        if (withAnswers)
          for (const row of Object.values(rows).flat())
            if (isPlainObject(row.answers)) row.answers = interchangeAnswers(row.answers, answered);
        if (options?.has(ENTITY_EXPORT_OPTIONS.addresses)) giveAddresses(rows, reach.reach.reached);
        return { type: 'success', records: giveNominations(rows, listed, nominations.rows) };
      }
    };
    const read = await readStoredRows(ENTITY_FORMAT, writer, locales, completion);
    if (read.type !== 'success') return read;

    if (options) {
      const chosen = Object.keys(TYPE_BY_COLLECTION).filter((name) => options.has(name));
      const { document } = read;
      if (chosen.length > 0)
        for (const name of Object.keys(TYPE_BY_COLLECTION)) if (!chosen.includes(name)) document[name] = [];
      return { ...read, pendingParents: pending.length };
    }
    const context: EntityImportContext = {
      elections: importElections(
        structure.stored.items.elections.map(({ item }) => item),
        structure.stored.items.constituency_groups.map(({ item }) => item)
      ),
      questions,
      reached: { candidate: reachedOf(reach.reach, 'candidate'), organization: reachedOf(reach.reach, 'organization') },
      modes: { candidate: reach.reach.modes.candidate ?? [], organization: reach.reach.modes.organization ?? [] },
      mayConfirm: { entities: mayConfirmEntities, nominations: mayConfirmNominations }
    };
    return { ...read, stored: { ...read.stored, context } };
  };
}

/** Whether a patch gives any answer. */
function givesAnswers(patch: AnyImportPatch): boolean {
  const entries = (['candidates', 'organizations'] as const).flatMap(
    (key) => (patch as unknown as Record<string, ReadonlyArray<{ item: ImportItem }>>)[key] ?? []
  );
  return entries.some(({ item }) => item.answers !== undefined);
}

/** The external ids of the contestants of a type that can be reached. */
function reachedOf({ reached }: EntityReach, type: ServedEntityType): Array<string> {
  return reached.filter((each) => each.type === type).map(({ external_id }) => external_id);
}

/** Give each contestant that can be reached at an address the address. */
function giveAddresses(rows: Readonly<Record<string, Array<CollectionRow>>>, reached: EntityReach['reached']): void {
  const addresses = new Map(reached.map(({ type, external_id, email }) => [`${type}:${external_id}`, email]));
  for (const [name, own] of Object.entries(rows)) {
    const type = TYPE_BY_COLLECTION[name];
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
    Object.keys(TYPE_BY_COLLECTION).map((name) => [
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
  const type = Object.values(TYPE_BY_COLLECTION).find((each) => row[`${each}_id`] !== null)!;
  return { type, id: row[`${type}_id`]! };
}

/**
 * Stored answers by the questions' external ids, without the images and the answers to drafts and to questions that are gone, none of which an import takes.
 * @param answers - The answers by the questions' ids.
 * @param options - `locales`: the locales whose text is kept; every one when left out.
 */
function interchangeAnswers(
  answers: Record<string, unknown>,
  {
    externalIds,
    questions,
    locales
  }: {
    externalIds: ReadonlyMap<string, string>;
    questions: Readonly<Record<string, ImportQuestion>>;
    locales?: ReadonlyArray<string>;
  }
): Record<string, unknown> | null {
  function served(value: unknown): unknown {
    if (!locales || !isPlainObject(value)) return value ?? undefined;
    const kept = Object.entries(value).filter(([locale]) => locales.includes(locale));
    return kept.length > 0 ? Object.fromEntries(kept) : undefined;
  }
  const entries = Object.entries(answers).flatMap(([id, answer]): Array<[string, unknown]> => {
    const externalId = externalIds.get(id);
    const question = externalId === undefined ? undefined : questions[externalId];
    if (!question || question.draft || question.type === QUESTION_TYPE.Image || !isPlainObject(answer)) return [];
    const value = served(answer.value);
    const info = served(answer.info);
    return value === undefined ? [] : [[externalId!, { value, ...(info === undefined ? {} : { info }) }]];
  });
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}
