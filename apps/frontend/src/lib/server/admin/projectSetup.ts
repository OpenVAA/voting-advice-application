/**
 * What the project's setup and the list of getting started do on the server: tell whether the project can be set up here, read the steps and the answers, write what one step's answers make, and keep the marks made by hand. Each function takes the admin writer of the request, whose project is the adapter's.
 *
 * `saveSetupStep` writes the languages for the first step. For the others it writes the results list when who is nominated changes, then the structure in one transaction, and last removes the setup's earlier rows that the answers no longer make. So nothing is removed before what replaces it is stored. Every part can be written again, so a save that failed half-way is repeated as it is.
 *
 * `saveRegistrationStep` writes who answers the questions. It is no step of the setup: it waits only for an election, and can be saved in a project with content of its own.
 */

import { getPath, log } from '@openvaa/app-shared';
import { error, fail } from '@sveltejs/kit';
import { notNominable } from '#lib/admin/settings/settingsAdvice.ts';
import { APP_SETTING_FIELDS, groupOf, keyOf, mayEditGroup } from '#lib/admin/settings/settingsFields.ts';
import { effectiveValue, settingChanges, storedMembersOf, valuesByKey } from '#lib/admin/settings/settingsForm.ts';
import { gettingStartedSteps, SAVE_MARKED_STEPS } from '#lib/admin/setup/gettingStarted.ts';
import {
  initialAnswers,
  isSetupOnly,
  offeredEntityTypes,
  savedSteps,
  SETUP_STEPS,
  setupDocument,
  setupErrors,
  setupLocales,
  setupSettings,
  shapeOf,
  WHOLE_AREA_ID
} from '#lib/admin/setup/projectSetup.ts';
import { registrationErrors, registrationSettings, storedRegistration } from '#lib/admin/setup/registration.ts';
import { t } from '#lib/i18n/index.ts';
import { adminRpcFailure, forbidden, internalError } from './actionFailures';
import { importProject } from './projectContent';
import { linkedIds } from './structureRows';
import type { GrantPermission, ServedEntityType } from '@openvaa/app-shared';
import type { RegistrationValue, SettingValues, StoredMember } from '#lib/admin/settings/settingsForm.ts';
import type { GettingStartedOptions, HandMarkedStep, StepState } from '#lib/admin/setup/gettingStarted.ts';
import type { SetupAnswers, SetupOptions, SetupRow, SetupStep, StoredSetup } from '#lib/admin/setup/projectSetup.ts';
import type { RegistrationAnswer } from '#lib/admin/setup/registration.ts';
import type { AdminWriter, ProjectSettings } from '#lib/api/adminWriter.ts';
import type { PageAccess } from './collectionPages';

/** Whether the setup can be answered: `new` for a project with no election and no constituency group, `again` for one that holds only the setup's, `closed` for one with content of its own. */
export type SetupState = 'new' | 'again' | 'closed';

/** What the list of getting started is given. */
export type GettingStartedData = {
  /** The steps and where each stands. */
  steps: Array<StepState>;
  /** The setup's answers and which of its steps are saved, while it can be answered on the list: the project has no content of its own and the user may set it up. */
  setup: { answers: SetupAnswers; saved: Record<SetupStep, boolean> } | null;
  /** Who answers the questions, for a user who may edit the settings of access. It is answered on the list also in a project with content of its own. */
  registration: RegistrationStepData | null;
  /** Whether the project has content of its own, so that the setup's answers are changed on their own pages. */
  closed: boolean;
};

/** What the step that asks who answers the questions is given. */
export type RegistrationStepData = {
  answer: RegistrationAnswer;
  saved: boolean;
  /** The entity types some election nominates. */
  types: Array<ServedEntityType>;
  /** Of a saved step, the entity types that still use the Contestant App although no election nominates them any more. */
  notNominated: Array<ServedEntityType>;
  /** Whether the Contestant App is open. */
  open: boolean;
};

/** The writer's methods that tell whether a project can be set up. */
type SetupStateWriter = Pick<AdminWriter, 'listCollectionRows' | 'hasRows'>;

const LOG_PREFIX = '[Admin App project setup]';

/** The marks that the languages were chosen in the setup, and that who answers the questions was. */
const [LANGUAGES_CHOSEN, REGISTRATION_ANSWERED] = SAVE_MARKED_STEPS;

/** The permissions on the project that a setup needs. */
const SETUP_PERMISSIONS: ReadonlyArray<GrantPermission> = [
  'project.edit_project_settings',
  'project.edit_app_settings',
  'project.edit_structure'
];

/**
 * Whether a user may answer the setup. An unread list of permissions leaves it to the database.
 * @param access - See {@link PageAccess}.
 */
export function maySetUp({ admitted, permissions }: PageAccess): boolean {
  return admitted && (!permissions || SETUP_PERMISSIONS.every((permission) => permissions.includes(permission)));
}

/**
 * Tell whether the project can be set up by the user. A failed read is logged and answers `closed`.
 * @param writer - The admin's writer.
 * @param access - See {@link PageAccess}.
 */
export async function setupOffer(writer: SetupStateWriter, access: PageAccess): Promise<SetupState> {
  if (!maySetUp(access)) return 'closed';
  const read = await readState(writer);
  if (!read) log.error(`${LOG_PREFIX} The state of the project could not be read.`);
  return read?.state ?? 'closed';
}

/**
 * Tell whether the setup waits for the user: it can be answered and some step of it is not saved. A failed read is logged and answers no.
 * @param writer - The admin's writer.
 * @param access - See {@link PageAccess}.
 * @param options - See {@link SetupOptions}.
 */
export async function setupPending(
  writer: SetupStateWriter & Pick<AdminWriter, 'getProjectSettings'>,
  access: PageAccess,
  options: SetupOptions
): Promise<boolean> {
  if (!maySetUp(access)) return false;
  const [read, project] = await Promise.all([readState(writer), writer.getProjectSettings()]);
  if (!read || project.type !== 'success') {
    log.error(`${LOG_PREFIX} The state of the project could not be read.`);
    return false;
  }
  if (read.state === 'closed') return false;
  const stored = storedSetup(read, project.project, options);
  return Object.values(savedSteps(stored, initialAnswers(stored, options))).includes(false);
}

/**
 * Load the list of getting started.
 * @param writer - The admin's writer.
 * @param access - See {@link PageAccess}.
 * @param options - See {@link GettingStartedOptions}.
 * @returns The list's data, or null for a user who is not admitted.
 * @throws A 500 for a failed read.
 */
export async function loadGettingStarted(
  writer: AdminWriter,
  access: PageAccess,
  options: GettingStartedOptions
): Promise<GettingStartedData | null> {
  if (!access.admitted) return null;
  const [read, project, settings, content, nominations, answers] = await Promise.all([
    readState(writer),
    writer.getProjectSettings(),
    writer.getStoredSettings(),
    writer.listQuestionsAndCategories(),
    writer.getNominatedTypes(),
    writer.getQuestionAnswerCounts()
  ]);
  if (
    !read ||
    project.type !== 'success' ||
    settings.type !== 'success' ||
    content.type !== 'success' ||
    nominations.type !== 'success' ||
    answers.type !== 'success'
  )
    error(500, t('error.500'));

  const stored = storedSetup(read, project.project, options);
  const open = read.state !== 'closed';
  const setupAnswers = open ? initialAnswers(stored, options) : null;
  const saved = setupAnswers ? savedSteps(stored, setupAnswers) : null;
  const filledGroups = new Set(
    read.constituencyGroups.filter((row) => linkedIds(row.constituency_ids).length > 0).map(({ id }) => id)
  );
  const opinions = new Set(
    content.categories.filter((row) => row.category_type === 'opinion' && !row.draft).map(({ id }) => id)
  );
  const marks = project.project.getting_started_done;
  const registrationSaved = marks.includes(REGISTRATION_ANSWERED);
  const steps = gettingStartedSteps(
    {
      languages: saved?.languages ?? true,
      elections: read.elections.length > 0,
      constituencies:
        saved?.constituencies ??
        (read.elections.length > 0 && read.elections.every((row) => linkedIds(row.constituency_group_ids).length > 0)),
      registration: registrationSaved,
      singleArea: saved?.constituencies === true && setupAnswers?.arrangement === 'single',
      constituencyList: read.elections.some((row) =>
        linkedIds(row.constituency_group_ids).some((id) => filledGroups.has(id))
      ),
      questions: content.questions.some((row) => !row.draft && opinions.has(row.category_id)),
      contestants: nominations.nominated.candidate || nominations.nominated.organization,
      answers: [...answers.counts.values()].some(({ candidates, organizations }) => candidates + organizations > 0),
      open: project.project.open_for_voters
    },
    marks
  );
  return {
    steps,
    setup: setupAnswers && saved && maySetUp(access) ? { answers: setupAnswers, saved } : null,
    registration: mayEditGroup(groupOf('access')!, access.permissions)
      ? registrationStep(settings.settings, nominatedTypes(read.elections), registrationSaved, options)
      : null,
    closed: !open
  };
}

/**
 * Save one step of the setup from the answers.
 * @param writer - The admin's writer.
 * @param step - The step that is saved. Its answers and those of the steps before it must be without errors.
 * @param answers - The setup's answers: those of the step, and of the others as they are stored.
 * @param options - See {@link SetupOptions}; `onLocalesSaved`: called once the project's languages are stored.
 * @returns `{ type: 'saved', routing }` with the languages the project is served in, `fail(422, { type: 'invalid', errors })`, `fail(409, { type: 'closed' })` for a project with content of its own, 403 or 500.
 */
export async function saveSetupStep(
  writer: AdminWriter,
  step: SetupStep,
  answers: SetupAnswers,
  { pool, onLocalesSaved }: SetupOptions & { onLocalesSaved?: () => void }
) {
  const errors = setupErrors(answers, { pool }).filter(
    (error) => SETUP_STEPS.indexOf(error.step) <= SETUP_STEPS.indexOf(step)
  );
  if (errors.length > 0) return fail(422, { type: 'invalid' as const, errors });

  const [read, project, settings] = await Promise.all([
    readState(writer),
    writer.getProjectSettings(),
    writer.getStoredSettings()
  ]);
  if (!read || project.type !== 'success' || settings.type !== 'success') return internalError(LOG_PREFIX, 'read');
  if (read.state === 'closed') return fail(409, { type: 'closed' as const });
  const saved = {
    type: 'saved' as const,
    routing: { defaultLocale: answers.defaultLocale, locales: setupLocales(answers) }
  };

  if (step === 'languages') {
    const languages = changesOf(
      'languages',
      project.project,
      { locales: answers.locales, default_locale: answers.defaultLocale },
      pool
    );
    if (languages.changes.length > 0) {
      const outcome = await writer.saveProjectSettings(valuesByKey(languages.expected), valuesByKey(languages.changes));
      if (outcome.type !== 'saved') return refused(outcome, 'saveProjectSettings');
      onLocalesSaved?.();
    }
    // A project that offers every language stores no list, so that the languages were chosen is kept as a mark.
    const marked = await writer.markGettingStartedStep(LANGUAGES_CHOSEN, true);
    return marked.type === 'saved' ? saved : adminRpcFailure(marked, LOG_PREFIX, 'markGettingStartedStep');
  }

  // What the results list may have been chosen in the settings since, so it is written only when who is nominated changes.
  if (!nominatesSameTypes(read.elections, answers)) {
    const results = changesOf('results', settings.settings, setupSettings(answers), pool);
    if (results.changes.length > 0) {
      const outcome = await writer.saveAppSettings(results.expected, results.changes);
      if (outcome.type !== 'saved') return refused(outcome, 'saveAppSettings');
    }
  }

  const document = setupDocument(answers);
  const outcome = await importProject(writer, document, { locales: setupLocales(answers), removeLinks: true });
  switch (outcome.type) {
    case 'imported':
    case 'unchanged':
      if (!(await removeLeftovers(writer, read, document))) return internalError(LOG_PREFIX, 'removeLeftovers');
      return saved;
    case 'refused':
      return outcome.reason === 'forbidden' ? forbidden() : internalError(LOG_PREFIX, 'importProject');
    default:
      return internalError(LOG_PREFIX, 'importProject');
  }
}

/** What the step that asks who answers the questions is given, from the stored settings and the entity types the elections nominate. */
function registrationStep(
  settings: unknown,
  types: Array<ServedEntityType>,
  saved: boolean,
  { modes }: Pick<GettingStartedOptions, 'modes'>
): RegistrationStepData {
  const stored = settingOf(settings, 'contestantApp.servedEntityTypes') as RegistrationValue | null;
  const open = settingOf(settings, 'access.contestantApp') === true;
  return {
    answer: storedRegistration(stored, saved, { types, modes }),
    saved,
    types,
    notNominated: saved && types.length > 0 ? notNominable(stored, open, types) : [],
    open
  };
}

/**
 * Save who answers the questions, among the entity types the stored elections nominate, and mark the step as done. It is saved whether or not the project has content of its own.
 * @param writer - The admin's writer.
 * @param answer - The answer.
 * @param options - See {@link GettingStartedOptions}.
 * @returns `{ type: 'saved' }`, `fail(422, { type: 'invalid', errors })`, `fail(422, { type: 'contestant-limit' })` when more contestants would count than the project may have, 400, 403 or 500.
 */
export async function saveRegistrationStep(
  writer: AdminWriter,
  answer: RegistrationAnswer,
  { pool, modes }: GettingStartedOptions
) {
  const [elections, settings] = await Promise.all([
    writer.listCollectionRows('elections', ['nomination_shape']),
    writer.getStoredSettings()
  ]);
  if (elections.type !== 'success' || settings.type !== 'success') return internalError(LOG_PREFIX, 'read');
  const offer = { types: nominatedTypes(elections.rows), modes };
  const errors = registrationErrors(answer, offer);
  if (errors.length > 0) return fail(422, { type: 'invalid' as const, errors });

  const stored = settingOf(settings.settings, 'contestantApp.servedEntityTypes') as RegistrationValue | null;
  const access = changesOf('access', settings.settings, registrationSettings(answer, offer, stored), pool);
  if (access.changes.length > 0) {
    const outcome = await writer.saveAppSettings(access.expected, access.changes);
    if (outcome.type === 'contestant-limit') return fail(422, { type: outcome.type });
    if (outcome.type !== 'saved') return refused(outcome, 'saveAppSettings');
  }
  const marked = await writer.markGettingStartedStep(REGISTRATION_ANSWERED, true);
  return marked.type === 'saved'
    ? { type: 'saved' as const }
    : adminRpcFailure(marked, LOG_PREFIX, 'markGettingStartedStep');
}

/**
 * Mark a step of getting started as completed by hand, or take the mark away.
 * @param writer - The admin's writer.
 * @param step - The step.
 * @param done - Whether it is marked.
 * @returns `{ type: 'saved' }`, 403 or 500.
 */
export async function markGettingStartedStep(
  writer: Pick<AdminWriter, 'markGettingStartedStep'>,
  step: HandMarkedStep,
  done: boolean
) {
  const outcome = await writer.markGettingStartedStep(step, done);
  return outcome.type === 'saved' ? outcome : adminRpcFailure(outcome, LOG_PREFIX, 'markGettingStartedStep');
}

type SetupRead = {
  state: SetupState;
  elections: ReadonlyArray<SetupRow>;
  constituencyGroups: ReadonlyArray<SetupRow>;
};

/** What the setup reads of a project's own settings and its rows. The languages count as chosen once the step is marked or there is an election; a project that then stores no list offers every language. */
function storedSetup(
  { elections, constituencyGroups }: SetupRead,
  {
    locales,
    default_locale: defaultLocale,
    getting_started_done: marks
  }: Pick<ProjectSettings, 'locales' | 'default_locale' | 'getting_started_done'>,
  { pool }: SetupOptions
): StoredSetup {
  const chosen = marks.includes(LANGUAGES_CHOSEN) || elections.length > 0;
  return { locales: locales ?? (chosen ? pool : null), defaultLocale, elections, constituencyGroups };
}

/** Whether the project can be set up, with its elections and constituency groups, or null when it could not be read. */
async function readState(writer: SetupStateWriter): Promise<SetupRead | null> {
  const [elections, groups] = await Promise.all([
    writer.listCollectionRows('elections', [
      'name',
      'election_date',
      'nomination_shape',
      'constituency_group_ids',
      'sort_order'
    ]),
    writer.listCollectionRows('constituency_groups', ['name', 'constituency_ids'])
  ]);
  if (elections.type !== 'success' || groups.type !== 'success') return null;
  const rows = { elections: elections.rows, constituencyGroups: groups.rows };
  if (!isSetupOnly(rows)) return { state: 'closed', ...rows };
  const content = await Promise.all(
    (['question_categories', 'candidates', 'organizations', 'alliances', 'factions'] as const).map((table) =>
      writer.hasRows(table)
    )
  );
  if (content.some(({ type }) => type === 'failure')) return null;
  if (content.some((outcome) => outcome.type === 'success' && outcome.any)) return { state: 'closed', ...rows };
  return { state: elections.rows.length + groups.rows.length > 0 ? 'again' : 'new', ...rows };
}

/** Whether the project has elections that nominate the same entity types as those of the answers. */
function nominatesSameTypes(stored: ReadonlyArray<SetupRow>, { elections }: SetupAnswers): boolean {
  return stored.length > 0 && nominatedTypes(stored).join() === offeredEntityTypes(elections).join();
}

/** The entity types that some stored election nominates. */
function nominatedTypes(elections: ReadonlyArray<SetupRow>): Array<ServedEntityType> {
  return offeredEntityTypes(elections.map((row) => ({ shape: shapeOf(row) })));
}

/** The stored members of a settings group and the changes that give them the values of the group's fields. */
function changesOf(
  id: string,
  stored: unknown,
  values: SettingValues,
  pool: ReadonlyArray<string>
): { expected: Array<StoredMember>; changes: Array<StoredMember> } {
  const group = groupOf(id)!;
  const expected = storedMembersOf(group, stored);
  const none: ReadonlySet<string> = new Set();
  const result = settingChanges(group, valuesByKey(expected), values, {
    locales: [],
    pool,
    constituencyGroups: none,
    elections: none,
    questions: none
  });
  if (result.type === 'invalid') throw new Error(`The setup's answers do not make valid settings of the group ${id}.`);
  return { expected, changes: result.changes };
}

/** The value in effect of a stored app setting. */
export function settingOf(settings: unknown, key: string): unknown {
  const field = APP_SETTING_FIELDS.find((candidate) => keyOf(candidate) === key)!;
  return effectiveValue({ store: 'app' }, field, getPath(settings, field.path));
}

/**
 * Delete the elections and constituency groups of an earlier save that the document does not name, and the one constituency of a whole area that is no longer one. Other constituencies are kept.
 * @returns Whether all of them are gone.
 */
async function removeLeftovers(writer: AdminWriter, stored: SetupRead, document: ReturnType<typeof setupDocument>) {
  function isLeftover(name: 'elections' | 'constituency_groups' | 'constituencies'): (row: SetupRow) => boolean {
    const kept = document[name].map(({ external_id }) => external_id);
    return ({ external_id }) => !kept.includes(external_id ?? '');
  }

  const constituencies = await writer.listCollectionRows('constituencies', []);
  if (constituencies.type !== 'success') return false;
  const leftovers = [
    ...stored.elections.filter(isLeftover('elections')).map(({ id }) => ['elections', id] as const),
    ...stored.constituencyGroups
      .filter(isLeftover('constituency_groups'))
      .map(({ id }) => ['constituency_groups', id] as const),
    ...constituencies.rows
      .filter(({ external_id }) => external_id === WHOLE_AREA_ID)
      .filter(isLeftover('constituencies'))
      .map(({ id }) => ['constituencies', id] as const)
  ];
  for (const [table, id] of leftovers) {
    const read = await writer.getRowDeletion(table, id);
    if (read.type === 'not-found') continue;
    if (read.type !== 'success') return false;
    const outcome = await writer.deleteCollectionRow(table, id, read.deletion);
    if (outcome.type !== 'deleted' && outcome.type !== 'not-found') return false;
  }
  return true;
}

/** The answer to a refused save of settings. One that somebody else changed in the meantime, or whose project has got more contestants than it may, does not complete. */
function refused(
  outcome: Exclude<Awaited<ReturnType<AdminWriter['saveAppSettings']>>, { type: 'saved' }>,
  call: string
) {
  return outcome.type === 'changed' || outcome.type === 'contestant-limit'
    ? internalError(LOG_PREFIX, call)
    : adminRpcFailure(outcome, LOG_PREFIX, call);
}
