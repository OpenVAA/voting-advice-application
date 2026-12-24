/**
 * @file contestantEntityPages fixture.
 *
 * Function-fixture for the pages of one entity of the Contestant App: its home, its profile, its questions list, the page of one of its questions and its preview, reached by their URL under the entity or in the form that names no entity, and the entity's draft in browser storage.
 *
 * Every request* step (`request`, `requestWithoutEntity`, `requestHome`) loads a new document and asserts nothing, so the server decides what the browser is shown from the rows it reads in that request and the caller asserts where it ended. Every open* step (`openHome`, `openQuestion`) loads a new document and waits for that page. A step that asserts where the browser ended names the entity: two entities of one type differ in the URL by their id alone, so the address is matched as the exact path of that page of that entity.
 *
 * Surface:
 *  - request(entity, entityPage)    — load the URL of that page under the entity and assert nothing.
 *  - requestWithoutEntity(entityPage) — load the URL of that page in the form that names no entity and assert nothing.
 *  - homePath(entity)               — the path of the entity's home.
 *  - requestHome(entity)            — load the entity's home and assert nothing.
 *  - openHome(entity)               — load the entity's home and wait for it.
 *  - openHomeAndHydrate(entity)     — load the entity's home in a page that runs script, wait for it to hydrate, then for the home.
 *  - openQuestion(entity, question) — load the page of one question under the entity and wait for its answer input.
 *  - reload()                       — reload the page.
 *  - followLinkInsideTheApp(address) — follow a link to the address as a navigation inside the application.
 *  - expectOnHome(entity)           — the URL is that entity's home and the home's status message is shown.
 *  - expectHomeShownAtAnyAddress()  — the home's status message is shown, whatever the address.
 *  - expectHomeHeadingNames(entity) — the home's first-level heading names the entity.
 *  - expectHomeHeadingFocused()     — the first-level heading has focus.
 *  - expectOnProfile(entity)        — the URL is that entity's profile and its identity section is shown.
 *  - expectOnQuestionsIntro(entity) — the URL is that entity's questions list and the list's intro is shown.
 *  - expectQuestionsStart()         — the questions list offers its start button, which it shows only to an entity that has answered no opinion question.
 *  - expectOnQuestionsList(entity)  — the URL is that entity's questions list and its list of questions is shown.
 *  - expectOnQuestion(entity, question) — the URL is the page of that question under that entity and its answer input is shown.
 *  - expectOnPreview(entity)        — the URL is that entity's preview and the preview's container is shown.
 *  - clickHomeProfileEntry()        — click the home's profile entry, a navigation inside the application.
 *  - clickHomeProfileEntryAndSettle() — click the home's profile entry, and wait until the refresh of the entity's data that follows is answered and applied.
 *  - clickHomePreviewEntry()        — click the home's preview entry, a navigation inside the application.
 *  - draftQuestionIds(entity)       — the ids of the questions the entity's draft holds an unsaved answer to.
 *
 * An entity is given in one of two shapes: one that carries its row id (`ContestantEntityWithId`), or the `EntityGrantTarget` an editor grant names, whose id is read with the service role by its external id. A question is given by its row id or as `{ externalId }`, read the same way.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect } from '@playwright/test';
import { escapeRegExp } from '../../../../apps/frontend/src/lib/utils/regexp';
import {
  CONTESTANT_HOME_SHOWN_TIMEOUT,
  followLinkInsideTheApp,
  PROFILE_SAVE_TIMEOUT,
  SIGN_IN_REDIRECT_TIMEOUT,
  TIMEOUTS,
  waitForNavigationFocusReset
} from '../../helpers';
import { buildRoute } from '../../utils/buildRoute';
import { DRAFT_KEY_STEM } from '../../utils/contestantDrafts';
import { buildEntityLessRoute } from '../../utils/contestantEntityUrl';
import { questionId } from '../../utils/permStateSteps';
import { testIds } from '../../utils/testIds';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { Page, Request } from '@playwright/test';
import type { Route } from '../../../../apps/frontend/src/lib/routes/route';
import type { EntityGrantTarget, SupabaseAdminClient } from '../../utils/supabaseAdminClient';

/** A page of an entity that this fixture opens by its URL. */
export type ContestantEntityPage = 'profile' | 'questions' | 'preview';

/** An entity given with its row id. */
export interface ContestantEntityWithId {
  /** The entity's type, as the entity segment of its URL spells it. */
  entityType: ServedEntityType;
  /** The row's id. */
  id: string;
}

/** An entity as the fixture takes it: with its row id, or as the grant target whose id is read by its external id. */
export type ContestantEntity = ContestantEntityWithId | EntityGrantTarget;

/** A question as the fixture takes it: its row id, or its external id. */
export type ContestantQuestion = string | { externalId: string };

/** The route of each page the fixture opens. */
const ROUTE_OF: Readonly<Record<ContestantEntityPage, Route>> = Object.freeze({
  profile: 'ContestantAppProfile',
  questions: 'ContestantAppQuestions',
  preview: 'ContestantAppPreview'
});

/** The position of the entity layout's load among the loads of a page of an entity, below the root's, the Contestant App's and the protected layout's. */
const ENTITY_LOAD_INDEX = 3;

/** Whether the address is a client-side read of the profile's data. */
function isProfileDataRequest(url: string): boolean {
  return new URL(url).pathname.endsWith('/profile/__data.json');
}

/** Whether the address is a client-side read on the profile that runs the entity layout's load again. The framework marks each load it asks for with a `1`. */
function isProfileRefresh(url: string): boolean {
  return (
    isProfileDataRequest(url) && new URL(url).searchParams.get('x-sveltekit-invalidated')?.[ENTITY_LOAD_INDEX] === '1'
  );
}

/**
 * Create the fixture for the pages of one entity of the Contestant App.
 *
 * @param page - The page the fixture drives.
 * @param admin - A service-role client of the suite's project, used to read the id of an entity or a question given by its external id.
 * @returns The fixture's steps, listed in the file's header.
 */
export function createContestantEntityPages(page: Page, admin: SupabaseAdminClient) {
  /** The row id of `entity`. */
  async function entityIdOf(entity: ContestantEntity): Promise<string> {
    if ('id' in entity) return entity.id;
    return admin.entityId(entity);
  }

  /**
   * The row id of `question`.
   * @throws If no question of the suite's project has the external id given.
   */
  async function questionIdOf(question: ContestantQuestion): Promise<string> {
    return typeof question === 'string'
      ? question
      : questionId(admin, 'createContestantEntityPages', question.externalId);
  }

  /** How an assertion message names `entity`. */
  function nameOf(entity: ContestantEntity): string {
    return `${entity.entityType} ${'id' in entity ? entity.id : entity.externalId}`;
  }

  /** The path of `route` under `entity`, with any further params. */
  async function pathOf(entity: ContestantEntity, route: Route, params: Record<string, string> = {}): Promise<string> {
    return buildRoute({
      route,
      locale: 'en',
      params: { entityType: entity.entityType, entityId: await entityIdOf(entity), ...params }
    });
  }

  /**
   * Assert that the page's path is exactly `pathname`. The address changes only once the server has answered every request of the action that led there, so the wait has the budget of that action's chain: by default one server round trip, the request for the next page's data after a navigation inside the application.
   *
   * @param description - What the address is, for the assertion's message.
   * @param timeout - The budget of the chain the action that led to the page makes.
   */
  async function expectPath(pathname: string, description: string, timeout: number = TIMEOUTS.slowPage): Promise<void> {
    await expect(page, `the page shown is the ${description}`).toHaveURL(exactPathRe(pathname), { timeout });
  }

  /** The path of an entity's home, for an entity given with its row id. */
  function homePath(entity: ContestantEntityWithId): string {
    return buildRoute({
      route: 'ContestantAppEntityHome',
      locale: 'en',
      params: { entityType: entity.entityType, entityId: entity.id }
    });
  }

  return {
    homePath,

    /**
     * Load the URL of `entityPage` under `entity`, as a new document, and assert nothing.
     */
    async request(entity: ContestantEntity, entityPage: ContestantEntityPage): Promise<void> {
      await page.goto(await pathOf(entity, ROUTE_OF[entityPage]));
    },

    /**
     * Load the URL of `entityPage` in the form that names no entity, as a new document. The application resolves it to the one entity the session's user edits. Asserts nothing.
     */
    async requestWithoutEntity(entityPage: ContestantEntityPage): Promise<void> {
      await page.goto(buildEntityLessRoute({ route: ROUTE_OF[entityPage], locale: 'en' }));
    },

    /**
     * Load the home URL of `entity`, as a new document, and assert nothing: where the application lands the user is the caller's question.
     */
    async requestHome(entity: ContestantEntity): Promise<void> {
      await page.goto(await pathOf(entity, 'ContestantAppEntityHome'));
    },

    /**
     * Load the home of `entity`, as a new document, and wait for it.
     */
    async openHome(entity: ContestantEntity): Promise<void> {
      await this.requestHome(entity);
      await this.expectOnHome(entity);
    },

    /**
     * Load the home of `entity`, as a new document in a page that runs script, and wait for it to hydrate and then for the home. A second tab's first document fetches every module of the app before the home starts loading its question lists in the browser, so the two waits have a budget each.
     */
    async openHomeAndHydrate(entity: ContestantEntity): Promise<void> {
      await this.requestHome(entity);
      await waitForNavigationFocusReset(page);
      await this.expectOnHome(entity);
    },

    /**
     * Load the page of one question under `entity`, as a new document, and wait for its answer input.
     */
    async openQuestion(entity: ContestantEntity, question: ContestantQuestion): Promise<void> {
      await page.goto(await pathOf(entity, 'ContestantAppQuestion', { questionId: await questionIdOf(question) }));
      await this.expectOnQuestion(entity, question);
    },

    /**
     * Reload the page.
     */
    async reload(): Promise<void> {
      await page.reload();
    },

    /**
     * Follow a link to the address from the page's own script, so that the application's router takes it as a client-side navigation. The anchor is added for this, so the step does not depend on which links the page shows. The caller asserts where the browser ends.
     *
     * @param address - The address the link leads to.
     */
    async followLinkInsideTheApp(address: string): Promise<void> {
      await followLinkInsideTheApp(page, address);
    },

    /**
     * Assert that the browser ended on the home of `entity`: the path is exactly that entity's home, and the home's status message is shown. The home may be reached by a sign-in, so the address has the sign-in's budget.
     */
    async expectOnHome(entity: ContestantEntity): Promise<void> {
      await expectPath(
        await pathOf(entity, 'ContestantAppEntityHome'),
        `home of the ${nameOf(entity)}`,
        SIGN_IN_REDIRECT_TIMEOUT
      );
      await this.expectHomeShownAtAnyAddress();
    },

    /**
     * Assert that the home is shown: its status message is visible. The address is not read.
     *
     * For a Back the app's gate redirects: the framework writes no history for a popped navigation, so the address bar keeps the address of the entry screen while the page is the home, until the next navigation.
     */
    async expectHomeShownAtAnyAddress(): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.home.statusMessage)).toBeVisible({
        timeout: CONTESTANT_HOME_SHOWN_TIMEOUT
      });
    },

    /**
     * Assert that the home's first-level heading names the entity.
     */
    async expectHomeHeadingNames(entity: { name: string }): Promise<void> {
      await expect(page.getByRole('heading', { level: 1 })).toContainText(entity.name);
    },

    /**
     * Assert that the page's first-level heading has focus.
     */
    async expectHomeHeadingFocused(): Promise<void> {
      await expect(page.getByRole('heading', { level: 1 })).toBeFocused({ timeout: TIMEOUTS.page });
    },

    /**
     * Assert that the browser ended on the profile of `entity`: the path is exactly that entity's profile, and the profile's identity section is shown.
     */
    async expectOnProfile(entity: ContestantEntity): Promise<void> {
      await expectPath(await pathOf(entity, ROUTE_OF.profile), `profile of the ${nameOf(entity)}`);
      await expect(page.getByTestId(testIds.contestant.profile.identity)).toBeVisible({
        timeout: TIMEOUTS.slowPage
      });
    },

    /**
     * Assert that the browser ended on the questions list of `entity`: the path is exactly that entity's questions list, and the list's intro is shown. The list may be reached by a profile save, so the address has the save's budget.
     */
    async expectOnQuestionsIntro(entity: ContestantEntity): Promise<void> {
      await expectPath(
        await pathOf(entity, ROUTE_OF.questions),
        `questions list of the ${nameOf(entity)}`,
        PROFILE_SAVE_TIMEOUT
      );
      await expect(page.getByTestId(testIds.contestant.questions.intro)).toBeVisible({
        timeout: TIMEOUTS.slowPage
      });
    },

    /**
     * Assert that the questions list offers its start button, which the list shows only in its empty state, to an entity that has answered no opinion question.
     */
    async expectQuestionsStart(): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.questions.start)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Assert that the browser ended on the questions list of `entity` with its list of questions shown, which it is once the entity has answered a question: the path is exactly that entity's questions list.
     */
    async expectOnQuestionsList(entity: ContestantEntity): Promise<void> {
      await expectPath(await pathOf(entity, ROUTE_OF.questions), `questions list of the ${nameOf(entity)}`);
      await expect(page.getByTestId(testIds.contestant.questions.list)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Assert that the browser ended on the page of one question of `entity`: the path is exactly the page of that question under that entity, and the answer input is shown. The questions list and the page of any other question do not match.
     *
     * @throws If the question is given by an external id that no question of the suite's project has.
     */
    async expectOnQuestion(entity: ContestantEntity, question: ContestantQuestion): Promise<void> {
      const questionId = await questionIdOf(question);
      await expectPath(
        await pathOf(entity, 'ContestantAppQuestion', { questionId }),
        `page of the question ${typeof question === 'string' ? question : question.externalId} of the ${nameOf(entity)}`
      );
      // A number question's input replaces the page's answer test id with its own, so its slider stands for it.
      const answerInput = page
        .getByTestId(testIds.contestant.questions.answerInput)
        .or(page.getByTestId(testIds.voter.questions.numberSlider))
        .first();
      await expect(answerInput).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Assert that the browser ended on the preview of `entity`: the path is exactly that entity's preview, and the preview's container is shown.
     */
    async expectOnPreview(entity: ContestantEntity): Promise<void> {
      await expectPath(await pathOf(entity, ROUTE_OF.preview), `preview of the ${nameOf(entity)}`);
      await expect(page.getByTestId(testIds.contestant.preview.container)).toBeVisible({
        timeout: TIMEOUTS.slowPage
      });
    },

    /**
     * Click the home's profile entry. The click is a navigation inside the application and loads no new document. The entry is a link the server renders, so the click waits until the page has hydrated, before which the browser follows it itself.
     */
    async clickHomeProfileEntry(): Promise<void> {
      await waitForNavigationFocusReset(page);
      await page.getByTestId(testIds.contestant.home.profile).click({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Click the home's profile entry, as {@link clickHomeProfileEntry}, and return once the profile is settled.
     *
     * A move to another section of the entity refreshes the entity's data after the navigation, so the step waits for the answer to that refresh, then until no request for the profile's data is in flight, however many the move makes, and last for the frames that apply the last answer. A step that ends the session on the server needs this, because a refresh the server answers after the session has ended leads the page to the login screen; so does a Back, which would otherwise take a pending refresh into its own navigation and read the server again.
     *
     * The requests are followed by the page's events. `Response.finished()` is no substitute, because it never settles, not even with an error, for a request that fails after its headers have arrived.
     */
    async clickHomeProfileEntryAndSettle(): Promise<void> {
      const inFlight = new Set<Request>();
      const onRequest = (request: Request): void => {
        if (isProfileDataRequest(request.url())) inFlight.add(request);
      };
      const onSettled = (request: Request): void => {
        inFlight.delete(request);
      };
      page.on('request', onRequest);
      page.on('requestfinished', onSettled);
      page.on('requestfailed', onSettled);
      const refreshed = page.waitForResponse((response) => isProfileRefresh(response.url()), {
        timeout: TIMEOUTS.slowPage
      });
      await this.clickHomeProfileEntry();
      await refreshed;
      await expect
        .poll(() => inFlight.size, {
          message: "the profile's data requests have settled",
          timeout: TIMEOUTS.slowPage
        })
        .toBe(0);
      await page.evaluate(
        () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      );
      page.off('request', onRequest);
      page.off('requestfinished', onSettled);
      page.off('requestfailed', onSettled);
    },

    /**
     * Click the home's preview entry. The click is a navigation inside the application and loads no new document. The entry is a link the server renders, so the click waits until the page has hydrated, before which the browser follows it itself.
     */
    async clickHomePreviewEntry(): Promise<void> {
      await waitForNavigationFocusReset(page);
      await page.getByTestId(testIds.contestant.home.preview).click({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * The ids of the questions the entity's draft in `localStorage` holds an unsaved answer to. Empty when the entity has no draft.
     *
     * The key names the signed-in user between the stem and an end naming the entity, and the application removes every other user's drafts when an entity is loaded, so the browser holds at most one key that ends so.
     */
    async draftQuestionIds(entity: ContestantEntity): Promise<Array<string>> {
      const keyEnd = `-${entity.entityType}-${await entityIdOf(entity)}`;
      const stored = await page.evaluate(
        ({ stem, end }) => {
          const keys = Object.keys(window.localStorage).filter((key) => key.startsWith(stem) && key.endsWith(end));
          if (keys.length > 1) throw new Error(`more than one draft key ends with ${end}`);
          return keys.length === 1 ? window.localStorage.getItem(keys[0]) : null;
        },
        { stem: DRAFT_KEY_STEM, end: keyEnd }
      );
      const draft = stored ? (JSON.parse(stored) as { data?: Record<string, unknown> | null }) : null;
      return Object.keys(draft?.data ?? {});
    }
  };
}

/** The steps of the fixture for the pages of one entity. */
export type ContestantEntityPagesFixture = ReturnType<typeof createContestantEntityPages>;

/** A pattern for a URL whose path is exactly `pathname`, with an optional trailing slash, query or fragment. */
function exactPathRe(pathname: string): RegExp {
  return new RegExp(`${escapeRegExp(pathname)}/?(?=[?#]|$)`);
}
