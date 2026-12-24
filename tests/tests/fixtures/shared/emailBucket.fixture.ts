/**
 * @file emailBucket fixture.
 *
 * One recipient's mail in Mailpit, read through `utils/mailpit`. Sibling to the other candidate fixtures (contestantLoginPage.fixture.ts, etc.); composed in `contestant-journey.ts`.
 *
 * Surface:
 *  - expectEmail(subject)              → polls Mailpit until a message with
 *                                        matching Subject arrives (15s timeout, [1000, 2000, 3000] retry intervals).
 *  - getEmail(subjectOrNth)            → string → the whole Subject; RegExp → a pattern over it;
 *                                        number → 0-indexed nth latest email.
 *  - getLinksInEmail(subjectOrNth)     → array of the href values of the anchors in the
 *                                        email HTML.
 *  - listSubjects()                    → the subject of every mail the recipient has right now, read once; throws when Mailpit cannot be read.
 *
 * A link the `account-access` function mails, for a sign-in or for a password recovery, is already the application's callback URL. A spec opens it as received, through `utils/mailedLink`; nothing here builds or rewrites a link.
 *
 * **Rigidity contract**:
 * - NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO
 *   `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect } from '@playwright/test';
import { linksInHtml } from '../../utils/linksInHtml';
import { MailpitStatusError, readMessage, searchMessages } from '../../utils/mailpit';
import type { Page } from '@playwright/test';
import type { MailpitMessage, MailpitMessageSummary } from '../../utils/mailpit';

/**
 * Polling timeout (ms) for expectEmail / getEmail / getLinksInEmail.
 */
const POLL_TIMEOUT = 15_000;

/**
 * Polling intervals (ms).
 */
const POLL_INTERVALS = [1000, 2000, 3000];

/**
 * Test-facing record returned by getEmail. Exposes the canonical Mailpit fields plus the HTML body for downstream parsing.
 */
export interface EmailRecord {
  id: string;
  subject: string;
  from: string;
  to: Array<string>;
  html: string;
  text: string;
  created: string;
}

/**
 * The recipient's messages as Mailpit holds them right now, newest first.
 *
 * @throws Error when Mailpit does not answer the search.
 */
function messagesFor(recipientEmail: string): Promise<Array<MailpitMessageSummary>> {
  return searchMessages(`to:${recipientEmail}`);
}

/** {@link messagesFor} for a poll: a search Mailpit answers with a failure status finds nothing yet, so the poll goes on. */
async function messagesForPoll(recipientEmail: string): Promise<Array<MailpitMessageSummary>> {
  try {
    return await messagesFor(recipientEmail);
  } catch (error) {
    if (error instanceof MailpitStatusError) return [];
    throw error;
  }
}

/**
 * Whether a message's subject is the one asked for: a string is the whole subject, a RegExp is a pattern over it.
 */
function matchSubject(summary: MailpitMessageSummary, subject: string | RegExp): boolean {
  if (subject instanceof RegExp) return subject.test(summary.Subject);
  return summary.Subject === subject;
}

function toEmailRecord(message: MailpitMessage): EmailRecord {
  return {
    id: message.ID,
    subject: message.Subject,
    from: message.From.Address,
    to: message.To.map((t) => t.Address),
    html: message.HTML,
    text: message.Text,
    created: message.Created
  };
}

/**
 * Create an emailBucket fixture bound to a specific recipient address.
 *
 * @param _page Playwright Page (unused — emailBucket talks to Mailpit REST,
 *              not to the browser — but accepted for fixture-factory parity).
 *              `null` from a caller that drives no page.
 * @param recipientEmail The recipient address to filter Mailpit by.
 */
export function createEmailBucket(_page: Page | null, recipientEmail: string) {
  return {
    /**
     * The subject of every mail Mailpit holds for the recipient right now, newest first. Reads once and does not wait.
     *
     * For an assertion about how many mails there are, none included. Such an assertion is sound only once the sender is known to have finished; this method knows nothing about that.
     *
     * @throws Error when Mailpit cannot be read: an unreadable catcher is never taken for an empty one.
     */
    async listSubjects(): Promise<Array<string>> {
      return (await messagesFor(recipientEmail)).map((message) => message.Subject);
    },

    /**
     * Wait until at least one email with a matching subject arrives in the recipient's Mailpit queue. Polls via `expect.poll` with the canonical [1000, 2000, 3000] retry intervals (15s timeout).
     */
    async expectEmail(subject: string | RegExp): Promise<void> {
      await expect
        .poll(
          async () => {
            const emails = await messagesForPoll(recipientEmail);
            return emails.some((e) => matchSubject(e, subject));
          },
          {
            message: `Waiting for email with subject matching ${subject} for ${recipientEmail}`,
            timeout: POLL_TIMEOUT,
            intervals: POLL_INTERVALS
          }
        )
        .toBe(true);
    },

    /**
     * Retrieve a single email by subject match (string / RegExp) OR by 0-indexed nth latest position (number). Polls until the target email exists.
     *
     * Polymorphic-overload dispatch:
     *  - string | RegExp → subject match, a string being the whole subject (returns the newest matching).
     *  - number          → nth latest (Mailpit returns newest-first).
     */
    async getEmail(subjectOrNth: string | RegExp | number): Promise<EmailRecord> {
      let chosen: MailpitMessageSummary | undefined;
      await expect
        .poll(
          async () => {
            const emails = await messagesForPoll(recipientEmail);
            if (typeof subjectOrNth === 'number') {
              chosen = emails[subjectOrNth];
            } else {
              chosen = emails.find((e) => matchSubject(e, subjectOrNth));
            }
            return Boolean(chosen);
          },
          {
            message: `Waiting for email ${
              typeof subjectOrNth === 'number' ? `at nth=${subjectOrNth}` : `with subject matching ${subjectOrNth}`
            } for ${recipientEmail}`,
            timeout: POLL_TIMEOUT,
            intervals: POLL_INTERVALS
          }
        )
        .toBe(true);
      // chosen is guaranteed defined by the poll above.
      const summary = chosen as MailpitMessageSummary;
      return toEmailRecord(await readMessage(summary.ID));
    },

    /**
     * Retrieve all anchor hrefs from a target email's HTML body. Polymorphic dispatch identical to getEmail (string/RegExp → subject match; number → nth latest).
     */
    async getLinksInEmail(subjectOrNth: string | RegExp | number): Promise<Array<string>> {
      const email = await this.getEmail(subjectOrNth);
      return linksInHtml(email.html);
    }
  };
}

export type EmailBucketFixture = ReturnType<typeof createEmailBucket>;
