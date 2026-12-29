import type { MailingDetails } from '#lib/api/adminWriter.ts';

export type MailingSendProps = {
  /**
   * The draft, with its texts saved.
   */
  mailing: MailingDetails;
  /**
   * Whether the project is suspended or archived, which keeps the draft from being sent. @default false
   */
  inactive?: boolean;
};
