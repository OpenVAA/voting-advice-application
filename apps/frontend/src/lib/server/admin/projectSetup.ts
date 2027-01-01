/**
 * What the project setup wizard does on the server: tell whether the project can be set up with it, read the answers it starts from, and write what the answers make. Each function takes the admin writer of the request, whose project is the adapter's.
 *
 * `saveProjectSetup` writes the languages, then the app settings, then the structure in one transaction, and last removes the wizard's earlier rows that the answers no longer make. So nothing is removed before what replaces it is stored. Every part can be written again, so a save that failed half-way is repeated as it is.
 */

import { getPath, log } from '@openvaa/app-shared';
import { error, fail } from '@sveltejs/kit';
import { APP_SETTING_FIELDS, groupOf, keyOf } from '#lib/admin/settings/settingsFields.ts';
import { effectiveValue, settingChanges, storedMembersOf, valuesByKey } from '#lib/admin/settings/settingsForm.ts';
import {
  initialAnswers,
  isSetupOnly,
  offeredEntityTypes,
  setupDocument,
  setupErrors,
  setupLocales,
  setupSettings,
  shapeOf,
  WHOLE_AREA_ID
} from '#lib/admin/setup/projectSetup.ts';
import { t } from '#lib/i18n/index.ts';
import { adminRpcFailure, forbidden, internalError } from './actionFailures';
import { importProject } from './projectContent';
import type { GrantPermission } from '@openvaa/app-shared';
import type { RegistrationValue, SettingValues, StoredMember } from '#lib/admin/settings/settingsForm.ts';
import type { SetupAnswers, SetupOptions, SetupRow } from '#lib/admin/setup/projectSetup.ts';
import type { AdminWriter } from '#lib/api/adminWriter.ts';
import type { PageAccess } from './collectionPages';

/** Whether the wizard can be taken: `new` for a project with no election and no constituency group, `again` for one that holds only the wizard's, `closed` for one with content of its own. */
export type SetupState = 'new' | 'again' | 'closed';

/** What the wizard's page is given. */
export type ProjectSetupData =
  { state: 'closed' } | { state: Exclude<SetupState, 'closed'>; answers: SetupAnswers; openForVoters: boolean };

/** The writer's methods that tell whether a project can be set up. */
type SetupStateWriter = Pick<AdminWriter, 'listCollectionRows' | 'hasRows'>;

const LOG_PREFIX = '[Admin App project setup]';

/** The permissions on the project that a setup needs. */
const SETUP_PERMISSIONS: ReadonlyArray<GrantPermission> = [
  'project.edit_project_settings',
  'project.edit_app_settings',
  'project.edit_structure'
];

/** The settings groups that hold a setting the answers decide. */
const SETUP_SETTINGS_GROUPS = ['access', 'results', 'privacy'];

/**
 * Whether a user may take the wizard. An unread list of permissions leaves it to the database.
 * @param access - See {@link PageAccess}.
 */
export function maySetUp({ admitted, permissions }: PageAccess): boolean {
  return admitted && (!permissions || SETUP_PERMISSIONS.every((permission) => permissions.includes(permission)));
}

/**
 * Tell whether the front page offers the wizard. A failed read is logged and offers nothing.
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
 * Load the wizard's page.
 * @param writer - The admin's writer.
 * @param access - See {@link PageAccess}.
 * @param options - See {@link SetupOptions}.
 * @returns The page's data, or null when nothing was read.
 * @throws A 403 without the permissions, a 500 for a failed read.
 */
export async function loadProjectSetup(
  writer: AdminWriter,
  access: PageAccess,
  options: SetupOptions
): Promise<ProjectSetupData | null> {
  if (!access.admitted) return null;
  if (!maySetUp(access)) error(403, t('error.403'));
  const [read, project, settings] = await Promise.all([
    readState(writer),
    writer.getProjectSettings(),
    writer.getStoredSettings()
  ]);
  if (!read || project.type !== 'success' || settings.type !== 'success') error(500, t('error.500'));
  const { state, elections, constituencyGroups } = read;
  if (state === 'closed') return { state };
  const { locales, default_locale: defaultLocale, open_for_voters, status } = project.project;
  return {
    state,
    openForVoters: open_for_voters && status === 'active',
    answers: initialAnswers(
      {
        // A project that stores no list offers every language, which for a new one nobody has chosen.
        locales: locales ?? (state === 'new' ? null : options.pool),
        defaultLocale,
        elections,
        constituencyGroups,
        registration: settingOf(settings.settings, 'contestantApp.servedEntityTypes') as RegistrationValue | null,
        contestantApp: settingOf(settings.settings, 'access.contestantApp') === true,
        privacy: {
          controllerName: (settingOf(settings.settings, 'privacy.controllerName') as string | null) ?? '',
          contactEmail: (settingOf(settings.settings, 'privacy.contactEmail') as string | null) ?? ''
        }
      },
      options
    )
  };
}

/**
 * Set the project up from the answers.
 * @param writer - The admin's writer.
 * @param answers - The wizard's answers.
 * @param options - See {@link SetupOptions}; `onLocalesSaved`: called once the project's languages are stored, also when a later part fails.
 * @returns `{ type: 'created', routing }` with the languages the project is served in, `fail(422, { type: 'invalid', errors })`, `fail(409, { type: 'closed' })` for a project with content of its own, 403 or 500.
 */
export async function saveProjectSetup(
  writer: AdminWriter,
  answers: SetupAnswers,
  { pool, modes, onLocalesSaved }: SetupOptions & { onLocalesSaved?: () => void }
) {
  const errors = setupErrors(answers, { pool, modes });
  if (errors.length > 0) return fail(422, { type: 'invalid' as const, errors });

  const [read, project, settings] = await Promise.all([
    readState(writer),
    writer.getProjectSettings(),
    writer.getStoredSettings()
  ]);
  if (!read || project.type !== 'success' || settings.type !== 'success') return internalError(LOG_PREFIX, 'read');
  if (read.state === 'closed') return fail(409, { type: 'closed' as const });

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

  const values = setupSettings(answers, modes);
  // What the results list may have been chosen in the settings since, so it is written only when who is nominated changes.
  if (nominatesSameTypes(read.elections, answers)) delete values['results.sections'];
  const parts = SETUP_SETTINGS_GROUPS.map((id) => changesOf(id, settings.settings, values, pool));
  const changes = parts.flatMap((part) => part.changes);
  if (changes.length > 0) {
    const outcome = await writer.saveAppSettings(
      parts.flatMap((part) => part.expected),
      changes
    );
    if (outcome.type !== 'saved') return refused(outcome, 'saveAppSettings');
  }

  const document = setupDocument(answers);
  const outcome = await importProject(writer, document, { locales: setupLocales(answers), removeLinks: true });
  switch (outcome.type) {
    case 'imported':
    case 'unchanged':
      if (!(await removeLeftovers(writer, read, document))) return internalError(LOG_PREFIX, 'removeLeftovers');
      return {
        type: 'created' as const,
        routing: { defaultLocale: answers.defaultLocale, locales: setupLocales(answers) }
      };
    case 'refused':
      return outcome.reason === 'forbidden' ? forbidden() : internalError(LOG_PREFIX, 'importProject');
    default:
      return internalError(LOG_PREFIX, 'importProject');
  }
}

type SetupRead = {
  state: SetupState;
  elections: ReadonlyArray<SetupRow>;
  constituencyGroups: ReadonlyArray<SetupRow>;
};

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
    writer.listCollectionRows('constituency_groups', ['name'])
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
  const types = offeredEntityTypes(stored.map((row) => ({ shape: shapeOf(row) })));
  return stored.length > 0 && types.join() === offeredEntityTypes(elections).join();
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
 * Delete the elections and constituency groups of an earlier setup that the document does not name, and the one constituency of a whole area that is no longer one. Other constituencies are kept.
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
