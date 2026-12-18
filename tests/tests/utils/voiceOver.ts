/**
 * voiceOver — driving the real VoiceOver screen reader from a Playwright test and asserting on what it speaks.
 *
 * Only for the `voiceover` and `voiceover-video` projects, which run on macOS in a headed WebKit with VoiceOver set up by `yarn test:e2e:voiceover:setup`. VoiceOver's own speech is matched loosely, by a pattern over the whole log, because its verbosity and punctuation differ between macOS releases; focus is asserted through Playwright, which is exact.
 */

import { macOSActivateId } from '@guidepup/guidepup';
import { voiceOverTest } from '@guidepup/playwright';
import { expect, mergeTests } from '@playwright/test';
import { voterJourneyTest } from '../fixtures/voter/voter-journey.fixture';
import type { VoiceOverPlaywright } from '@guidepup/playwright';
import type { Locator, TestInfo } from '@playwright/test';

/** A running VoiceOver per test, with everything it spoke attached to the test's result. */
export const voiceOverLoggedTest = voiceOverTest.extend<{ spokenLog: void }>({
  spokenLog: [
    async ({ voiceOver }, use, testInfo) => {
      await use();
      await attachSpokenLog(voiceOver, testInfo);
    },
    { auto: true }
  ]
});

/** The voter-journey fixtures with a running VoiceOver per test. */
export const voiceOverVoterTest = mergeTests(voiceOverLoggedTest, voterJourneyTest);

/**
 * Move the VoiceOver cursor into the page, and bring the browser back to the front.
 *
 * Guidepup makes VoiceOver the frontmost application to open its item chooser, and VoiceOver can stay there afterwards. A key press without a named application goes to the frontmost one, so Tab would never reach the page.
 */
export async function enterWebContent(voiceOver: VoiceOverPlaywright): Promise<void> {
  await voiceOver.navigateToWebContent();
  await macOSActivateId(PLAYWRIGHT_WEBKIT_ID);
}

/** The application id of the WebKit build Playwright launches. */
const PLAYWRIGHT_WEBKIT_ID = 'org.webkit.Playwright';

/**
 * Run `action`, and expect VoiceOver to speak every one of `patterns` after it began.
 */
export async function expectSpokenAfter(
  voiceOver: VoiceOverPlaywright,
  action: () => Promise<void>,
  patterns: ReadonlyArray<RegExp>
): Promise<void> {
  const since = (await voiceOver.spokenPhraseLog()).length;
  await action();
  for (const pattern of patterns) await expectSpoken(voiceOver, pattern, since);
}

/**
 * Expect VoiceOver to have spoken text matching `pattern` since the phrase at index `since` of its log.
 *
 * Guidepup adds to the log only after a command, and then only the first phrase that command produced, so speech that comes later, such as a delayed live-region announcement, never reaches the log by itself. Each poll therefore first records the phrase VoiceOver is speaking or spoke last.
 */
export async function expectSpoken(voiceOver: VoiceOverPlaywright, pattern: RegExp, since = 0): Promise<void> {
  await expect
    .poll(
      async () => {
        await voiceOver.capture(() => undefined);
        return (await voiceOver.spokenPhraseLog()).slice(since).join(' | ');
      },
      {
        message: `VoiceOver should have spoken ${pattern}`,
        timeout: SPEECH_TIMEOUT
      }
    )
    .toMatch(pattern);
}

/** How long an announcement may take to be spoken, the live region's own delay included. */
const SPEECH_TIMEOUT = 10_000;

/**
 * Press `key` through VoiceOver until `target` has focus, as a keyboard user would.
 *
 * @param key - `Tab` to move forward, `Shift+Tab` to move back.
 */
export async function tabTo(
  voiceOver: VoiceOverPlaywright,
  target: Locator,
  key: 'Tab' | 'Shift+Tab' = 'Tab'
): Promise<void> {
  const visited: Array<string> = [];
  for (let i = 0; i < MAX_TAB_STOPS; i++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await voiceOver.press(key);
    visited.push(await target.page().evaluate(describeActiveElement));
  }
  await expect(
    target,
    `${key} never reached the control within ${MAX_TAB_STOPS} presses. Focus went to:\n${visited.join('\n')}`
  ).toBeFocused();
}

/** The most key presses a walk to one control may take. */
const MAX_TAB_STOPS = 40;

/** The focused element as a short tag, id, name and text, for a failure message. */
function describeActiveElement(): string {
  const element = document.activeElement;
  if (!element) return '(none)';
  const label = element.getAttribute('aria-label') ?? element.textContent?.trim().slice(0, 60) ?? '';
  return `<${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''}> ${label}`;
}

/**
 * Repeat a VoiceOver "find next" command until the item it lands on reads `pattern`.
 */
export async function findUntil(
  voiceOver: VoiceOverPlaywright,
  command: 'findNextList' | 'findNextTable',
  pattern: RegExp
): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await voiceOver.perform(voiceOver.keyboardCommands[command]);
    if (pattern.test(await voiceOver.lastSpokenPhrase())) return;
  }
  expect(await voiceOver.lastSpokenPhrase(), `VoiceOver's ${command} never reached ${pattern}`).toMatch(pattern);
}

/**
 * Move the VoiceOver cursor item by item until it has spoken text matching `pattern`, for content no key press focuses, such as a video's description or the text of a region.
 *
 * Each step reads everything spoken since the walk began, not only the item's first phrase, so a description VoiceOver speaks after the item's name counts. A walk that ends without the text waits for it as {@link expectSpoken} does, for speech that comes after the last step.
 */
export async function nextUntil(voiceOver: VoiceOverPlaywright, pattern: RegExp): Promise<void> {
  const since = (await voiceOver.spokenPhraseLog()).length;
  for (let i = 0; i < MAX_CURSOR_STEPS; i++) {
    await voiceOver.next();
    if (pattern.test((await voiceOver.spokenPhraseLog()).slice(since).join(' | '))) return;
  }
  await expectSpoken(voiceOver, pattern, since);
}

/** The most items a cursor walk to one piece of content may take. */
const MAX_CURSOR_STEPS = 30;

/**
 * Attach everything VoiceOver spoke in the test, so a failure can be read against the speech that led to it.
 */
async function attachSpokenLog(voiceOver: VoiceOverPlaywright, testInfo: TestInfo): Promise<void> {
  const log = await voiceOver.spokenPhraseLog();
  await testInfo.attach('voiceover-spoken-log.txt', {
    body: log.map((phrase, index) => `${index}: ${phrase}`).join('\n'),
    contentType: 'text/plain'
  });
}
