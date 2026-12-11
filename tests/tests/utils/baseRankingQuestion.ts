/**
 * baseRankingQuestion — reaching the `e2e/base` dataset's ranking question in the voter app.
 */

import { expect } from '@playwright/test';
import { testIds } from './testIds';
import { TIMEOUTS } from '../helpers';
import type { Page } from '@playwright/test';

/** The heading of the base dataset's ranking question. */
export const BASE_RANKING_HEADING = /Base opinion 9 — Ranking/i;

/** The headings of the opinion questions before the ranking question, in the order the voter meets them. */
const HEADINGS_BEFORE_BASE_RANKING = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => new RegExp(`Base opinion ${n} —`, 'i'));

/**
 * If the post-answer Q→Q auto-advance landed on a category-intro page (the first question of a new category renders the category-intro first), click through it so we settle on an actual question route.
 */
export async function advancePastCategoryIntro(page: Page): Promise<void> {
  const categoryStart = page.getByTestId(testIds.voter.questions.categoryStart);
  // Poll for presence (NOT `isVisible({ timeout })`, which is a one-shot snapshot that ignores its timeout — see voter-journey.fixture.ts:waitForVisible).
  const present = await categoryStart
    .waitFor({ state: 'visible', timeout: TIMEOUTS.page })
    .then(() => true)
    .catch(() => false);
  if (!present) return;
  // The category-start link's `href` resolves post-hydration from the reactive `selectedQuestionBlocks` ($state); a plain click races the reactive re-render AND is intercepted by the navigating document root ("<html> intercepts pointer events"). Wait for the href to point at a question route, then NAVIGATE to it deterministically.
  await expect(categoryStart).toHaveAttribute('href', /\/questions\//, { timeout: TIMEOUTS.slowPage });
  const href = await categoryStart.getAttribute('href');
  if (href) await page.goto(href);
}

/**
 * From the located /questions intro, walk client-side to the base dataset's ranking question, passing each question before it with Next, which skips an unanswered question. Each step waits for the heading of the question it leaves, so a Next press never lands on a page that has not yet replaced the one before it.
 */
export async function skipToBaseRankingQuestion(page: Page): Promise<void> {
  await page.getByTestId(testIds.voter.questions.startButton).click();
  await advancePastCategoryIntro(page);
  const questionHeading = page.getByTestId(testIds.voter.questions.heading);
  for (const before of HEADINGS_BEFORE_BASE_RANKING) {
    await expect(questionHeading).toHaveText(before, { timeout: TIMEOUTS.slowPage });
    const url = page.url();
    await page.getByTestId(testIds.voter.questions.nextButton).click();
    await page.waitForURL((next) => next.href !== url, { timeout: TIMEOUTS.slowPage });
  }
  await expect(questionHeading).toHaveText(BASE_RANKING_HEADING, { timeout: TIMEOUTS.slowPage });
}
