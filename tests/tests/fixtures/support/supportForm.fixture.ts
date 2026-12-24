/**
 * @file supportForm fixture.
 *
 * Function-fixture for the support form (`SupportForm.svelte`), wherever it is mounted: in the dialog the root layout holds, inline on the Contestant App's Help page and inline on the error page. It also routes the page's filings, so that each reaches the database in a bucket of its own and a test can block, fail or delay them.
 *
 * Surface:
 *  - createSupportForm(root)    — drive one mounted form: wait for it, choose a category, type, send after the minimum fill time, retry, and read its sent and error states.
 *  - supportDialog(page, locale?) — the support dialog, named by its title.
 *  - expectOpensSupportForm(page, control, locale?) — a press on the control opens the form in the dialog, and Escape closes it.
 *  - routeSupportFilings(page)  — route every filing of the page; answers a control that passes, aborts, fails or delays them and keeps the answers that came back.
 *
 * The RPC refuses, as a bot, a filing made less than three seconds after the form appeared, answering it as a success without writing anything. `send()` therefore waits until 3.5 seconds have passed since the form was seen, so every filing made through this fixture is a real one.
 *
 * **Rigidity contract**: NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { messageOf } from '../../utils/messages';
import { testIds } from '../../utils/testIds';
import { testNetAddress } from '../../utils/testNetAddress';
import type { APIResponse, Locator, Page, Route } from '@playwright/test';

/** The URL of the RPC the form files through. */
export const SUPPORT_RPC_URL = '**/rest/v1/rpc/file_support_ticket';

/** How long after the form appeared `send()` presses Send: past the RPC's minimum fill time of three seconds. */
export const SUPPORT_FILL_MS = 3500;

/** How a routed filing is answered: passed to the database, aborted as a network failure, answered 500, or held for a while and then passed. */
export type SupportRouteMode = 'pass' | 'abort' | 'error' | 'slow';

/** The control of a page's routed filings. */
export interface SupportRouteControl {
  /** Answer every later filing as the mode says. `slow` holds the first filing for `delayMs`, then passes it; a filing made while one is held passes once the held one has reached the database. */
  set(mode: SupportRouteMode, delayMs?: number): void;
  /** How many filings reached the database. */
  readonly passed: number;
  /** The JSON bodies the database answered the filings that reached it with, in order. */
  readonly answers: ReadonlyArray<unknown>;
}

/**
 * Create a fixture bound to one support form.
 *
 * @param scope - The page or the element that holds exactly one form: the dialog, the Help page's section or the error page's disclosure.
 */
export function createSupportForm(scope: Page | Locator) {
  const ids = testIds.shared.support;
  const form = scope.getByTestId(ids.form);
  let shownAt = 0;

  return {
    form,

    /** Wait until the form is shown, and start its fill time. */
    async expectShown(): Promise<void> {
      await expect(form).toBeVisible({ timeout: TIMEOUTS.slowPage });
      shownAt = Date.now();
    },

    /**
     * Choose a category.
     * @param category - The category's value.
     */
    async chooseCategory(category: string): Promise<void> {
      await form.getByTestId(ids.category).selectOption(category);
    },

    /**
     * Type the message, replacing what the field holds.
     * @param text - The message.
     */
    async fillMessage(text: string): Promise<void> {
      await form.getByTestId(ids.message).fill(text);
      await expect(form.getByTestId(ids.message)).toHaveValue(text);
    },

    /**
     * Type the reply address, replacing what the field holds.
     * @param address - The address.
     */
    async fillReplyEmail(address: string): Promise<void> {
      await form.getByTestId(ids.replyEmail).fill(address);
    },

    /** Assert what the message field holds. */
    async expectMessage(text: string): Promise<void> {
      await expect(form.getByTestId(ids.message)).toHaveValue(text);
    },

    /** Assert what the reply field holds. */
    async expectReplyEmail(address: string): Promise<void> {
      await expect(form.getByTestId(ids.replyEmail)).toHaveValue(address);
    },

    /** Assert which category is chosen. */
    async expectCategory(category: string): Promise<void> {
      await expect(form.getByTestId(ids.category)).toHaveValue(category);
    },

    /** Press Send once the minimum fill time has passed since the form was shown. */
    async send(): Promise<void> {
      expect(shownAt, 'expectShown() started the fill time').toBeGreaterThan(0);
      await expect
        .poll(() => Date.now() - shownAt, { timeout: SUPPORT_FILL_MS + TIMEOUTS.slowPage })
        .toBeGreaterThanOrEqual(SUPPORT_FILL_MS);
      await form.getByTestId(ids.submit).click();
    },

    /** Press Retry in the error state. */
    async retry(): Promise<void> {
      await form.getByTestId(ids.retry).click();
    },

    /**
     * Wait for the sent state and answer the reference it shows.
     * @param timeout - How long the filing may take.
     */
    async expectSent(timeout: number = TIMEOUTS.slowPage): Promise<string> {
      const status = form.getByTestId(ids.reference);
      await expect(status).toBeVisible({ timeout });
      await expect(status).toBeFocused();
      const text = (await status.textContent()) ?? '';
      const match = /\b([0-9A-HJKMNP-TV-Z]{8})\b\.?\s*$/.exec(text.trim());
      expect(match, 'the sent state shows an eight-character reference').not.toBeNull();
      return (match as RegExpExecArray)[1];
    },

    /**
     * Wait for the error state: the alert has focus, the message is still in its field, and Retry is offered.
     * @param timeout - How long the failure may take to show.
     */
    async expectError(timeout: number = TIMEOUTS.slowPage): Promise<void> {
      const error = form.getByTestId(ids.error);
      await expect(error).toBeVisible({ timeout });
      await expect(error.getByRole('alert')).toBeFocused();
      await expect(form.getByTestId(ids.retry)).toBeVisible();
    },

    /** The send fallback's Copy button. */
    copyButton(): Locator {
      return form.getByTestId(ids.fallbackCopy);
    },

    /** The send fallback's email link. */
    mailto(): Locator {
      return form.getByTestId(ids.fallbackMailto);
    },

    /** The sentence saying the email holds only the message's beginning. */
    truncated(): Locator {
      return form.getByTestId(ids.fallbackTruncated);
    },

    /** The message field. */
    messageField(): Locator {
      return form.getByTestId(ids.message);
    }
  };
}

export type SupportFormFixture = ReturnType<typeof createSupportForm>;

/**
 * The support dialog the root layout mounts, found by its title.
 *
 * @param page - The page.
 * @param locale - The locale the page is in, English by default.
 */
export function supportDialog(page: Page, locale = 'en'): Locator {
  return page.getByRole('dialog', { name: messageOf('support', 'title', locale), exact: true });
}

/**
 * Press a control and assert that it opens the support form in its dialog, which Escape closes again.
 *
 * The page has hydrated when this is called: a press before that reaches no handler.
 *
 * @param page - The page.
 * @param control - The control that opens the form.
 * @param locale - The locale the page is in, English by default.
 */
export async function expectOpensSupportForm(page: Page, control: Locator, locale = 'en'): Promise<void> {
  const dialog = supportDialog(page, locale);
  await control.click();
  await expect(dialog.getByTestId(testIds.shared.support.form), 'the support form, in its dialog').toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
}

/**
 * Route every filing of the page through one handler for the life of the page, and answer the control that steers it.
 *
 * @param page - The page whose filings are routed. Install it before the form is used.
 */
export async function routeSupportFilings(page: Page): Promise<SupportRouteControl> {
  let mode: SupportRouteMode = 'pass';
  let delay = 0;
  let held: Promise<void> | undefined;
  let passed = 0;
  const answers: Array<unknown> = [];

  /** Send one filing on to the database in a bucket of its own, and keep its answer. */
  async function toDatabase(route: Route): Promise<APIResponse> {
    const response = await route.fetch({
      headers: { ...route.request().headers(), 'cf-connecting-ip': testNetAddress() }
    });
    passed++;
    answers.push(await response.json());
    return response;
  }

  await page.route(SUPPORT_RPC_URL, async (route) => {
    switch (mode) {
      case 'abort':
        return route.abort('failed');
      case 'error':
        return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"unavailable"}' });
      case 'slow': {
        if (held) {
          await held;
          return route.fulfill({ response: await toDatabase(route) });
        }
        let release: () => void = () => undefined;
        held = new Promise<void>((resolve) => (release = resolve));
        await new Promise((resolve) => setTimeout(resolve, delay));
        const response = await toDatabase(route);
        release();
        // The page gave up on this request at its own timeout, so the answer may find nobody waiting for it.
        return route.fulfill({ response }).catch(() => undefined);
      }
      default:
        return route.fulfill({ response: await toDatabase(route) });
    }
  });

  return {
    set(next: SupportRouteMode, delayMs = 0): void {
      mode = next;
      delay = delayMs;
      held = undefined;
    },
    get passed(): number {
      return passed;
    },
    get answers(): ReadonlyArray<unknown> {
      return answers;
    }
  };
}
