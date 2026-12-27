import {
  allowedParentTypes,
  DEFAULT_NOMINATION_SHAPE,
  ENTITY_TYPE,
  isNominableInShape,
  QUESTION_TYPE
} from '@openvaa/data';
import { flattenSheets } from './core/sheets';
import { draftQuestionIds } from './draftQuestions';
import { PROJECT_FORMAT } from './projectInterchange.schema';
import type { EntityType, NominationShape } from '@openvaa/data';
import type { AnyInterchangeItem } from './core/format';

/**
 * The workbook of a project: the sheets and columns its elections need, with what the project already holds.
 */

/** The columns most projects fill, by sheet. Any other is in the extended workbook, or where the project already uses it. */
const COMMON_COLUMNS: Readonly<Record<keyof typeof PROJECT_FORMAT.collections, ReadonlyArray<string>>> = {
  elections: ['external_id', 'name', 'info', 'election_date', 'nomination_shape', 'constituency_groups'],
  constituency_groups: ['external_id', 'name'],
  constituencies: ['external_id', 'name'],
  question_categories: ['external_id', 'name', 'category_type', 'draft'],
  questions: ['external_id', 'category', 'type', 'name', 'info', 'choices', 'draft'],
  organizations: [
    'external_id',
    'name',
    'short_name',
    'confirmed',
    'nominations.election',
    'nominations.constituency',
    'nominations.confirmed',
    'answers'
  ],
  candidates: [
    'external_id',
    'first_name',
    'last_name',
    'confirmed',
    'nominations.election',
    'nominations.constituency',
    'nominations.election_symbol',
    'nominations.confirmed',
    'answers'
  ],
  factions: [
    'external_id',
    'name',
    'organization',
    'confirmed',
    'nominations.election',
    'nominations.constituency',
    'nominations.confirmed'
  ],
  alliances: [
    'external_id',
    'name',
    'confirmed',
    'nominations.election',
    'nominations.constituency',
    'nominations.confirmed'
  ]
};

/** The choices a question sheet has columns for before any question has one. */
const CHOICE_IDS = ['1', '2', '3', '4', '5'];

/** The options of {@link projectSheets}. */
export type ProjectSheetsOptions = {
  /** The project's locales, default first. */
  locales: ReadonlyArray<string>;
  /** Whether every sheet and column is written, the rarely used ones included. @defaultValue false */
  extended?: boolean;
};

/**
 * Write a project's document as the sheets of its workbook.
 *
 * A question that is not a draft or an image has an answer column on the sheet of each entity type that it and its category are for. An entity has nomination columns for as many elections as admit its type. Unless `extended`, the sheets of entities that no election nominates and the rare columns are left out where they are empty; factions and alliances count as rare.
 * @param doc - A canonical project document.
 * @param options - See {@link ProjectSheetsOptions}.
 * @returns The sheets, in document order.
 */
export function projectSheets(
  doc: object,
  { locales, extended = false }: ProjectSheetsOptions
): ReturnType<typeof flattenSheets> {
  const items = doc as Readonly<Record<string, ReadonlyArray<AnyInterchangeItem>>>;
  const shapes = items.elections.map(
    ({ nomination_shape: shape }) => (shape ?? DEFAULT_NOMINATION_SHAPE) as NominationShape
  );
  /** In how many elections entities of a type are nominated. */
  function electionsOf(type: EntityType): number {
    return shapes.filter((shape) => isNominableInShape(shape, type)).length;
  }
  /** The numbered nominations that entities of a type have columns for. */
  function nominationsOf(type: EntityType): { nominations: number } {
    return { nominations: Math.max(1, electionsOf(type)) };
  }
  const drafts = draftQuestionIds(items.question_categories, items.questions);
  const categories = new Map(items.question_categories.map((category) => [category.external_id, category]));
  const answerable = items.questions.filter(
    ({ external_id: id, type }) => !drafts.has(id) && type !== QUESTION_TYPE.Image
  );
  /** The questions that entities of a type answer, by external id. */
  function questionsOf(type: EntityType): Array<string> {
    return answerable
      .filter((question) => isFor(question, type) && isFor(categories.get(question.category as string), type))
      .map(({ external_id }) => external_id);
  }
  const candidatesNameParty = shapes.some((shape) =>
    allowedParentTypes(shape, ENTITY_TYPE.Candidate).types.includes(ENTITY_TYPE.Organization)
  );
  const sheets = flattenSheets(PROJECT_FORMAT, doc, {
    locales,
    questions: {
      organizations: questionsOf(ENTITY_TYPE.Organization),
      candidates: questionsOf(ENTITY_TYPE.Candidate)
    },
    records: {
      organizations: nominationsOf(ENTITY_TYPE.Organization),
      candidates: nominationsOf(ENTITY_TYPE.Candidate),
      factions: nominationsOf(ENTITY_TYPE.Faction),
      alliances: nominationsOf(ENTITY_TYPE.Alliance)
    },
    choiceIds: CHOICE_IDS,
    columns: extended
      ? undefined
      : {
          ...COMMON_COLUMNS,
          candidates: [...COMMON_COLUMNS.candidates, ...(candidatesNameParty ? ['nominations.organization'] : [])]
        }
  });
  if (extended) return sheets;
  const leftOutWhenEmpty = [
    ...(electionsOf(ENTITY_TYPE.Organization) ? [] : ['organizations']),
    ...(electionsOf(ENTITY_TYPE.Candidate) ? [] : ['candidates']),
    'factions',
    'alliances'
  ];
  return sheets.filter(({ name, rows }) => rows.length > 1 || !leftOutWhenEmpty.includes(name));
}

/** Whether a question or a category is for entities of a type: it names that type, or none. */
function isFor(item: AnyInterchangeItem | undefined, type: EntityType): boolean {
  const types = (item?.entity_type ?? []) as ReadonlyArray<EntityType>;
  return types.length === 0 || types.includes(type);
}
