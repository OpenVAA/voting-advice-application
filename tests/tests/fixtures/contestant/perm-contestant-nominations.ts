/**
 * @file Composition root for the contestant-nominations specs.
 *
 * Consumed by the specs of `specs/perm/perm-contestant-nominations/`: the editor of a candidate and of a party defining, changing and removing the entity's nominations, on the `perm-contestant-nominations` dataset.
 *
 * Surface:
 *   - `test`   — Playwright test extended with the page fixtures the specs speak in.
 *   - `expect` — re-exported from @playwright/test.
 *   - `startFrom`, `setNominations`, `addNomination`, `clearWrittenNominations`, `setContestantEditing`, `setElectionSelectionDisallowed`, `setNominationShape`, `setEntityConfirmed`, `setAnswers` — the state steps a test begins with.
 *   - `nominationsOf` — the nominations the database holds for an entity, read with the service role, for a test that asserts what a step or a save stored.
 *   - `contestantNominationsPagesOf(page)` — the entity-pages, home, nomination-editor and nominations fixtures over a page, for code that is handed a page alone, as a scan entry's `reach` is.
 *
 * A spec's body holds no locator: a step it needs is a method of a fixture registered here.
 *
 * The state steps stand in for the administrator: each writes with the service role, past the rules that bind an entity's own editor, and writes only what it is given. Every test calls the step for each row or setting it reads before it opens a page, so that it passes when it is run again and when it is run alone. They are plain functions and not fixtures, so that code which is handed a page and nothing else can call them too. Each accepts the entities, elections and constituencies of the dataset and no other, and each throws under its own name when a read or a write fails.
 *
 * The rule of an election's nomination shape binds the service role too: a step that writes a nomination its election's shape refuses throws with the database's refusal, and writes nothing.
 *
 * A nomination a step writes carries an external id under the dataset's prefix. A nomination the application writes carries none: `setNominations` removes those of one entity and `clearWrittenNominations` those of every entity of the dataset. A nomination is never removed while another stands under it: the one that stands under it is removed first.
 *
 * A page that is already open does not follow a state step: the entity's nominations, the elections and the settings are read when a page is loaded, so the step after a state step is a full page load.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect, test as base } from '@playwright/test';
import { createContestantEntityHomePage } from './contestantEntityHomePage.fixture';
import { createContestantEntityPages } from './contestantEntityPages.fixture';
import { createContestantHomePage } from './contestantHomePage.fixture';
import { createContestantNominationEditor } from './contestantNominationEditor.fixture';
import { createContestantNominationsPage } from './contestantNominationsPage.fixture';
import { createContestantQuestionsOverviewPage } from './contestantQuestionsOverviewPage.fixture';
import { createNotEditableNote } from './notEditableNote.fixture';
import {
  CONTESTANT_NOMINATIONS_PREFIX,
  NATION_CONSTITUENCY_EXTERNAL_ID,
  NOMINATION_ELECTION_ROUND,
  NOMINATION_ENTITIES,
  OPEN_ELECTION_EXTERNAL_ID,
  OPINION_QUESTION_EXTERNAL_IDS,
  REQUIRED_INFO_QUESTION_EXTERNAL_ID,
  SEEDED_NOMINATION_SHAPES,
  SEEDED_NOMINATIONS
} from '../../utils/permContestantNominationsData';
import {
  attempt,
  clearWrittenNominations as clearWrittenNominationsOfEntities,
  deleteNominationsWithDescendants,
  ENTITY_TABLES,
  questionId,
  readRows,
  setContestantEditing,
  setNominationShape as setElectionNominationShape
} from '../../utils/permStateSteps';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { createNavMenu } from '../shared/navMenu.fixture';
import { createPageGeometry } from '../shared/pageGeometry.fixture';
import type { Enums } from '@openvaa/supabase-types';
import type { Page } from '@playwright/test';
import type { PermEditor } from '../../setup/shared/registerAndStoreSession';
import type { NominationContestTarget, NominationEntityTarget } from '../../utils/permContestantNominationsData';
import type { Row } from '../../utils/permStateSteps';
import type { EntityGrantTarget } from '../../utils/supabaseAdminClient';
import type { NavMenuFixture } from '../shared/navMenu.fixture';
import type { PageGeometryFixture } from '../shared/pageGeometry.fixture';
import type { ContestantEntityHomePageFixture } from './contestantEntityHomePage.fixture';
import type { ContestantEntityPagesFixture } from './contestantEntityPages.fixture';
import type { ContestantHomePageFixture } from './contestantHomePage.fixture';
import type { ContestantNominationEditorFixture } from './contestantNominationEditor.fixture';
import type { ContestantNominationsPageFixture } from './contestantNominationsPage.fixture';
import type { ContestantQuestionsOverviewPageFixture } from './contestantQuestionsOverviewPage.fixture';
import type { NotEditableNoteFixture } from './notEditableNote.fixture';

type ContestantNominationsFixtures = {
  /** The home of the entity the stored session's user edits. */
  contestantEntityHomePage: ContestantEntityHomePageFixture;
  /** The profile, the questions, the preview and the home of an entity, opened by their URL. */
  contestantEntityPages: ContestantEntityPagesFixture;
  /** The home of an entity as its task list: the status of each task, the preview entry, the reason an entry is closed and the main action. */
  contestantHomePage: ContestantHomePageFixture;
  /** The nomination editor of an entity: its election step, its constituency step and its details step. */
  contestantNominationEditor: ContestantNominationEditorFixture;
  /** The nominations view of an entity, opened by its URL. */
  contestantNominationsPage: ContestantNominationsPageFixture;
  /** The list of an entity's opinion questions: which questions it lists and how many of them are answered. */
  contestantQuestionsOverviewPage: ContestantQuestionsOverviewPageFixture;
  /** The navigation menu, with the group of the entity being edited. */
  navMenu: NavMenuFixture;
  /** The note a page shows when something on it cannot be edited, and the Contact support buttons of the page that is open. */
  notEditableNote: NotEditableNoteFixture;
  /** The width of the page that is open, against its viewport. */
  pageGeometry: PageGeometryFixture;
};

/** Playwright's `test`, extended with the page fixtures of the contestant-nominations specs. */
export const test = base.extend<ContestantNominationsFixtures>({
  contestantEntityHomePage: async ({ page }, use) => {
    await use(createContestantEntityHomePage(page, new SupabaseAdminClient()));
  },
  contestantEntityPages: async ({ page }, use) => {
    await use(createContestantEntityPages(page, new SupabaseAdminClient()));
  },
  contestantHomePage: async ({ page }, use) => {
    await use(createContestantHomePage(page));
  },
  contestantNominationEditor: async ({ page }, use) => {
    await use(createContestantNominationEditor(page, new SupabaseAdminClient()));
  },
  contestantNominationsPage: async ({ page }, use) => {
    await use(createContestantNominationsPage(page, new SupabaseAdminClient()));
  },
  contestantQuestionsOverviewPage: async ({ page }, use) => {
    await use(createContestantQuestionsOverviewPage(page));
  },
  navMenu: async ({ page }, use) => {
    await use(createNavMenu(page));
  },
  notEditableNote: async ({ page }, use) => {
    await use(createNotEditableNote(page));
  },
  pageGeometry: async ({ page }, use) => {
    await use(createPageGeometry(page));
  }
});

export { expect };

export { setContestantEditing } from '../../utils/permStateSteps';

/**
 * The page fixtures a scan entry's `reach` speaks in, built over the page it is handed. They are the fixtures the `test` object offers under the same names.
 * @param page - The page of the scan, already opened under the session the entry's describe sets.
 * @returns The entity-pages, home, nomination-editor and nominations fixtures of that page.
 */
export function contestantNominationsPagesOf(page: Page): {
  contestantEntityPages: ContestantEntityPagesFixture;
  contestantHomePage: ContestantHomePageFixture;
  contestantNominationEditor: ContestantNominationEditorFixture;
  contestantNominationsPage: ContestantNominationsPageFixture;
} {
  let editor: ContestantNominationEditorFixture | undefined;
  return {
    contestantEntityPages: createContestantEntityPages(page, new SupabaseAdminClient()),
    contestantHomePage: createContestantHomePage(page),
    // Created when it is first read, and once: creating it registers a listener for browser dialogs on the page.
    get contestantNominationEditor(): ContestantNominationEditorFixture {
      editor ??= createContestantNominationEditor(page, new SupabaseAdminClient());
      return editor;
    },
    contestantNominationsPage: createContestantNominationsPage(page, new SupabaseAdminClient())
  };
}

/** What an entity's nominations are put into: none at all, or exactly the rows the template seeds for it. */
export type NominationsState = 'none' | 'seeded';

/** What a nomination a state step adds stands under: another nomination of the dataset, or a party the entity's editor typed the name of. */
export type AddedNominationParent = { kind: 'nomination'; externalId: string } | { kind: 'other'; name: string };

/** A nomination `addNomination` writes. */
export interface AddedNomination {
  /** The row's `external_id`, under the dataset's prefix and not one of the seeded rows'. */
  externalId: string;
  /** Whether an administrator has confirmed it. A nomination with a typed party name cannot be confirmed. */
  confirmed?: boolean;
  /** Its election symbol. */
  electionSymbol?: string;
  /** What it stands under. Without one it stands under nothing. */
  parent?: AddedNominationParent;
  /** The round of the election it is for. Without one it is for the round every nomination of the dataset is seeded for. */
  electionRound?: number;
}

/** Which of the dataset's questions an entity's stored answers hold. */
export interface AnswersState {
  /** Whether the required info question is answered. */
  requiredInfo: boolean;
  /** The opinion questions answered, by `external_id`. */
  opinions: ReadonlyArray<string>;
}

/** A nomination as the database holds it. */
export interface StoredNomination {
  /** The row's `external_id`, or `null` for a row the application wrote. */
  externalId: string | null;
  /** The election and constituency it is in. */
  contest: NominationContestTarget;
  /** Its election symbol, or `null`. */
  electionSymbol: string | null;
  /** Whether an administrator has confirmed it. */
  confirmed: boolean;
  /** The `external_id` of the entity whose nomination it stands under, or `null` when it stands under none. */
  parentEntityExternalId: string | null;
  /** The party name its editor typed, or `null`. */
  requestedParent: string | null;
}

/** The key of a nomination's custom data that holds a party name its editor typed. */
const REQUESTED_PARENT_KEY = 'requestedParentOrganization';

/** One nomination row in the form the import reads it. */
interface ImportedNomination {
  externalId: string;
  entity: NominationEntityTarget;
  contest: NominationContestTarget;
  confirmed: boolean;
  sortOrder?: number;
  electionSymbol?: string;
  parentExternalId?: string;
  requestedParent?: string;
  electionRound?: number;
}

/**
 * Put an entity of the dataset into the state most tests begin from: editing is open, and the entity's nominations are put into `nominations` as `setNominations` puts them. A test that needs a lock or another row states it after this step.
 *
 * @param entity - The entity the session's user edits.
 * @param nominations - The state the entity's nominations are put into.
 * @throws If a write fails, or as `setNominations` throws.
 */
export async function startFrom(entity: EntityGrantTarget, nominations: NominationsState): Promise<void> {
  await setContestantEditing('open');
  await setNominations(entity, nominations);
}

/**
 * Give an entity of the dataset no nomination, or exactly the nominations the template seeds for it, as an administrator would.
 *
 * `none` deletes every nomination of the entity, and first every nomination that stands under one of them: removing a party's nominations removes those of the candidates listed under it.
 *
 * `seeded` deletes every nomination of the entity that is not one of its seeded rows, with what stands under it, and then writes the seeded rows again whole: each is confirmed, with its seeded symbol, order and parent, and no typed party name. A seeded row that stands under another entity's seeded nomination needs that nomination: it is written as seeded when it is missing and left as it is otherwise. An entity that is seeded with no nomination ends with none.
 *
 * @param entity - An entity of the dataset.
 * @param state - The state the entity's nominations are put into.
 * @throws If the entity is not of the dataset, if a read or a write fails, or if an election's nomination shape as it is now refuses a seeded row.
 */
export async function setNominations(entity: NominationEntityTarget, state: NominationsState): Promise<void> {
  const step = 'setNominations';
  const admin = new SupabaseAdminClient();
  const owner = await entityRowOf(admin, step, entity);
  const rows = await nominationRowsOf(admin, step, entity, String(owner.id));

  const seeded =
    state === 'seeded' ? SEEDED_NOMINATIONS.filter((row) => row.entity.externalId === entity.externalId) : [];
  const kept = new Set(seeded.map((row) => row.externalId));
  const removed = rows.filter((row) => typeof row.external_id !== 'string' || !kept.has(row.external_id));
  if (removed.length) {
    await deleteNominationsWithDescendants(
      admin,
      step,
      removed.map((row) => String(row.id))
    );
  }
  if (!seeded.length) return;

  const parentExternalIds = seeded.flatMap((row) => (row.parentExternalId ? [row.parentExternalId] : []));
  const present = parentExternalIds.length
    ? await readRows(admin, step, 'nominations', { external_id: { $in: parentExternalIds } })
    : [];
  const missingParents = SEEDED_NOMINATIONS.filter(
    (row) =>
      parentExternalIds.includes(row.externalId) && !present.some((found) => found.external_id === row.externalId)
  );

  await importNominations(
    admin,
    step,
    owner.project_id,
    [...missingParents, ...seeded].map((row) => ({ ...row, confirmed: true }))
  );
}

/**
 * Give an entity of the dataset one more nomination, as an administrator would: a second nomination in an election, a nomination with a typed party name, an unconfirmed one, one for another round of its election.
 *
 * The row is written through the import under the external id given, so the dataset's teardown removes it, and `setNominations` removes it with the entity's other rows that are not seeded. Written again under the same external id, it is replaced whole.
 *
 * @param entity - An entity of the dataset.
 * @param contest - The election and constituency of the dataset the nomination is in.
 * @param nomination - The row's external id, and its confirmation, symbol, parent and election round when it has them.
 * @throws If the entity, the contest or the external id is not the dataset's, if the external id is a seeded row's, if a nomination with a typed party name is to be confirmed, or if the write fails, which it does for a row the election's nomination shape refuses.
 */
export async function addNomination(
  entity: NominationEntityTarget,
  contest: NominationContestTarget,
  nomination: AddedNomination
): Promise<void> {
  const step = 'addNomination';
  const admin = new SupabaseAdminClient();
  const owner = await entityRowOf(admin, step, entity);
  assertElectionOfDataset(step, contest.electionExternalId);
  if (!contest.constituencyExternalId.startsWith(CONTESTANT_NOMINATIONS_PREFIX)) {
    throw new Error(`${step}: ${contest.constituencyExternalId} is not a constituency of the dataset`);
  }
  if (!nomination.externalId.startsWith(CONTESTANT_NOMINATIONS_PREFIX)) {
    throw new Error(`${step}: the external id ${nomination.externalId} is not under the dataset's prefix`);
  }
  if (SEEDED_NOMINATIONS.some((row) => row.externalId === nomination.externalId)) {
    throw new Error(`${step}: ${nomination.externalId} is a seeded nomination, which setNominations writes`);
  }
  const confirmed = nomination.confirmed ?? false;
  if (confirmed && nomination.parent?.kind === 'other') {
    throw new Error(`${step}: a nomination with a typed party name cannot be confirmed`);
  }

  await importNominations(admin, step, owner.project_id, [
    {
      externalId: nomination.externalId,
      entity,
      contest,
      confirmed,
      electionSymbol: nomination.electionSymbol,
      parentExternalId: nomination.parent?.kind === 'nomination' ? nomination.parent.externalId : undefined,
      requestedParent: nomination.parent?.kind === 'other' ? nomination.parent.name : undefined,
      electionRound: nomination.electionRound
    }
  ]);
}

/**
 * Change the election symbol of one nomination of an entity of the dataset, as an administrator would. Nothing else of the row is written, so its confirmation and its parent stay as they are, and its `updated_at` moves on.
 *
 * @param entity - An entity of the dataset.
 * @param externalId - The `external_id` of one of the entity's nominations.
 * @param change - The symbol the nomination is given, or `null` for none.
 * @throws If the entity is not of the dataset, if it holds no nomination with that external id, or if a read or the write fails.
 */
export async function changeNomination(
  entity: NominationEntityTarget,
  externalId: string,
  change: { electionSymbol: string | null }
): Promise<void> {
  const step = 'changeNomination';
  const admin = new SupabaseAdminClient();
  const owner = await entityRowOf(admin, step, entity);
  const rows = await nominationRowsOf(admin, step, entity, String(owner.id));
  const row = rows.find((found) => found.external_id === externalId);
  if (!row) throw new Error(`${step}: ${entity.externalId} holds no nomination ${externalId}`);
  await attempt(step, 'writing the symbol', () =>
    admin.update('nominations', String(row.id), { election_symbol: change.electionSymbol })
  );
}

/** The external ids of the parties `setOriginatedPendingParents` writes, and of their nominations. */
const PENDING_PARTY_PREFIX = `${CONTESTANT_NOMINATIONS_PREFIX}org-pending-`;
const PENDING_PARTY_NOMINATION_PREFIX = `${CONTESTANT_NOMINATIONS_PREFIX}nom-or-pending-`;

/** The open election in its one constituency, where every party a test adds is nominated. */
const PENDING_PARTY_CONTEST: NominationContestTarget = Object.freeze({
  electionExternalId: OPEN_ELECTION_EXTERNAL_ID,
  constituencyExternalId: NATION_CONSTITUENCY_EXTERNAL_ID
});

/**
 * Give an editor of the dataset `count` unconfirmed party nominations that the editor's user originated, as if the user had named that many parties that were not nominated: the limit on such nominations is then reached at `count` of them.
 *
 * Each nomination is of a party of its own, written under the dataset's prefix and unconfirmed, so no card lists it, and is nominated in the open election. The dataset's teardown removes them, and `clearOriginatedPendingParents` does in a test's `finally`.
 *
 * @param editor - An editor of the dataset, whose user is named as the nominations' originator.
 * @param count - How many nominations to write.
 * @throws If the editor's user or entity is not found, or if a write fails.
 */
export async function setOriginatedPendingParents(editor: PermEditor, count: number): Promise<void> {
  const step = 'setOriginatedPendingParents';
  const admin = new SupabaseAdminClient();
  const user = await attempt(step, 'reading the user', () => admin.getAuthUserByEmail(editor.email));
  if (!user) throw new Error(`${step}: the user ${editor.email} was not found`);
  const owner = await entityRowOf(admin, step, editor.grant);
  const numbers = Array.from({ length: count }, (_, index) => index + 1);

  await attempt(step, 'importing the parties', () =>
    admin.bulkImport({
      organizations: numbers.map((number) => ({
        external_id: `${PENDING_PARTY_PREFIX}${number}`,
        project_id: owner.project_id,
        name: { en: `Pending Party ${number}` },
        confirmed: false
      }))
    })
  );
  await importNominations(
    admin,
    step,
    owner.project_id,
    numbers.map((number) => ({
      externalId: `${PENDING_PARTY_NOMINATION_PREFIX}${number}`,
      entity: { entityType: 'organization', externalId: `${PENDING_PARTY_PREFIX}${number}` },
      contest: PENDING_PARTY_CONTEST,
      confirmed: false
    }))
  );
  const rows = await readRows(admin, step, 'nominations', {
    external_id: { $in: numbers.map((number) => `${PENDING_PARTY_NOMINATION_PREFIX}${number}`) }
  });
  if (rows.length !== count) throw new Error(`${step}: ${rows.length} of ${count} nominations were written`);
  for (const row of rows) {
    await attempt(step, 'naming the originator', () =>
      admin.update('nominations', String(row.id), { created_by: user.id })
    );
  }
}

/**
 * Remove every party `setOriginatedPendingParents` wrote, with its nomination.
 *
 * @throws If a delete fails.
 */
export async function clearOriginatedPendingParents(): Promise<void> {
  const step = 'clearOriginatedPendingParents';
  const admin = new SupabaseAdminClient();
  await attempt(step, 'deleting the nominations', () =>
    admin.bulkDelete({ nominations: { prefix: PENDING_PARTY_NOMINATION_PREFIX } })
  );
  await attempt(step, 'deleting the parties', () =>
    admin.bulkDelete({ organizations: { prefix: PENDING_PARTY_PREFIX } })
  );
}

/**
 * Hold an election of the dataset over one more of its constituency groups, or stop holding it over that group, as an administrator would. Nothing else of the election is changed.
 *
 * A test that adds a group takes it away in a `finally`, because every later test reads the elections. The step after it is a full page load.
 *
 * @param electionExternalId - The `external_id` of an election of the dataset.
 * @param groupExternalId - The `external_id` of a constituency group of the dataset.
 * @param on - Whether the election is held over the group.
 * @throws If the election or the group is not found, or if the write fails.
 */
export async function setElectionHeldInGroup(
  electionExternalId: string,
  groupExternalId: string,
  on: boolean
): Promise<void> {
  const step = 'setElectionHeldInGroup';
  assertElectionOfDataset(step, electionExternalId);
  const admin = new SupabaseAdminClient();
  const elections = await readRows(admin, step, 'elections', { external_id: { $eq: electionExternalId } });
  const groups = await readRows(admin, step, 'constituency_groups', { external_id: { $eq: groupExternalId } });
  if (elections.length !== 1 || groups.length !== 1) {
    throw new Error(`${step}: ${electionExternalId} or ${groupExternalId} was not found`);
  }
  await attempt(step, 'writing the link', () =>
    admin.setElectionConstituencyGroup(String(elections[0].id), String(groups[0].id), on)
  );
}

/**
 * Name a constituency group of the dataset in `elections.startFromConstituencyGroup`, as an administrator would, so that a constituency is chosen before an election. No other setting is written.
 *
 * The setting is the project's and every later test reads it: the caller hands what this step returns to `restoreConstituencyFirst` in a `finally`. The step after it is a full page load.
 *
 * @param groupExternalId - The `external_id` of a constituency group of the dataset.
 * @returns The id the setting held before, or `null` when it named no group.
 * @throws If the group is not found, or if a read or the write fails.
 */
export async function chooseConstituencyFirst(groupExternalId: string): Promise<string | null> {
  const step = 'chooseConstituencyFirst';
  const admin = new SupabaseAdminClient();
  const groups = await readRows(admin, step, 'constituency_groups', { external_id: { $eq: groupExternalId } });
  const groupId = groups[0]?.id;
  if (groups.length !== 1 || typeof groupId !== 'string') {
    throw new Error(`${step}: the constituency group ${groupExternalId} was not found`);
  }
  const settings = await attempt(step, 'reading the settings', () => admin.getAppSettings());
  const prior = (settings?.elections as { startFromConstituencyGroup?: unknown } | undefined)
    ?.startFromConstituencyGroup;
  await attempt(step, 'writing the setting', () =>
    admin.updateAppSettings({ elections: { startFromConstituencyGroup: groupId } })
  );
  return typeof prior === 'string' ? prior : null;
}

/**
 * Put `elections.startFromConstituencyGroup` back to what it held, as an administrator would. No other setting is written.
 *
 * @param prior - What `chooseConstituencyFirst` returned.
 * @throws If the write fails.
 */
export async function restoreConstituencyFirst(prior: string | null): Promise<void> {
  await attempt('restoreConstituencyFirst', 'writing the setting', () =>
    new SupabaseAdminClient().updateAppSettings({ elections: { startFromConstituencyGroup: prior } })
  );
}

/**
 * Delete every nomination the application wrote for an entity of the dataset: the rows of the dataset's entities that carry no external id, which a delete by the dataset's prefix does not name.
 *
 * A nomination that stands under one of them is deleted first, whatever it carries, since it cannot outlive the row it stands under. An entity that is no longer in the database has no row to delete, so the step also passes once the dataset itself is gone.
 *
 * @throws If a read or a delete fails.
 */
export async function clearWrittenNominations(): Promise<void> {
  await clearWrittenNominationsOfEntities(NOMINATION_ENTITIES);
}

/**
 * Turn the setting that takes the choice of elections away from a voter on or off, as an administrator would: the one setting `elections.disallowSelection` is written and no other.
 *
 * A test that turns it on turns it off in a `finally`, because the setting is the project's and every later test reads it. The step after a flip is a full page load.
 *
 * @param on - Whether the selection of elections is disallowed.
 * @throws If the write fails.
 */
export async function setElectionSelectionDisallowed(on: boolean): Promise<void> {
  await attempt('setElectionSelectionDisallowed', 'writing the setting', () =>
    new SupabaseAdminClient().updateAppSettings({ elections: { disallowSelection: on } })
  );
}

/**
 * Change the nomination shape of an election of the dataset, as an administrator would. Nothing else of the election is changed.
 *
 * A nomination stored under the old shape is not checked again: it stays as it is, and only a later write of it is judged by the new shape. The caller puts the seeded shape back in a `finally`, because every later test reads it, and the step after a flip is a full page load.
 *
 * @param electionExternalId - The `external_id` of an election of the dataset.
 * @param shape - The nomination shape the election is given.
 * @throws If the election is not of the dataset, or if a read or the write fails.
 */
export async function setNominationShape(electionExternalId: string, shape: Enums<'nomination_shape'>): Promise<void> {
  await setElectionNominationShape(electionExternalId, shape, Object.keys(SEEDED_NOMINATION_SHAPES));
}

/**
 * Confirm a party or an alliance of the dataset, or take its confirmation away, as an administrator would. Nothing else of the entity is changed.
 *
 * A test that changes a confirmation puts the seeded one back in a `finally`, because every later test reads it.
 *
 * @param entity - A party or an alliance of the dataset.
 * @param on - Whether the entity is confirmed.
 * @throws If the entity is not a party or an alliance of the dataset, or if a read or the write fails.
 */
export async function setEntityConfirmed(entity: NominationEntityTarget, on: boolean): Promise<void> {
  const step = 'setEntityConfirmed';
  if (entity.entityType !== 'organization' && entity.entityType !== 'alliance') {
    throw new Error(`${step}: ${entity.externalId} is neither a party nor an alliance`);
  }
  const admin = new SupabaseAdminClient();
  const row = await entityRowOf(admin, step, entity);
  await attempt(step, 'writing the confirmation', () =>
    admin.update(ENTITY_TABLES[entity.entityType].table, String(row.id), { confirmed: on })
  );
}

/**
 * Replace the stored answers of a candidate or a party of the dataset whole, as an administrator would: afterwards the entity holds exactly the answers `answers` names, and none to any other question.
 *
 * The required info question is answered with a text in the default locale. An opinion question is answered with the middle step of its scale and no open comment.
 *
 * @param entity - A candidate or a party of the dataset.
 * @param answers - Which of the dataset's questions are answered.
 * @throws If the entity is not a candidate or a party of the dataset, if an opinion question named is not the dataset's or is not found, or if the write fails.
 */
export async function setAnswers(entity: NominationEntityTarget, answers: AnswersState): Promise<void> {
  const step = 'setAnswers';
  if (entity.entityType !== 'candidate' && entity.entityType !== 'organization') {
    throw new Error(`${step}: ${entity.externalId} is neither a candidate nor a party`);
  }
  const foreign = answers.opinions.filter((externalId) => !OPINION_QUESTION_EXTERNAL_IDS.includes(externalId));
  if (foreign.length) throw new Error(`${step}: ${foreign.join(', ')} is not an opinion question of the dataset`);
  const admin = new SupabaseAdminClient();
  const row = await entityRowOf(admin, step, entity);

  const stored: Record<string, { value: unknown }> = {};
  if (answers.requiredInfo) {
    stored[await questionId(admin, step, REQUIRED_INFO_QUESTION_EXTERNAL_ID)] = {
      value: { en: 'An answer the test wrote.' }
    };
  }
  for (const externalId of answers.opinions) stored[await questionId(admin, step, externalId)] = { value: '3' };

  await attempt(step, 'writing the answers', () =>
    admin.update(ENTITY_TABLES[entity.entityType].table, String(row.id), { answers: stored })
  );
}

/**
 * The nominations the database holds for an entity of the dataset, in the order of their election, constituency and external id.
 *
 * @param entity - An entity of the dataset.
 * @throws If the entity is not of the dataset, or if a read fails.
 */
export async function nominationsOf(entity: NominationEntityTarget): Promise<Array<StoredNomination>> {
  const step = 'nominationsOf';
  const admin = new SupabaseAdminClient();
  const owner = await entityRowOf(admin, step, entity);
  const rows = await nominationRowsOf(admin, step, entity, String(owner.id));
  if (!rows.length) return [];

  const externalIdsById = async (table: string, ids: ReadonlyArray<unknown>): Promise<Map<string, string>> => {
    const wanted = [...new Set(ids.filter((id) => typeof id === 'string'))];
    const found = wanted.length ? await readRows(admin, step, table, { id: { $in: wanted } }) : [];
    return new Map(found.map((row) => [String(row.id), String(row.external_id)]));
  };
  const elections = await externalIdsById(
    'elections',
    rows.map((row) => row.election_id)
  );
  const constituencies = await externalIdsById(
    'constituencies',
    rows.map((row) => row.constituency_id)
  );

  const parentIds = [
    ...new Set(rows.flatMap((row) => (row.parent_nomination_id ? [String(row.parent_nomination_id)] : [])))
  ];
  const parents = parentIds.length ? await readRows(admin, step, 'nominations', { id: { $in: parentIds } }) : [];
  const organizations = await externalIdsById(
    'organizations',
    parents.map((row) => row.organization_id)
  );
  const alliances = await externalIdsById(
    'alliances',
    parents.map((row) => row.alliance_id)
  );
  const parentEntityOf = new Map(
    parents.map((row) => [
      String(row.id),
      organizations.get(String(row.organization_id)) ?? alliances.get(String(row.alliance_id)) ?? null
    ])
  );

  return rows
    .map((row) => {
      const requested = (row.custom_data as Record<string, unknown> | null)?.[REQUESTED_PARENT_KEY];
      return {
        externalId: typeof row.external_id === 'string' ? row.external_id : null,
        contest: {
          electionExternalId: elections.get(String(row.election_id)) ?? '',
          constituencyExternalId: constituencies.get(String(row.constituency_id)) ?? ''
        },
        electionSymbol: typeof row.election_symbol === 'string' ? row.election_symbol : null,
        confirmed: row.confirmed === true,
        parentEntityExternalId: row.parent_nomination_id
          ? (parentEntityOf.get(String(row.parent_nomination_id)) ?? null)
          : null,
        requestedParent: typeof requested === 'string' ? requested : null
      };
    })
    .sort((a, b) => orderKeyOf(a).localeCompare(orderKeyOf(b)));
}

/** What `nominationsOf` orders a nomination by: its election, its constituency and its external id. */
function orderKeyOf(nomination: StoredNomination): string {
  return [
    nomination.contest.electionExternalId,
    nomination.contest.constituencyExternalId,
    nomination.externalId ?? ''
  ].join('\n');
}

/**
 * The row of an entity of the dataset.
 * @throws If the entity is not of the dataset, or if its row is not found.
 */
async function entityRowOf(admin: SupabaseAdminClient, step: string, entity: NominationEntityTarget): Promise<Row> {
  assertEntityOfDataset(step, entity);
  const rows = await readRows(admin, step, ENTITY_TABLES[entity.entityType].table, {
    external_id: { $eq: entity.externalId }
  });
  if (rows.length !== 1) throw new Error(`${step}: the ${entity.entityType} ${entity.externalId} was not found`);
  return rows[0];
}

/**
 * @throws If the entity is not one of the dataset's.
 */
function assertEntityOfDataset(step: string, entity: NominationEntityTarget): void {
  const known = NOMINATION_ENTITIES.some(
    (candidate) => candidate.entityType === entity.entityType && candidate.externalId === entity.externalId
  );
  if (!known) {
    throw new Error(
      `${step}: the ${entity.entityType} ${entity.externalId} is not an entity of the contestant-nominations dataset`
    );
  }
}

/**
 * Every nomination row of an entity.
 */
async function nominationRowsOf(
  admin: SupabaseAdminClient,
  step: string,
  entity: NominationEntityTarget,
  entityId: string
): Promise<Array<Row>> {
  return readRows(admin, step, 'nominations', {
    [ENTITY_TABLES[entity.entityType].nominationColumn]: { $eq: entityId }
  });
}

/**
 * Write nominations through the import, each whole: a member that is not given is stored as empty.
 * @throws If the import fails, which it does for a row the election's nomination shape refuses.
 */
async function importNominations(
  admin: SupabaseAdminClient,
  step: string,
  projectId: unknown,
  nominations: ReadonlyArray<ImportedNomination>
): Promise<void> {
  if (typeof projectId !== 'string') throw new Error(`${step}: the project of the dataset could not be read`);
  await attempt(step, 'importing nominations', () =>
    admin.bulkImport({
      nominations: nominations.map((nomination) => ({
        external_id: nomination.externalId,
        project_id: projectId,
        [nomination.entity.entityType]: { external_id: nomination.entity.externalId },
        election: { external_id: nomination.contest.electionExternalId },
        constituency: { external_id: nomination.contest.constituencyExternalId },
        election_round: nomination.electionRound ?? NOMINATION_ELECTION_ROUND,
        election_symbol: nomination.electionSymbol ?? null,
        parent_nomination: nomination.parentExternalId ? { external_id: nomination.parentExternalId } : null,
        custom_data: nomination.requestedParent ? { [REQUESTED_PARENT_KEY]: nomination.requestedParent } : null,
        sort_order: nomination.sortOrder ?? null,
        confirmed: nomination.confirmed
      }))
    })
  );
}

/**
 * @throws If the election is not one of the dataset's.
 */
function assertElectionOfDataset(step: string, electionExternalId: string): void {
  if (!Object.hasOwn(SEEDED_NOMINATION_SHAPES, electionExternalId)) {
    throw new Error(`${step}: ${electionExternalId} is not an election of the contestant-nominations dataset`);
  }
}
