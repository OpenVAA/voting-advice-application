import { INTERCHANGE_CLEAR_TOKEN, PROJECT_FORMAT, REGISTRATION_MODES, SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
import { DEFAULT_NOMINATION_SHAPE, isNominableInShape, NOMINATION_SHAPE } from '@openvaa/data';
import { z } from 'zod';
import { MAX_NAME_LENGTH } from '#lib/admin/questions/formInputs.ts';
import { servedTypesOf } from '#lib/admin/settings/settingsForm.ts';
import { defaultLocaleFirst } from '#lib/i18n/projectLocales.ts';
import { missingRequiredLocale } from '#lib/utils/localizedText.ts';
import type { LocalizedString, RegistrationMode, ServedEntityType } from '@openvaa/app-shared';
import type { NominationShape } from '@openvaa/data';
import type { RegistrationValue, SettingValues } from '#lib/admin/settings/settingsForm.ts';

/**
 * The answers of the project setup wizard, read in the browser and on the server by the same rules: what is wrong with them, and which settings, elections and constituency groups they make.
 *
 * Every row the wizard makes has a fixed external id, an election's by the number it keeps while others are added and removed. So writing the same answers again changes nothing, the rows are told from those made by other means, and the arrangement of the constituencies is read back from them.
 */

/** The steps of the wizard, in order. The last one shows the answers. */
export const SETUP_STEPS = [
  'languages',
  'elections',
  'types',
  'constituencies',
  'registration',
  'privacy',
  'summary'
] as const;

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

/** The most elections the wizard takes. */
export const MAX_SETUP_ELECTIONS = 20;

/** The longest name of a controller, as the settings take it. */
export const MAX_CONTROLLER_NAME_LENGTH = 200;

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

/** The answers as the wizard sends them. */
export const SetupAnswersSchema = z.strictObject({
  locales: z.array(z.string()),
  defaultLocale: z.string(),
  elections: z
    .array(SetupElectionSchema)
    .max(MAX_SETUP_ELECTIONS)
    .refine((elections) => new Set(elections.map(({ number }) => number)).size === elections.length),
  arrangement: z.enum(SETUP_ARRANGEMENTS).nullable(),
  /** The names of the constituency groups, by external id. Those of an arrangement not chosen are left unread. */
  groupNames: z.record(z.string(), NameSchema),
  registration: z.partialRecord(
    z.enum(SERVED_ENTITY_TYPES),
    z.strictObject({ registrationModes: z.array(z.enum(REGISTRATION_MODES)) })
  ),
  /** What the privacy pages cannot work out from the settings: who the controller is and where to write about personal data. Either can be left empty. */
  privacy: z.strictObject({
    controllerName: z.string().max(MAX_CONTROLLER_NAME_LENGTH),
    contactEmail: z.string().max(254)
  })
});

/** One election of the answers. */
export type SetupElection = z.infer<typeof SetupElectionSchema>;

/** The wizard's answers. */
export type SetupAnswers = z.infer<typeof SetupAnswersSchema>;

/** What the answers are read against: every locale a project can offer, and the ways of registering this deployment has. */
export type SetupOptions = { pool: ReadonlyArray<string>; modes: ReadonlyArray<RegistrationMode> };

/** What is wrong with an answer. */
export type SetupErrorCode = 'missing' | 'missingLanguage' | 'tooLong' | 'invalid';

/** One error: the step it is on and the control it belongs to. `field` is made by {@link setupField}. */
export type SetupError = { step: SetupStep; field: string; code: SetupErrorCode };

/** The names of the wizard's fields. */
export const setupField = {
  locales: 'locales',
  defaultLocale: 'defaultLocale',
  elections: 'elections',
  electionName: (index: number) => `election-${index}-name`,
  arrangement: 'arrangement',
  groupName: (id: string) => `group-${id}`,
  modes: (type: ServedEntityType) => `registration-${type}`,
  contactEmail: 'privacy-contactEmail'
} as const;

/** The external id of the group, and of its one constituency, when the whole area is one. */
export const WHOLE_AREA_ID = 'whole-area';

const SHARED_ID = 'districts';
const SEPARATE_PREFIX = 'districts-';
const LEVEL_IDS: Readonly<Record<SetupLevel, string>> = { larger: 'larger-areas', smaller: 'smaller-areas' };
const ELECTION_PREFIX = 'election-';

/** A stored election or constituency group, as far as the wizard reads it. */
export type SetupRow = { id: string; external_id: string | null; [column: string]: unknown };

/** What the project holds that the answers are read back from. */
export type StoredSetup = {
  /** The languages in effect; none for a project whose languages nobody has chosen. */
  locales: ReadonlyArray<string> | null;
  defaultLocale: string;
  elections: ReadonlyArray<SetupRow>;
  constituencyGroups: ReadonlyArray<SetupRow>;
  registration: RegistrationValue | null;
  contestantApp: boolean;
  privacy: SetupAnswers['privacy'];
};

/**
 * Tell what is wrong with the answers, in the order of the steps and their fields.
 * @param answers - The answers.
 * @param options - See {@link SetupOptions}.
 */
export function setupErrors(answers: SetupAnswers, { pool, modes }: SetupOptions): Array<SetupError> {
  const { locales, defaultLocale, elections, arrangement, groupNames } = answers;
  const errors: Array<SetupError> = [];

  function addNameError(step: SetupStep, field: string, name: LocalizedString | undefined): void {
    if (missingRequiredLocale(name, defaultLocale)) errors.push({ step, field, code: 'missingLanguage' });
    else if (locales.some((locale) => (name?.[locale]?.trim().length ?? 0) > MAX_NAME_LENGTH))
      errors.push({ step, field, code: 'tooLong' });
  }

  if (locales.length === 0) errors.push({ step: 'languages', field: setupField.locales, code: 'missing' });
  else if (!locales.every((locale) => pool.includes(locale)))
    errors.push({ step: 'languages', field: setupField.locales, code: 'invalid' });
  if (locales.length > 0 && !locales.includes(defaultLocale))
    errors.push({ step: 'languages', field: setupField.defaultLocale, code: 'missing' });

  if (elections.length === 0) errors.push({ step: 'elections', field: setupField.elections, code: 'missing' });
  elections.forEach(({ name }, index) => addNameError('elections', setupField.electionName(index), name));

  if (!arrangement || !offeredArrangements(elections.length).includes(arrangement))
    errors.push({ step: 'constituencies', field: setupField.arrangement, code: 'missing' });
  else for (const id of groupIdsOf(answers)) addNameError('constituencies', setupField.groupName(id), groupNames[id]);

  const registration = effectiveRegistration(answers, modes);
  for (const type of servedTypesOf(registration))
    if (registration[type]!.registrationModes.length === 0)
      errors.push({ step: 'registration', field: setupField.modes(type), code: 'missing' });

  const contactEmail = answers.privacy.contactEmail.trim();
  if (contactEmail && !z.email().safeParse(contactEmail).success)
    errors.push({ step: 'privacy', field: setupField.contactEmail, code: 'invalid' });
  return errors;
}

/**
 * The elections, constituency groups and constituencies the answers make, as the content of a project file.
 * @param answers - The answers, without errors.
 */
export function setupDocument(answers: SetupAnswers) {
  const { elections, groupNames } = answers;
  const locales = setupLocales(answers);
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
      constituency_groups: [electionGroupId(answers, index)],
      sort_order: index
    })),
    constituency_groups: groupIdsOf(answers).map((id, index) => ({
      external_id: id,
      name: nameOf(groupNames[id]),
      ...(id === WHOLE_AREA_ID ? { constituencies: [WHOLE_AREA_ID] } : {}),
      sort_order: index
    })),
    constituencies: groupIdsOf(answers)
      .filter((id) => id === WHOLE_AREA_ID)
      .map((id) => ({ external_id: id, name: nameOf(groupNames[id]) }))
  };
}

/**
 * The app settings the answers decide, by the key of their field. With nobody to register the Contestant App is closed, and its ways of registering are left as they are. A privacy detail left empty is stored as none.
 * @param answers - The answers, without errors.
 * @param modes - The deployment's ways of registering.
 */
export function setupSettings(answers: SetupAnswers, modes: ReadonlyArray<RegistrationMode>): SettingValues {
  const registration = effectiveRegistration(answers, modes);
  const served = servedTypesOf(registration).length > 0;
  return {
    'access.contestantApp': served,
    ...(served ? { 'contestantApp.servedEntityTypes': registration } : {}),
    'results.sections': offeredEntityTypes(answers.elections),
    'privacy.controllerName': answers.privacy.controllerName.trim() || null,
    'privacy.contactEmail': answers.privacy.contactEmail.trim() || null
  };
}

/**
 * Whether every row has an external id of the wizard's, so that taking the wizard again replaces nothing made by other means.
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
 * The answers the wizard starts from: those the project was set up with, or those of an empty project.
 * @param stored - What the project holds, for which {@link isSetupOnly} is true.
 * @param options - See {@link SetupOptions}.
 */
export function initialAnswers(stored: StoredSetup, { pool, modes }: SetupOptions): SetupAnswers {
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
  const draft: Pick<SetupAnswers, 'elections' | 'registration'> = {
    elections: elections.length > 0 ? elections : [emptyElection(1)],
    registration: stored.contestantApp ? (stored.registration ?? {}) : {}
  };
  return {
    ...draft,
    locales: pool.filter((locale) => (stored.locales ?? [defaultLocale]).includes(locale)),
    defaultLocale,
    arrangement: arrangementOfGroup(heldIn ?? constituencyGroups[0]?.external_id ?? null),
    groupNames: Object.fromEntries(constituencyGroups.map((row) => [row.external_id!, nameIn(row)])),
    registration: effectiveRegistration(draft, modes),
    privacy: stored.privacy
  };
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
 * Who uses the Contestant App and how they register: the answers, without the entity types no election nominates and the ways the deployment does not have.
 * @param answers - The answers.
 * @param modes - The deployment's ways of registering.
 */
export function effectiveRegistration(
  { elections, registration }: Pick<SetupAnswers, 'elections' | 'registration'>,
  modes: ReadonlyArray<RegistrationMode>
): RegistrationValue {
  const offered = offeredEntityTypes(elections);
  return Object.fromEntries(
    servedTypesOf(registration)
      .filter((type) => offered.includes(type))
      .map((type) => [
        type,
        { registrationModes: modes.filter((mode) => registration[type]!.registrationModes.includes(mode)) }
      ])
  );
}

/**
 * The entity types that can use the Contestant App: those that some election nominates.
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

/** The arrangement a constituency group of the wizard's belongs to, or null for another group. */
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
