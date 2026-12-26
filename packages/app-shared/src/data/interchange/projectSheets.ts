import { DEFAULT_NOMINATION_SHAPE, ENTITY_TYPE, isNominableInShape } from '@openvaa/data';
import { flattenSheets } from './core/sheets';
import { PROJECT_FORMAT } from './projectInterchange.schema';
import type { NominationShape } from '@openvaa/data';
import type { AnyInterchangeItem } from './core/format';

/**
 * The workbook of a project: the sheets and columns its elections need, with what the project already holds.
 */

/** The columns most projects fill, by sheet. Any other is in the extended workbook, or where the project already uses it. */
const COMMON_COLUMNS: Readonly<Record<keyof typeof PROJECT_FORMAT.collections, ReadonlyArray<string>>> = {
  elections: ['external_id', 'name', 'info', 'election_date', 'nomination_shape', 'constituency_groups'],
  constituency_groups: ['external_id', 'name', 'constituencies'],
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
 * A question that is not a draft has an answer column for candidates and organizations. Unless `extended`, the sheets of entities that no election nominates and the rare columns are left out where they are empty; factions and alliances count as rare.
 * @param doc - A canonical project document.
 * @param options - See {@link ProjectSheetsOptions}.
 * @returns The sheets, in document order.
 */
export function projectSheets(
  doc: object,
  { locales, extended = false }: ProjectSheetsOptions
): ReturnType<typeof flattenSheets> {
  const items = doc as Readonly<Record<string, ReadonlyArray<AnyInterchangeItem>>>;
  const drafts = new Set(
    items.question_categories.flatMap(({ draft, external_id: id }) => (draft === true ? [id] : []))
  );
  const questions = items.questions
    .filter(({ draft, category }) => draft !== true && !drafts.has(category as string))
    .map(({ external_id }) => external_id);
  const shapes = items.elections.map(
    ({ nomination_shape: shape }) => (shape ?? DEFAULT_NOMINATION_SHAPE) as NominationShape
  );
  const isNominated = {
    organizations: shapes.some((shape) => isNominableInShape(shape, ENTITY_TYPE.Organization)),
    candidates: shapes.some((shape) => isNominableInShape(shape, ENTITY_TYPE.Candidate)),
    factions: false,
    alliances: false
  };
  const sheets = flattenSheets(PROJECT_FORMAT, doc, {
    locales,
    questions,
    choiceIds: CHOICE_IDS,
    columns: extended
      ? undefined
      : {
          ...COMMON_COLUMNS,
          candidates: [...COMMON_COLUMNS.candidates, ...(isNominated.organizations ? ['nominations.organization'] : [])]
        }
  });
  if (extended) return sheets;
  return sheets.filter(({ name, rows }) => rows.length > 1 || isNominated[name as keyof typeof isNominated] !== false);
}
