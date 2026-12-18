/**
 * The question video player, walked with the real VoiceOver in WebKit: what VoiceOver speaks for each control, the seek slider, the settings dialog, the transcript and a video without speech, that it does not speak the drawn captions, and where focus lands when the settings dialog closes.
 *
 * Runs on the `perm-question-video` dataset, which `voiceover-video-setup` seeds: q1 has English captions with the cue "First English caption", and q5 is a `noSpeech` video whose description is its text alternative. Every test is served the fixture media by `serveVideoMedia`, and the walk is a voter's, in English, with no session.
 *
 * Runs only in the `voiceover-video` project (see `tests/tests/utils/voiceOver.ts`).
 */

import { expect } from '@playwright/test';
import { serveVideoMedia } from '../../fixtures/shared/video.fixture';
import { walkUntilQuestionsIntro } from '../../fixtures/voter/voter-journey.fixture';
import { messageOf } from '../../utils/messages';
import { testIds } from '../../utils/testIds';
import {
  enterWebContent,
  expectSpoken,
  expectSpokenAfter,
  nextUntil,
  tabTo,
  voiceOverLoggedTest as test
} from '../../utils/voiceOver';
import type { VoiceOverPlaywright } from '@guidepup/playwright';
import type { Locator, Page } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

test.beforeEach(async ({ page }) => {
  // q1 gets the eight-second clip, so its caption cue, which lasts ten seconds, stays drawn while the video plays.
  await serveVideoMedia(page, { overrides: { q1: 'main-16x9-8s' } });
});

/** The text of q1's English caption cue. */
const Q1_CUE = 'First English caption';

/** The description the seed gives q5's `noSpeech` video. */
const Q5_DESCRIPTION = '[VIDEO-q5] A silent clip of moving shapes, with no speech or sound.';

/** How many seconds of the video play, with its caption drawn, while nothing may speak the caption. */
const CAPTION_LISTEN_SECONDS = 4;

/** How many VoiceOver cursor steps the caption check takes through the player. */
const CAPTION_CURSOR_STEPS = 8;

/** A pattern that matches `text` literally. */
function literal(text: string, flags = ''): RegExp {
  return new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
}

/** An English message of the video component. */
function videoMessage(key: string): string {
  return messageOf('components', `video.${key}`);
}

/** A button of the player, named by one of the given message keys of the video component. */
function playerButton(page: Page, ...keys: Array<string>): Locator {
  const names = keys.map((key) => literal(videoMessage(key)).source).join('|');
  return page.getByTestId(testIds.shared.video).getByRole('button', { name: new RegExp(`^(${names})$`) });
}

/** The top bar's button that shows the question's video as text. */
function transcriptToggle(page: Page): Locator {
  return page.getByRole('banner').getByRole('button', { name: videoMessage('showTranscript'), exact: true });
}

/** The pattern of VoiceOver speaking a button named by one of the given message keys. */
function spokenButton(...keys: Array<string>): RegExp {
  const names = keys.map((key) => literal(videoMessage(key)).source).join('|');
  return new RegExp(`(${names}).*button`, 'i');
}

/**
 * Press `question-next` and wait until the page shows where it leads: the document title changes with the question or category the page shows.
 */
async function pressNext(page: Page): Promise<void> {
  const urlBefore = page.url();
  const titleBefore = await page.title();
  await page.getByTestId(testIds.voter.questions.nextButton).click();
  await expect(page).not.toHaveURL(urlBefore, { timeout: 15_000 });
  await expect(page).not.toHaveTitle(titleBefore, { timeout: 15_000 });
}

/** Follow the category intro's start link, which re-renders after hydration, by a dispatched click. */
async function startCategory(page: Page): Promise<void> {
  const categoryStart = page.getByTestId(testIds.voter.questions.categoryStart);
  await expect(categoryStart).toHaveAttribute('href', /\/questions\//, { timeout: 15_000 });
  const introUrl = page.url();
  await categoryStart.dispatchEvent('click');
  await expect(page).not.toHaveURL(introUrl, { timeout: 15_000 });
  await expect(page.getByTestId(testIds.voter.questions.answerOption).first()).toBeVisible({ timeout: 15_000 });
}

/**
 * Walk the voter from the home page to q1 or q5 and wait until the player is open: its settings button is in the viewport only once the layout has opened the collapsed player.
 */
async function walkToVideoQuestion(page: Page, question: 'q1' | 'q5'): Promise<void> {
  await walkUntilQuestionsIntro(page);
  await startCategory(page);
  if (question === 'q5') {
    // q1 → q2 → q3 → the second category's intro → q4 → the third category's intro → q5.
    await pressNext(page);
    await pressNext(page);
    for (let category = 0; category < 2; category++) {
      await pressNext(page);
      await startCategory(page);
    }
  }
  await expect(page.getByTestId(testIds.voter.questions.heading)).toContainText(
    question === 'q1' ? '[QU1-VIDEO]' : '[QU5-VIDEO]'
  );
  await expect(page.getByTestId(testIds.shared.videoSettingsButton)).toBeInViewport({ timeout: 15_000 });
}

/** Expect nothing VoiceOver spoke since the phrase at index `since` to contain q1's caption cue. */
async function expectCueNotSpoken(voiceOver: VoiceOverPlaywright, since: number): Promise<void> {
  const spoken = (await voiceOver.spokenPhraseLog()).slice(since).join(' | ');
  expect(spoken, 'VoiceOver spoke the text of a drawn caption').not.toMatch(literal(Q1_CUE, 'i'));
}

test('VoiceOver speaks each video control with its name and role, and the seek slider with its value', async ({
  page,
  voiceOver
}) => {
  await walkToVideoQuestion(page, 'q1');
  const seek = page.getByTestId(testIds.shared.videoSeek);
  await expect(seek).toBeEnabled({ timeout: 15_000 });
  await enterWebContent(voiceOver);

  const controls: Array<[string, Array<string>]> = [
    ['captions', ['showCaptions', 'hideCaptions']],
    ['settings', ['settings']],
    ['jump back', ['jumpBack']],
    ['play and pause', ['play', 'pause', 'replay']],
    ['jump forward', ['jumpForward']],
    ['mute', ['mute', 'unmute']],
    ['fullscreen', ['fullscreen', 'exitFullscreen']]
  ];
  for (const [label, keys] of controls) {
    await test.step(`the ${label} button`, async () => {
      await expectSpokenAfter(voiceOver, () => tabTo(voiceOver, playerButton(page, ...keys)), [spokenButton(...keys)]);
    });
  }

  await test.step('the seek slider speaks its name, role and value', async () => {
    await expectSpokenAfter(voiceOver, () => tabTo(voiceOver, seek), [
      literal(videoMessage('progressLabel'), 'i'),
      /slider/i,
      /\d+:\d{2} of \d+:\d{2}/
    ]);
  });
});

test('VoiceOver names the settings dialog and each option group, and focus returns to the settings button when it closes', async ({
  page,
  voiceOver
}) => {
  await walkToVideoQuestion(page, 'q1');
  const settingsButton = page.getByTestId(testIds.shared.videoSettingsButton);
  const dialog = page.getByTestId(testIds.shared.videoSettings);
  await enterWebContent(voiceOver);
  await tabTo(voiceOver, settingsButton);

  await test.step('opening the settings speaks the dialog by name', async () => {
    await expectSpokenAfter(voiceOver, () => voiceOver.act(), [literal(videoMessage('settings'), 'i'), /dialog/i]);
    await expect(dialog).toBeVisible();
  });

  for (const labelKey of ['playbackSpeed', 'captionSize']) {
    await test.step(`the ${labelKey} slider is spoken by its label`, async () => {
      const label = videoMessage(labelKey);
      const slider = dialog.getByRole('slider', { name: label, exact: true });
      await expectSpokenAfter(voiceOver, () => tabTo(voiceOver, slider), [literal(label, 'i'), /slider/i]);
    });
  }

  for (const legendKey of ['captionColour', 'captionBackground']) {
    await test.step(`the ${legendKey} group is spoken by its legend`, async () => {
      const legend = videoMessage(legendKey);
      const chosen = dialog.getByRole('group', { name: legend, exact: true }).getByRole('radio', { checked: true });
      await expectSpokenAfter(voiceOver, () => tabTo(voiceOver, chosen), [literal(legend, 'i'), /radio button/i]);
    });
  }

  await test.step('Escape closes the dialog and focus returns to the settings button', async () => {
    await expectSpokenAfter(voiceOver, () => voiceOver.press('Escape'), [spokenButton('settings')]);
    await expect(dialog).toBeHidden();
    await expect(settingsButton).toBeFocused();
  });
});

test('VoiceOver does not speak caption text while captions play', async ({ page, voiceOver }) => {
  await walkToVideoQuestion(page, 'q1');
  const cue = page
    .getByTestId(testIds.shared.videoCaptions)
    .getByTestId(testIds.shared.videoCaptionsBottom)
    .getByTestId(testIds.shared.videoCaptionCue);
  // reason: the main <video> has no role and no testid of its own; excluding the loop's testid inside the testid'd Video root leaves the main element.
  // eslint-disable-next-line playwright/no-restricted-locators
  const media = page
    .getByTestId(testIds.shared.video)
    .locator(`video:not([data-testid="${testIds.shared.videoLoop}"])`);
  await enterWebContent(voiceOver);
  // The video starts by itself and ends while VoiceOver enters the page. Replaying it from its end gives the whole listening time, from the first second.
  const replayButton = playerButton(page, 'replay');
  await expect(replayButton).toBeVisible({ timeout: 15_000 });
  await tabTo(voiceOver, replayButton);
  await expect(cue).toHaveText(Q1_CUE, { timeout: 15_000 });
  const since = (await voiceOver.spokenPhraseLog()).length;

  await test.step('nothing speaks the cue while the video plays with it drawn and focus rests in the player', async () => {
    await voiceOver.act();
    await expect
      .poll(
        () => media.evaluate((element: HTMLVideoElement) => !element.paused && element.currentTime < element.duration),
        {
          timeout: 15_000
        }
      )
      .toBe(true);
    await expect
      .poll(() => media.evaluate((element: HTMLVideoElement) => element.currentTime), { timeout: 15_000 })
      .toBeGreaterThanOrEqual(CAPTION_LISTEN_SECONDS);
    await voiceOver.capture(() => undefined);
    await expect(cue).toHaveText(Q1_CUE);
    await expectCueNotSpoken(voiceOver, since);
  });

  await test.step('the VoiceOver cursor moves through the player without reaching the caption layer', async () => {
    for (let step = 0; step < CAPTION_CURSOR_STEPS; step++) await voiceOver.next();
    await voiceOver.capture(() => undefined);
    await expectCueNotSpoken(voiceOver, since);
  });
});

test('VoiceOver reads the transcript region', async ({ page, voiceOver }) => {
  await walkToVideoQuestion(page, 'q1');
  const transcript = page
    .getByTestId(testIds.shared.video)
    .getByRole('region', { name: videoMessage('transcript'), exact: true });
  await enterWebContent(voiceOver);
  await tabTo(voiceOver, transcriptToggle(page));

  await voiceOver.act();
  await expect(transcript).toBeVisible({ timeout: 15_000 });
  await nextUntil(voiceOver, literal(Q1_CUE, 'i'));
});

test('VoiceOver speaks the description of a video without speech', async ({ page, voiceOver }) => {
  await walkToVideoQuestion(page, 'q5');
  const since = (await voiceOver.spokenPhraseLog()).length;
  await enterWebContent(voiceOver);

  await nextUntil(voiceOver, literal(Q5_DESCRIPTION, 'i'));
  await expectSpoken(voiceOver, literal(Q5_DESCRIPTION, 'i'), since);
});
