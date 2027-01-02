import { INTERCHANGE_CLEAR_TOKEN, PROJECT_FORMAT, SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
import { DEFAULT_NOMINATION_SHAPE, isNominableInShape, NOMINATION_SHAPE } from '@openvaa/data';
import { z } from 'zod';
import { MAX_NAME_LENGTH } from '#lib/admin/questions/formInputs.ts';
import { defaultLocaleFirst } from '#lib/i18n/projectLocales.ts';
import { missingRequiredLocale } from '#lib/utils/localizedText.ts';
import type { LocalizedString, ServedEntityType } from '@openvaa/app-shared';
import type { NominationShape } from '@openvaa/data';
import type { SettingValues } from '#lib/admin/settings/settingsForm.ts';

/**
 * The answers of the project's setup, read in the browser and on the server by the same rules: what is wrong with them, and which settings, elections and constituency groups they make. They are asked in steps, each saved on its own, and a step is answered after those before it.
 *
 * Every row the setup makes has a fixed external id, an election's by the number it keeps while others are added and removed. So writing the same answers again changes nothing, the rows are told from those made by other means, and the arrangement of the constituencies is read back from them.
 */

/** The steps of the setup, in order. */
export const SETUP_STEPS = ['languages', 'elections', 'constituencies'] as const;

/** One of {@link SETUP_STEPS}. */
export type SetupStep = (typeof SETUP_STEPS)[number];

/**
 * How the constituencies are arranged.
 * - `single`: the whole area is one constituency.
 * - `shared`: every election is held in the same constituencies.
 * - `separate`: each election has constituencies of its own.
 * - `nested`: smaller constituencies lie inside larger ones, and each election is held in one of the two levels.
 */
export const SETUP_ARRANGEMENTS = ['single', 'shared', 'separate', 'nested'] as const;

/** One of {@link SETUP_ARRANGEMENTS}. */
export type SetupArrangement = (typeof SETUP_ARRANGEMENTS)[number];

/** The levels of nested constituencies. */
export const SETUP_LEVELS = ['larger', 'smaller'] as const;

/** One of {@link SETUP_LEVELS}. */
export type SetupLevel = (typeof SETUP_LEVELS)[number];

/** The most elections the setup takes. */
export const MAX_SETUP_ELECTIONS = 20;

const NameSchema = z.record(z.string(), z.string().max(2000));

const SetupElectionSchema = z.strictObject({
  /** What its external id, and that of its own constituency group, is made of. */
  number: z.int().positive(),
  name: NameSchema,
  /** `YYYY-MM-DD`, or empty for a day that is not known yet. */
  date: z.union([z.literal(''), z.iso.date()]),
  shape: z.enum(NOMINATION_SHAPE),
  /** The level it is held in when the constituencies are nested. */
  level: z.enum(SETUP_LEVELS)
});

/** The answers as a step sends them: those of the step, and of the other steps as they are stored. */
export const SetupAnswersSchema = z.strictObject({
  locales: z.array(z.string()),
  defaultLocale: z.string(),
  elections: z
    .array(SetupElectionSchema)
    .max(MAX_SETUP_ELECTIONS)
    .refine((elections) => new Set(elections.map(({ number }) => number)).size === elections.length),
  arrangement: z.enum(SETUP_ARRANGEMENTS).nullable(),
  /** The names of the constituency groups, by external id. Those of an arrangement not chosen are left unread. */
  groupNames: z.record(z.string(), NameSchema)
});

/** One election of the answers. */
export type SetupElection = z.infer<typeof SetupElectionSchema>;

/** The setup's answers. */
export type SetupAnswers = z.infer<typeof SetupAnswersSchema>;

/** What the answers are read against: every locale a project can offer. */
export type SetupOptions = { pool: ReadonlyArray<string> };

/** What is wrong with an answer. */
export type SetupErrorCode = 'missing' | 'missingLanguage' | 'tooLong' | 'invalid';

/** One error: the step it is on and the control it belongs to. `field` is made by {@link setupField}. */
export type SetupError = { step: SetupStep; field: string; code: SetupErrorCode };

/** The names of the setup's fields. */
export const setupField = {
  locales: 'locales',
  defaultLocale: 'defaultLocale',
  elections: 'elections',
  electionName: (index: number) => `election-${index}-name`,
  arrangement: 'arrangement',
  groupName: (id: string) => `group-${id}`
} as const;

/** The external id of the group, and of its one constituency, when the whole area is one. */
export const WHOLE_AREA_ID = 'whole-area';

const SHARED_ID = 'districts';
const SEPARATE_PREFIX = 'districts-';
const LEVEL_IDS: Readonly<Record<SetupLevel, string>> = { larger: 'larger-areas', smaller: 'smaller-areas' };
const ELECTION_PREFIX = 'election-';

/** A stored election or constituency group, as far as the setup reads it. */
export type SetupRow = { id: string; external_id: string | null; [column: string]: unknown };

/** What the project holds that the answers are read back from. */
export type StoredSetup = {
  /** The languages in effect; none for a project whose languages nobody has chosen. */
  locales: ReadonlyArray<string> | null;
  defaultLocale: string;
  elections: ReadonlyArray<SetupRow>;
  constituencyGroups: ReadonlyArray<SetupRow>;
};

/**
 * Tell what is wrong with the answers, in the order of the steps and their fields.
 * @param answers - The answers.
 * @param options - See {@link SetupOptions}.
 */
export function setupErrors(answers: SetupAnswers, { pool }: SetupOptions): Array<SetupError> {
  return [...languageErrors(answers, pool), ...electionErrors(answers), ...constituencyErrors(answers)];
}

/**
 * Tell what is wrong with the answers of the languages step.
 * @param answers - The answers.
 * @param pool - Every locale a project can offer.
 */
export function languageErrors(
  { locales, defaultLocale }: SetupAnswers,
  pool: SetupOptions['pool']
): Array<SetupError> {
  const step = 'languages';
  const errors: Array<SetupError> = [];
  if (locales.length === 0) errors.push({ step, field: setupField.locales, code: 'missing' });
  else if (!locales.every((locale) => pool.includes(locale)))
    errors.push({ step, field: setupField.locales, code: 'invalid' });
  if (locales.length > 0 && !locales.includes(defaultLocale))
    errors.push({ step, field: setupField.defaultLocale, code: 'missing' });
  return errors;
}

/**
 * Tell what is wrong with the answers of the elections step.
 * @param answers - The answers.
 */
export function electionErrors(answers: SetupAnswers): Array<SetupError> {
  const step = 'elections';
  const { elections } = answers;
  if (elections.length === 0) return [{ step, field: setupField.elections, code: 'missing' }];
  return elections.flatMap(({ name }, index) => nameErrors(answers, step, setupField.electionName(index), name));
}

/**
 * Tell what is wrong with the answers of the constituencies step.
 * @param answers - The answers.
 */
export function constituencyErrors(answers: SetupAnswers): Array<SetupError> {
  const step = 'constituencies';
  const { arrangement, elections, groupNames } = answers;
  if (!arrangement || !offeredArrangements(elections.length).includes(arrangement))
    return [{ step, field: setupField.arrangement, code: 'missing' }];
  return groupIdsOf(answers).flatMap((id) => nameErrors(answers, step, setupField.groupName(id), groupNames[id]));
}

/** What is wrong with a name: it is missing in the default language, or too long in one of them. */
function nameErrors(
  { locales, defaultLocale }: SetupAnswers,
  step: SetupStep,
  field: string,
  name: LocalizedString | undefined
): Array<SetupError> {
  if (missingRequiredLocale(name, defaultLocale)) return [{ step, field, code: 'missingLanguage' }];
  if (locales.some((locale) => (name?.[locale]?.trim().length ?? 0) > MAX_NAME_LENGTH))
    return [{ step, field, code: 'tooLong' }];
  return [];
}

/**
 * The elections, constituency groups and constituencies the answers make, as the content of a project file. While the arrangement of the constituencies is not answered in full, the groups whose names are there are made, and an election whose group is not is held in none.
 * @param answers - The answers, without errors in the languages and the elections.
 */
export function setupDocument(answers: SetupAnswers) {
  const { elections, groupNames } = answers;
  const locales = setupLocales(answers);
  const wrong = new Set(constituencyErrors(answers).map(({ field }) => field));
  const groupIds = wrong.has(setupField.arrangement)
    ? []
    : groupIdsOf(answers).filter((id) => !wrong.has(setupField.groupName(id)));
  /** A name to store. A language left empty is cleared, so that a text of an earlier setup does not stay. */
  function nameOf(name: LocalizedString | undefined): LocalizedString {
    return Object.fromEntries(locales.map((locale) => [locale, name?.[locale]?.trim() || INTERCHANGE_CLEAR_TOKEN]));
  }
  return {
    format: PROJECT_FORMAT.format,
    version: PROJECT_FORMAT.version,
    elections: elections.map(({ number, name, date, shape }, index) => ({
      external_id: `${ELECTION_PREFIX}${number}`,
      name: nameOf(name),
      election_date: date || INTERCHANGE_CLEAR_TOKEN,
      nomination_shape: shape,
      constituency_groups: groupIds.filter((id) => id === electionGroupId(answers, index)),
      sort_order: index
    })),
    constituency_groups: groupIds.map((id, index) => ({
      external_id: id,
      name: nameOf(groupNames[id]),
      ...(id === WHOLE_AREA_ID ? { constituencies: [WHOLE_AREA_ID] } : {}),
      sort_order: index
    })),
    constituencies: groupIds
      .filter((id) => id === WHOLE_AREA_ID)
      .map((id) => ({ external_id: id, name: nameOf(groupNames[id]) }))
  };
}

/**
 * The app settings the answers decide, by the key of their field: the results list shows who the elections nominate.
 * @param answers - The answers, without errors in the elections.
 */
export function setupSettings(answers: Pick<SetupAnswers, 'elections'>): SettingValues {
  return { 'results.sections': offeredEntityTypes(answers.elections) };
}

/**
 * Which steps the stored answers complete: the languages once somebody has chosen them, the elections once there is one, and the arrangement once every election is held in a constituency group.
 * @param stored - What the project holds.
 * @param answers - The answers read from it, see {@link initialAnswers}.
 */
export function savedSteps(stored: StoredSetup, answers: SetupAnswers): Record<SetupStep, boolean> {
  const arranged =
    stored.elections.length > 0 &&
    stored.elections.every((row) => groupIdsHeldIn(row).length > 0) &&
    constituencyErrors(answers).length === 0;
  return { languages: stored.locales !== null, elections: stored.elections.length > 0, constituencies: arranged };
}

/**
 * Whether every row has an external id of the setup's, so that answering it again replaces nothing made by other means.
 * @param stored - The stored elections and constituency groups.
 */
export function isSetupOnly({
  elections,
  constituencyGroups
}: Pick<StoredSetup, 'elections' | 'constituencyGroups'>): boolean {
  return (
    elections.every(({ external_id: id }) => numberIn(ELECTION_PREFIX, id) !== null) &&
    constituencyGroups.every(({ external_id: id }) => arrangementOfGroup(id) !== null)
  );
}

/**
 * The answers the setup starts from: those the project was set up with, or those of an empty project.
 * @param stored - What the project holds, for which {@link isSetupOnly} is true.
 * @param options - See {@link SetupOptions}.
 */
export function initialAnswers(stored: StoredSetup, { pool }: SetupOptions): SetupAnswers {
  const { defaultLocale, constituencyGroups } = stored;
  const groupIds = new Map(constituencyGroups.map(({ id, external_id }) => [id, external_id!]));
  const elections = stored.elections
    .map((row) => ({ row, number: numberIn(ELECTION_PREFIX, row.external_id)! }))
    .sort((a, b) => positionOf(a.row) - positionOf(b.row) || a.number - b.number)
    .map(({ row, number }): SetupElection => ({
      number,
      name: nameIn(row),
      date: (row.election_date as string | null) ?? '',
      shape: shapeOf(row),
      level: groupIdsHeldIn(row).some((id) => groupIds.get(id) === LEVEL_IDS.larger) ? 'larger' : 'smaller'
    }));
  // A group that no election is held in is left of an earlier arrangement, if its deletion failed.
  const heldIn = stored.elections.flatMap(groupIdsHeldIn).map((id) => groupIds.get(id))[0];
  const arrangement = arrangementOfGroup(heldIn ?? constituencyGroups[0]?.external_id ?? null);
  return {
    elections: elections.length > 0 ? elections : [emptyElection(1)],
    locales: pool.filter((locale) => (stored.locales ?? [defaultLocale]).includes(locale)),
    defaultLocale,
    arrangement:
      arrangement && offeredArrangements(Math.max(elections.length, 1)).includes(arrangement) ? arrangement : null,
    groupNames: Object.fromEntries(constituencyGroups.map((row) => [row.external_id!, nameIn(row)]))
  };
}

/**
 * The answers a step sends: its own from the draft, and those of the other steps as they are stored.
 * @param step - The step that is saved.
 * @param stored - The answers as they are stored.
 * @param draft - The answers as they are on the page.
 */
export function stepAnswers(step: SetupStep, stored: SetupAnswers, draft: SetupAnswers): SetupAnswers {
  switch (step) {
    case 'languages':
      return { ...stored, locales: draft.locales, defaultLocale: draft.defaultLocale };
    case 'elections': {
      const levels = new Map(stored.elections.map(({ number, level }) => [number, level]));
      const elections = draft.elections.map((election) => ({
        ...election,
        level: levels.get(election.number) ?? election.level
      }));
      const offered = stored.arrangement && offeredArrangements(elections.length).includes(stored.arrangement);
      return { ...stored, elections, arrangement: offered ? stored.arrangement : null };
    }
    case 'constituencies': {
      const levels = new Map(draft.elections.map(({ number, level }) => [number, level]));
      return {
        ...stored,
        arrangement: draft.arrangement,
        groupNames: draft.groupNames,
        elections: stored.elections.map((election) => ({
          ...election,
          level: levels.get(election.number) ?? election.level
        }))
      };
    }
  }
}

/**
 * The answers on the page once a step is saved: the step's own as they are now stored, the others as they were on the page.
 * @param step - The step that was saved.
 * @param stored - The answers as they are now stored.
 * @param draft - The answers as they are on the page.
 */
export function adoptStep(step: SetupStep, stored: SetupAnswers, draft: SetupAnswers): SetupAnswers {
  switch (step) {
    case 'languages':
      return { ...draft, locales: stored.locales, defaultLocale: stored.defaultLocale };
    case 'elections': {
      const levels = new Map(draft.elections.map(({ number, level }) => [number, level]));
      return {
        ...draft,
        elections: stored.elections.map((election) => ({
          ...election,
          level: levels.get(election.number) ?? election.level
        }))
      };
    }
    case 'constituencies':
      return {
        ...draft,
        arrangement: stored.arrangement,
        groupNames: { ...draft.groupNames, ...stored.groupNames },
        elections: draft.elections.map((election) => ({
          ...election,
          level: stored.elections.find(({ number }) => number === election.number)?.level ?? election.level
        }))
      };
  }
}

/**
 * Whether a step's answers on the page differ from the stored ones.
 * @param step - The step.
 * @param stored - The answers as they are stored.
 * @param draft - The answers as they are on the page.
 */
export function isStepChanged(step: SetupStep, stored: SetupAnswers, draft: SetupAnswers): boolean {
  return JSON.stringify(ownAnswers(step, stored)) !== JSON.stringify(ownAnswers(step, draft));
}

/** The answers that belong to a step. Of the names of the groups, only those the arrangement asks for. */
function ownAnswers(step: SetupStep, answers: SetupAnswers): unknown {
  switch (step) {
    case 'languages':
      return [answers.locales, answers.defaultLocale];
    case 'elections':
      return answers.elections.map(({ number, name, date, shape }) => [number, name, date, shape]);
    case 'constituencies':
      return [
        answers.arrangement,
        groupIdsOf(answers).map((id) => answers.groupNames[id] ?? {}),
        answers.arrangement === 'nested' ? answers.elections.map(({ level }) => level) : []
      ];
  }
}

/**
 * The arrangements offered for a number of elections: the last two need several.
 * @param electionCount - How many elections there are.
 */
export function offeredArrangements(electionCount: number): ReadonlyArray<SetupArrangement> {
  return electionCount > 1 ? SETUP_ARRANGEMENTS : ['single', 'shared'];
}

/**
 * The external ids of the constituency groups the answers make, in the order they are listed.
 * @param answers - The answers.
 */
export function groupIdsOf({ arrangement, elections }: Pick<SetupAnswers, 'arrangement' | 'elections'>): Array<string> {
  switch (arrangement) {
    case 'single':
      return [WHOLE_AREA_ID];
    case 'shared':
      return [SHARED_ID];
    case 'separate':
      return elections.map(({ number }) => `${SEPARATE_PREFIX}${number}`);
    case 'nested':
      return SETUP_LEVELS.map((level) => LEVEL_IDS[level]);
    case null:
      return [];
  }
}

/**
 * The entity types that some election nominates.
 * @param elections - The elections.
 */
export function offeredEntityTypes(elections: ReadonlyArray<Pick<SetupElection, 'shape'>>): Array<ServedEntityType> {
  return SERVED_ENTITY_TYPES.filter((type) => elections.some(({ shape }) => isNominableInShape(shape, type)));
}

/**
 * The project's locales by the answers, the default first.
 * @param answers - The answers.
 */
export function setupLocales(answers: Pick<SetupAnswers, 'locales' | 'defaultLocale'>) {
  return defaultLocaleFirst(answers);
}

/**
 * The external id of the constituency group an election is held in.
 * @param answers - The answers, whose arrangement is chosen.
 * @param index - The election's index.
 */
export function electionGroupId(answers: Pick<SetupAnswers, 'arrangement' | 'elections'>, index: number): string {
  const ids = groupIdsOf(answers);
  if (answers.arrangement === 'separate') return ids[index];
  return answers.arrangement === 'nested' ? LEVEL_IDS[answers.elections[index].level] : ids[0];
}

/** The positive whole number that follows a prefix in an external id, or null for an id of another form. */
function numberIn(prefix: string, id: string | null): number | null {
  const rest = id?.startsWith(prefix) ? id.slice(prefix.length) : '';
  return /^[1-9]\d*$/.test(rest) ? Number(rest) : null;
}

/** The arrangement a constituency group of the setup's belongs to, or null for another group. */
function arrangementOfGroup(id: string | null): SetupArrangement | null {
  if (id === WHOLE_AREA_ID) return 'single';
  if (id === SHARED_ID) return 'shared';
  if (Object.values(LEVEL_IDS).includes(id ?? '')) return 'nested';
  return numberIn(SEPARATE_PREFIX, id) === null ? null : 'separate';
}

/** Where a row is in its list; one that was never ordered is last. */
function positionOf({ sort_order }: SetupRow): number {
  return (sort_order as number | null | undefined) ?? Number.MAX_SAFE_INTEGER;
}

function nameIn({ name }: SetupRow): LocalizedString {
  return { ...(name as LocalizedString | null) };
}

/**
 * Who a stored election nominates.
 * @param row - The election, read with its `nomination_shape`.
 */
export function shapeOf({ nomination_shape: shape }: SetupRow): NominationShape {
  return (shape as NominationShape | null | undefined) ?? DEFAULT_NOMINATION_SHAPE;
}

/** The database ids of the constituency groups an election is held in. */
function groupIdsHeldIn({ constituency_group_ids: ids }: SetupRow): Array<string> {
  return (ids as Array<string> | null | undefined) ?? [];
}

/**
 * An election before anything is told of it.
 * @param number - A number that no other election has had.
 */
export function emptyElection(number: number): SetupElection {
  return { number, name: {}, date: '', shape: DEFAULT_NOMINATION_SHAPE, level: 'smaller' };
}
