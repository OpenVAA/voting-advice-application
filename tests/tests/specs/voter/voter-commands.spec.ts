/**
 * The Voter App driven by its Commands alone, as a chat assistant would: from the front page to the results, without a click. Each move is chosen from what the app describes of itself, so a description too poor to go on with fails the walk.
 *
 * `window.__voterFlow` is the program's door, which the dev server opens to tests.
 *
 * Seed: `data-setup-base` (`e2e/base`), read only.
 */

import { expect, test } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { buildRoute } from '../../utils/buildRoute';
import { testIds } from '../../utils/testIds';
import type { Page } from '@playwright/test';

/** More moves than the base data takes: every selection, introduction and question once. */
const MOST_MOVES = 60;

type Reply = { type: string; status: number; data?: Record<string, unknown> };
type Named = { id: string; name: string };
type Question = {
  id: string;
  choices?: Array<{ id: string }>;
  choose?: { min: number };
  range?: { max: number | null };
};
/** The parts the walk reads of what the app says of itself. */
type Description = {
  shown?: string;
  choices?: {
    elections?: Array<Named>;
    constituencyGroups?: Array<{ constituencies: Array<Named> }>;
    categories?: Array<Named>;
  };
  answers: { given: number; needed: number };
  question?: Question;
  results?: {
    electionId?: string;
    top: Array<Named & { type: string; nominationId?: string; constituencyId?: string }>;
    filters: Array<{ id: string; options?: Array<unknown> }>;
  };
  saved: Array<unknown>;
};
type Port = { describe: () => Description; commands: Record<string, (payload: unknown) => Promise<Reply>> };

function describeApp(page: Page): Promise<Description> {
  return page.evaluate(() => (window as unknown as { __voterFlow: Port }).__voterFlow.describe());
}

function command(page: Page, name: string, payload: unknown): Promise<Reply> {
  return page.evaluate(
    ([name, payload]) => {
      const { commands } = (window as unknown as { __voterFlow: Port }).__voterFlow;
      return commands[name as string](payload);
    },
    [name, payload]
  );
}

function answerTo({ choices, choose, range }: Question): unknown {
  const ids = choices?.map(({ id }) => id);
  if (ids && choose) return ids.slice(0, choose.min);
  return ids?.[0] ?? range?.max ?? true;
}

/** Does what the view on the screen asks of the voter, then takes its next step. */
async function moveOn(page: Page, { shown, choices, question }: Description): Promise<void> {
  if (shown === 'elections')
    await succeeds(page, 'chooseSelection', { electionId: choices?.elections?.map(({ id }) => id) });
  if (shown === 'constituencies')
    await succeeds(page, 'chooseSelection', {
      constituencyId: choices?.constituencyGroups?.map(({ constituencies }) => constituencies[0].id)
    });
  if (shown === 'questionsIntro')
    await succeeds(page, 'chooseCategories', { categoryIds: choices?.categories?.map(({ id }) => id) });
  if (question) await succeeds(page, 'answerQuestion', { questionId: question.id, value: answerTo(question) });
  await succeeds(page, 'takeStep', { step: 'next' });
}

async function succeeds(page: Page, name: string, payload: unknown): Promise<Reply> {
  const reply = await command(page, name, payload);
  expect(reply, `${name} ${JSON.stringify(payload)}`).toMatchObject({ type: 'success' });
  return reply;
}

/** Waits until the view on the screen has what it needs, and describes it. */
async function settled(page: Page): Promise<Description> {
  await expect.poll(async () => (await describeApp(page)).shown, { timeout: TIMEOUTS.slowPage }).toBeTruthy();
  return describeApp(page);
}

async function moveOnTo(page: Page, view: string): Promise<Description> {
  let described = await settled(page);
  for (let move = 0; described.shown !== view && move < MOST_MOVES; move++) {
    await moveOn(page, described);
    described = await settled(page);
  }
  return described;
}

test('the Commands alone lead from the front page to the results, and do there what a voter can', async ({ page }) => {
  await page.goto(buildRoute({ route: 'Home', locale: 'en' }));
  await page.waitForFunction(() => '__voterFlow' in window);

  await test.step('a view that lacks something answers what is missing', async () => {
    const { data } = await succeeds(page, 'goTo', { view: 'results' });
    expect(data).toMatchObject({ unmet: expect.any(String), reason: expect.any(String) });
    expect(data?.shows).not.toBe('results');
    await succeeds(page, 'goTo', { view: 'home' });
  });

  await test.step('every step to the results', async () => {
    const described = await moveOnTo(page, 'results');
    expect(described.shown).toBe('results');
    expect(described.answers.given).toBeGreaterThanOrEqual(described.answers.needed);
    await expect(page.getByTestId(testIds.voter.results.list)).toBeVisible({ timeout: TIMEOUTS.slowPage });
  });

  await test.step('the list is searched and filtered', async () => {
    const { results } = await describeApp(page);
    const [first] = results!.top;
    const cards = page.getByTestId(testIds.voter.results.list).getByTestId(testIds.voter.results.card);
    await expect(cards.first()).toBeVisible({ timeout: TIMEOUTS.page });
    const count = await cards.count();
    await succeeds(page, 'searchList', { text: first.name });
    await expect.poll(() => cards.count()).toBeLessThan(count);
    await succeeds(page, 'searchList', { text: '' });
    await expect(cards).toHaveCount(count);
    const filter = results!.filters.find(({ options }) => options?.length)!;
    await succeeds(page, 'setFilter', { filter: filter.id, values: [] });
    await expect(cards).toHaveCount(0);
    await succeeds(page, 'resetFilters', {});
    await expect(cards).toHaveCount(count);
  });

  await test.step('two are saved and compared, and the details of one are opened', async () => {
    const { results } = await describeApp(page);
    const two = results!.top.slice(0, 2);
    for (const { type, id, constituencyId } of two)
      await succeeds(page, 'saveEntity', {
        entityType: type,
        entityId: id,
        electionId: results!.electionId,
        constituencyId,
        saved: true
      });
    expect((await describeApp(page)).saved).toHaveLength(2);
    expect((await succeeds(page, 'goTo', { view: 'comparison' })).data).toMatchObject({ shows: 'comparison' });
    await succeeds(page, 'orderQuestions', { of: 'comparison', order: 'difference' });
    await succeeds(page, 'compareEntity', { nominationId: two[0].nominationId, compared: false });

    const [{ type, id }] = two;
    await succeeds(page, 'goTo', { view: 'results', entity: { type, id } });
    await expect(page.getByTestId(testIds.voter.results.entityDetails)).toBeVisible({ timeout: TIMEOUTS.page });
  });

  await test.step('the answers are cleared, and the saved are kept', async () => {
    await succeeds(page, 'clearAnswers', { keepBookmarks: true });
    const { answers, saved } = await describeApp(page);
    expect(answers.given).toBe(0);
    expect(saved).toHaveLength(2);
  });
});
