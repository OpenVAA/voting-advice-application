/**
 * @file Composition root for the entity-selection spec (`contestant-entity-selection.spec.ts`).
 *
 * Sibling to `contestant-journey.ts`. Composes the page fixtures the spec states its behaviour through, an admin client, and what the spec needs to know about the rows its users edit.
 *
 * Surface:
 *   - `test`   — Playwright test extended with the fixtures below.
 *   - `expect` — re-exported from @playwright/test.
 *   - `SELECTION_TEXT` — the English strings the selection screen and the menu are asserted against, read from the message source.
 *   - `entityGroupTitle(entity)` — the menu's group title for an entity, formatted as the application formats it.
 *
 * Fixtures:
 *   - `contestantEntitySelectionPage`, `contestantNothingToEditPage`, `contestantHomePage`, `contestantQuestionsOverviewPage`, `contestantQuestionPage`, `contestantLoginPage`, `contestantSettingsPage`, `contestantProfilePage`, `contestantNominationEditor`, `navMenu` — page fixtures.
 *   - `headerLogout` — the Log out button in the app header.
 *   - `contestantEntityPages` — the pages of one entity, from `contestantEntityPages.fixture.ts`.
 *   - `nativeDialogs` — records every native dialog the page raises and answers it.
 *   - `adminClient` — the E2E admin client.
 *   - `selectionEntities` — the rows the spec's users edit, looked up by `external_id`, and readers for their saved answers.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect, test as base } from '@playwright/test';
import { createContestantEntityPages } from './contestantEntityPages.fixture';
import { createContestantEntitySelectionPage } from './contestantEntitySelectionPage.fixture';
import { createContestantHomePage } from './contestantHomePage.fixture';
import { createContestantLoginPage } from './contestantLoginPage.fixture';
import { createContestantNominationEditor } from './contestantNominationEditor.fixture';
import { createContestantNothingToEditPage } from './contestantNothingToEditPage.fixture';
import { createContestantProfilePage } from './contestantProfilePage.fixture';
import { createContestantQuestionPage } from './contestantQuestionPage.fixture';
import { createContestantQuestionsOverviewPage } from './contestantQuestionsOverviewPage.fixture';
import { createContestantSettingsPage } from './contestantSettingsPage.fixture';
import { messagesOf } from '../../utils/messages';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import {
  TEST_CANDIDATE_EXTERNAL_ID,
  TEST_SELECTION_CANDIDATE_A_EXTERNAL_ID,
  TEST_SELECTION_CANDIDATE_B_EXTERNAL_ID,
  TEST_SELECTION_ORGANIZATION_EXTERNAL_ID
} from '../../utils/testCredentials';
import { createHeaderLogout } from '../shared/headerLogout.fixture';
import { createNavMenu } from '../shared/navMenu.fixture';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { HeaderLogoutFixture } from '../shared/headerLogout.fixture';
import type { NavMenuFixture } from '../shared/navMenu.fixture';
import type { ContestantEntityPagesFixture } from './contestantEntityPages.fixture';
import type { ContestantEntitySelectionPageFixture } from './contestantEntitySelectionPage.fixture';
import type { ContestantHomePageFixture } from './contestantHomePage.fixture';
import type { ContestantLoginPageFixture } from './contestantLoginPage.fixture';
import type { ContestantNominationEditorFixture } from './contestantNominationEditor.fixture';
import type { ContestantNothingToEditPageFixture } from './contestantNothingToEditPage.fixture';
import type { ContestantProfilePageFixture } from './contestantProfilePage.fixture';
import type { ContestantQuestionPageFixture } from './contestantQuestionPage.fixture';
import type { ContestantQuestionsOverviewPageFixture } from './contestantQuestionsOverviewPage.fixture';
import type { ContestantSettingsPageFixture } from './contestantSettingsPage.fixture';

/** An entity a contestant edits, as the spec addresses it. */
export interface SelectionEntity {
  /** The entity's type, as the entity segment of its URL spells it. */
  entityType: ServedEntityType;
  /** The row's id. */
  id: string;
  /** The entity's displayed name, as the base dataset seeds it. */
  name: string;
}

/** The rows the spec's users edit, and what the spec reads of them. */
export interface SelectionEntities {
  /** The first candidate of the user who edits several entities. Sorts before the second. */
  candidateA: SelectionEntity;
  /** The second candidate of the user who edits several entities. */
  candidateB: SelectionEntity;
  /** The organization every entity-selection user is registered on. */
  organization: SelectionEntity;
  /** The base candidate, whom the user who edits several entities does not edit. */
  baseCandidate: SelectionEntity;
  /** The id of the opinion question the two candidates are seeded with different answers to. */
  differingQuestionId: string;
  /** A text the differing question's label holds and no other question's does. */
  differingQuestionLabel: string;
  /** The saved answer value of a candidate to a question, read from the database, or `undefined` when it has none. */
  savedAnswerValue(entity: SelectionEntity, questionId: string): Promise<unknown>;
}

/** What `nativeDialogs` exposes. */
export interface NativeDialogsFixture {
  /** Answer every later `confirm` with OK (`accept`) or Cancel (`dismiss`). The default is `dismiss`. */
  answerConfirmWith(answer: 'accept' | 'dismiss'): void;
  /** The types of the dialogs raised since the last `clear()`, in order. */
  types(): Array<string>;
  /** Forget the dialogs recorded so far. */
  clear(): void;
}

/** The names the three selection rows are seeded with in `e2e/base`, as the application displays them. */
const SELECTION_CANDIDATE_A_NAME = 'Switch-A Entity One';

const SELECTION_CANDIDATE_B_NAME = 'Switch-B Entity Two';

const SELECTION_ORGANIZATION_NAME = '[or-sel] Party Sel';

/** external_id of the opinion question the two selection candidates answer differently in `e2e/base`. */
const DIFFERING_QUESTION_EXTERNAL_ID = 'test-e2e-base-qu-opin-base-1-likert5';

/** The marker the seed puts in that question's text, by which the questions overview finds its card. */
const DIFFERING_QUESTION_LABEL = '[qu-opin-base-1-likert5]';

const ENTITY_SELECTION_MESSAGES = messagesOf('contestantApp.entitySelection') as Record<string, string>;

const COMMON_MESSAGES = messagesOf('common') as Record<string, Record<string, string>>;

/**
 * The English strings the selection screen and the menu show, read from the message source rather than copied.
 */
export const SELECTION_TEXT = Object.freeze({
  /** The selection screen's heading. */
  title: ENTITY_SELECTION_MESSAGES.title,
  /** The type label of each entity type, as a card shows it. */
  typeLabel: Object.freeze({
    candidate: COMMON_MESSAGES.candidate.singular,
    organization: COMMON_MESSAGES.organization.singular
  }),
  /** The heading of each group, which is the type's plural with its first letter in upper case. */
  groupHeading: Object.freeze({
    candidate: upperCaseFirst(COMMON_MESSAGES.candidate.plural),
    organization: upperCaseFirst(COMMON_MESSAGES.organization.plural)
  })
});

type ContestantEntitySelectionFixtures = {
  adminClient: SupabaseAdminClient;
  selectionEntities: SelectionEntities;
  nativeDialogs: NativeDialogsFixture;
  headerLogout: HeaderLogoutFixture;
  navMenu: NavMenuFixture;
  contestantEntitySelectionPage: ContestantEntitySelectionPageFixture;
  contestantNothingToEditPage: ContestantNothingToEditPageFixture;
  contestantEntityPages: ContestantEntityPagesFixture;
  contestantHomePage: ContestantHomePageFixture;
  contestantQuestionsOverviewPage: ContestantQuestionsOverviewPageFixture;
  contestantQuestionPage: ContestantQuestionPageFixture;
  contestantLoginPage: ContestantLoginPageFixture;
  contestantSettingsPage: ContestantSettingsPageFixture;
  contestantProfilePage: ContestantProfilePageFixture;
  contestantNominationEditor: ContestantNominationEditorFixture;
};

export const test = base.extend<ContestantEntitySelectionFixtures>({
  adminClient: async ({}, use) => {
    await use(new SupabaseAdminClient());
  },

  selectionEntities: async ({ adminClient }, use) => {
    const candidate = (externalId: string) => rowId(adminClient, 'candidates', externalId);
    await use({
      candidateA: {
        entityType: 'candidate',
        id: await candidate(TEST_SELECTION_CANDIDATE_A_EXTERNAL_ID),
        name: SELECTION_CANDIDATE_A_NAME
      },
      candidateB: {
        entityType: 'candidate',
        id: await candidate(TEST_SELECTION_CANDIDATE_B_EXTERNAL_ID),
        name: SELECTION_CANDIDATE_B_NAME
      },
      organization: {
        entityType: 'organization',
        id: await rowId(adminClient, 'organizations', TEST_SELECTION_ORGANIZATION_EXTERNAL_ID),
        name: SELECTION_ORGANIZATION_NAME
      },
      // The name is not read: the user who edits several entities never reaches this candidate.
      baseCandidate: { entityType: 'candidate', id: await candidate(TEST_CANDIDATE_EXTERNAL_ID), name: '' },
      differingQuestionId: await rowId(adminClient, 'questions', DIFFERING_QUESTION_EXTERNAL_ID),
      differingQuestionLabel: DIFFERING_QUESTION_LABEL,
      async savedAnswerValue(entity: SelectionEntity, questionId: string): Promise<unknown> {
        const result = await adminClient.findData('candidates', { id: { $eq: entity.id } });
        const answers = (result.type === 'success' ? result.data?.[0]?.answers : undefined) as
          Record<string, { value?: unknown } | undefined> | undefined;
        return answers?.[questionId]?.value;
      }
    });
  },

  nativeDialogs: async ({ page }, use) => {
    const seen: Array<string> = [];
    let confirmAnswer: 'accept' | 'dismiss' = 'dismiss';
    page.on('dialog', async (dialog) => {
      seen.push(dialog.type());
      // A `beforeunload` prompt is the browser asking whether to leave a page with unsaved edits on a reload or a typed URL. The test asked for that navigation, so it is always confirmed; only a `confirm` raised by the application is answered as the test chose.
      if (dialog.type() === 'beforeunload' || confirmAnswer === 'accept') await dialog.accept();
      else await dialog.dismiss();
    });
    await use({
      answerConfirmWith(answer) {
        confirmAnswer = answer;
      },
      types: () => [...seen],
      clear() {
        seen.length = 0;
      }
    });
  },

  headerLogout: async ({ page }, use) => {
    await use(createHeaderLogout(page));
  },
  navMenu: async ({ page }, use) => {
    await use(createNavMenu(page));
  },
  contestantEntitySelectionPage: async ({ page }, use) => {
    await use(createContestantEntitySelectionPage(page));
  },
  contestantNothingToEditPage: async ({ page }, use) => {
    await use(createContestantNothingToEditPage(page));
  },
  contestantEntityPages: async ({ page }, use) => {
    await use(createContestantEntityPages(page));
  },
  contestantHomePage: async ({ page }, use) => {
    await use(createContestantHomePage(page));
  },
  contestantQuestionsOverviewPage: async ({ page }, use) => {
    await use(createContestantQuestionsOverviewPage(page));
  },
  contestantQuestionPage: async ({ page }, use) => {
    await use(createContestantQuestionPage(page));
  },
  contestantLoginPage: async ({ page }, use) => {
    await use(createContestantLoginPage(page));
  },
  contestantSettingsPage: async ({ page }, use) => {
    await use(createContestantSettingsPage(page));
  },
  contestantProfilePage: async ({ page }, use) => {
    await use(createContestantProfilePage(page));
  },
  contestantNominationEditor: async ({ page, adminClient }, use) => {
    await use(createContestantNominationEditor(page, adminClient));
  }
});

/**
 * The id of the row with that `external_id` in the suite's project.
 * @throws Error if the lookup fails or finds no row.
 */
async function rowId(client: SupabaseAdminClient, collection: string, externalId: string): Promise<string> {
  const result = await client.findData(collection, { externalId: { $eq: externalId } });
  const id: unknown = result.type === 'success' ? result.data?.[0]?.id : undefined;
  if (typeof id !== 'string') {
    throw new Error(`contestant-entity-selection: no ${collection} row with external_id ${externalId} was found.`);
  }
  return id;
}

/**
 * The title of the menu's entity group for `entity`: the message `contestantApp.entitySelection.current` with the type's singular and the entity's name.
 */
export function entityGroupTitle(entity: SelectionEntity): string {
  return ENTITY_SELECTION_MESSAGES.current
    .replace('{entityType}', SELECTION_TEXT.typeLabel[entity.entityType])
    .replace('{name}', entity.name);
}

function upperCaseFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export { expect };
