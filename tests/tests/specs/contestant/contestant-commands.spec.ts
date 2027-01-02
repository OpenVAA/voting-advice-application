/**
 * The Contestant App driven by its Commands alone, as a chat assistant would: from the sign-in screen to the preview and out again, without a click. What is written at each step is chosen from what the app describes of itself, so a description too poor to go on with fails the walk.
 *
 * `window.__contestantFlow` is the program's door, which the dev server opens to tests.
 *
 * Seed: `data-setup-base` (`e2e/base`). The walk makes one candidate and its editor under a prefix of its own, and removes them; the nomination it gives the candidate goes with it, and is never confirmed, so no voter sees it.
 */

import { expect, test } from '@playwright/test';
import { SIGN_IN_TO_TARGET_TIMEOUT, TIMEOUTS } from '../../helpers';
import { buildRoute } from '../../utils/buildRoute';
import { CONTESTANT_COMMANDS_ADDRESS_PREFIX, freshInvitationAddress } from '../../utils/invitationConstants';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import type { Page } from '@playwright/test';

/** More moves than the base data takes: the nomination, the profile and every opinion question once. */
const MOST_MOVES = 40;
const PASSWORD = `Contestant-commands-${crypto.randomUUID()}`;
const FIRST_NAME = 'Commanded';

type Reply = { type: string; status: number; data?: Record<string, unknown> };
type Ref = { type: string; id: string };
type Question = {
  id: string;
  type: string;
  kind: 'info' | 'opinion';
  required: boolean;
  answered: boolean;
  choices?: Array<{ id: string }>;
  choose?: { min: number };
  range?: { min: number | null };
};
/** The parts the walk reads of what the app says of itself. */
type Description = {
  wanted?: { view: string; questionId?: string };
  shown?: string;
  gate?: string;
  blockedBy?: string;
  entity?: Ref & {
    name: string;
    version: string;
    nominations: Array<{ id: string; updatedAt: string; writable: boolean }>;
    elections: Array<{ id: string; constituencies: Array<{ id: string }>; parent: { required: boolean } }>;
    questions: Array<Question>;
  };
  next?: { view: string };
};
type Port = { describe: () => Description; commands: Record<string, (payload: unknown) => Promise<Reply>> };

function describeApp(page: Page): Promise<Description> {
  return page.evaluate(() => (window as unknown as { __contestantFlow: Port }).__contestantFlow.describe());
}

function command(page: Page, name: string, payload: unknown = {}): Promise<Reply> {
  return page.evaluate(
    ([name, payload]) => {
      const { commands } = (window as unknown as { __contestantFlow: Port }).__contestantFlow;
      return commands[name as string](payload);
    },
    [name, payload]
  );
}

async function succeeds(page: Page, name: string, payload?: unknown): Promise<Reply> {
  const reply = await command(page, name, payload);
  expect(reply, `${name} ${JSON.stringify(payload)}`).toMatchObject({ type: 'success' });
  return reply;
}

/** Waits until the view asked for is on the screen with its entity read, and describes it. */
async function settledOn(page: Page, view: string): Promise<Required<Pick<Description, 'entity'>> & Description> {
  await expect
    .poll(
      async () => {
        const { shown, entity, next } = await describeApp(page);
        return entity && next ? shown : undefined;
      },
      { timeout: TIMEOUTS.slowPage }
    )
    .toBe(view);
  return (await describeApp(page)) as Required<Pick<Description, 'entity'>> & Description;
}

function answerTo({ type, choices, choose, range }: Question): unknown {
  const ids = choices?.map(({ id }) => id);
  if (ids && choose) return ids.slice(0, choose.min);
  if (ids) return ids[0];
  if (type === 'number') return range?.min ?? 1;
  if (type === 'date') return '2000-01-01';
  return type === 'boolean' ? true : { en: 'Written by a program' };
}

async function answer(page: Page, { entity }: Description, questions: Array<Question>): Promise<void> {
  const { type, id, version } = entity!;
  await succeeds(page, 'updateAnswers', {
    target: { type, id },
    answers: Object.fromEntries(questions.map((question) => [question.id, { value: answerTo(question) }])),
    expectedVersion: version
  });
}

/** Answers the question on the screen and takes the next step, until that leads to no other question. */
async function answerWhileAsked(page: Page): Promise<void> {
  for (let move = 0; move < MOST_MOVES; move++) {
    const described = await settledOn(page, 'question');
    const { questionId } = described.wanted!;
    const asked = described.entity.questions.find(({ id }) => id === questionId)!;
    expect(asked.answered, 'the next step leads to an unanswered question').toBe(false);
    await answer(page, described, [asked]);
    await expect
      .poll(async () => {
        const { entity } = await describeApp(page);
        return entity?.questions.find(({ id }) => id === questionId)?.answered;
      })
      .toBe(true);
    const { next } = await describeApp(page);
    await succeeds(page, 'takeStep');
    if (next?.view !== 'question') return;
    await expect.poll(async () => (await describeApp(page)).wanted?.questionId).not.toBe(questionId);
  }
}

test.describe('the Commands alone', () => {
  const email = freshInvitationAddress(CONTESTANT_COMMANDS_ADDRESS_PREFIX);
  /** The service-role client, made in `beforeAll`: its constructor throws when `SUPABASE_URL` is unset, which in a describe body would fail `playwright test --list`. */
  let dataset: SupabaseAdminClient;

  async function removeEverything(): Promise<void> {
    await dataset.removeCandidatesByLastNamePrefix(CONTESTANT_COMMANDS_ADDRESS_PREFIX);
    await dataset.removeUsersByEmailPrefix(CONTESTANT_COMMANDS_ADDRESS_PREFIX);
  }

  test.beforeAll(async () => {
    dataset = new SupabaseAdminClient();
    await removeEverything();
    await dataset.forceRegisterUser(email, PASSWORD, { acceptTermsOfUse: false });
    const user = await dataset.getAuthUserByEmail(email);
    await dataset.createCandidateEditedBy(user!.id, {
      firstName: FIRST_NAME,
      lastName: `${CONTESTANT_COMMANDS_ADDRESS_PREFIX}${user!.id.slice(0, 8)}`
    });
  });

  test.afterAll(async () => {
    await removeEverything();
    expect(await dataset.countUsersByEmailPrefix(CONTESTANT_COMMANDS_ADDRESS_PREFIX)).toBe(0);
    expect(await dataset.countCandidatesByLastNamePrefix(CONTESTANT_COMMANDS_ADDRESS_PREFIX)).toBe(0);
  });

  test('lead a contestant from the sign-in to the preview and out again', async ({ page }) => {
    test.setTimeout(TIMEOUTS.testMax);
    await page.goto(buildRoute({ route: 'ContestantAppLogin', locale: 'en' }));
    await page.waitForFunction(() => '__contestantFlow' in window);

    await test.step('sign in', async () => {
      await succeeds(page, 'goTo', { view: 'loginEmail' });
      expect(await command(page, 'signIn', { email, password: 'not the password' })).toMatchObject({ type: 'failure' });
      await succeeds(page, 'signIn', { email, password: PASSWORD });
    });

    await test.step('accept the terms of use, which the app says it waits for', async () => {
      await expect
        .poll(async () => (await describeApp(page)).gate, { timeout: SIGN_IN_TO_TARGET_TIMEOUT })
        .toBe('termsOfUse');
      await succeeds(page, 'acceptTermsOfUse');
      const { entity, next } = await settledOn(page, 'entityHome');
      expect(entity.name).toContain(FIRST_NAME);
      expect(next).toMatchObject({ view: 'nominationElections' });
    });

    await test.step('a closed view answers what is missing', async () => {
      const { data } = await succeeds(page, 'goTo', { view: 'preview' });
      expect(data).toMatchObject({ unmet: 'nominated', reason: expect.any(String) });
      expect(data?.shows).not.toBe('preview');
    });

    await test.step('the nomination, under a listed party', async () => {
      await succeeds(page, 'takeStep');
      const { entity } = await settledOn(page, 'nominationElections');
      const { type, id, elections, nominations } = entity;
      const contest = { electionId: elections[0].id, constituencyId: elections[0].constituencies[0].id };
      const { data } = await succeeds(page, 'listNominationParents', { contests: [contest] });
      const [party] = (data!.parents as Array<Ref & { nominatedIn: Array<unknown> }>).filter(
        ({ nominatedIn }) => nominatedIn.length > 0
      );
      await succeeds(page, 'setEntityNominations', {
        target: { type, id },
        nominations: [
          {
            ...contest,
            electionSymbol: '77',
            parent: { kind: 'entity', entityType: party.type, entityId: party.id }
          }
        ],
        readFrom: nominations
      });
      await expect.poll(async () => (await describeApp(page)).entity?.nominations.length).toBe(1);
      await expect.poll(async () => (await describeApp(page)).next).toMatchObject({ view: 'profile' });
    });

    await test.step('the profile', async () => {
      await succeeds(page, 'takeStep');
      const described = await settledOn(page, 'profile');
      const asked = described.entity.questions.filter(({ kind, required }) => kind === 'info' && required);
      expect(asked.length).toBeGreaterThan(0);
      await answer(page, described, asked);
      await expect.poll(async () => (await describeApp(page)).next?.view).toMatch(/^question/);
    });

    await test.step('every question', async () => {
      await succeeds(page, 'takeStep');
      await settledOn(page, 'questions');
      await succeeds(page, 'takeStep');
      await answerWhileAsked(page);
      const { entity } = await describeApp(page);
      expect(entity?.questions.filter(({ kind, answered }) => kind === 'opinion' && !answered)).toEqual([]);
    });

    await test.step('the preview', async () => {
      await expect.poll(async () => (await describeApp(page)).shown, { timeout: TIMEOUTS.slowPage }).toBe('preview');
      const preview = page.getByTestId(testIds.contestant.preview.container);
      await expect(preview).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expect(preview).toContainText(FIRST_NAME);
    });

    await test.step('log out', async () => {
      await succeeds(page, 'logOut');
      await expect.poll(async () => (await describeApp(page)).shown, { timeout: TIMEOUTS.slowPage }).toBe('login');
    });
  });
});
