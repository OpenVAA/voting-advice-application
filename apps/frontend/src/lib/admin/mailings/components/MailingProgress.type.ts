import type { MailingDetails } from '#lib/api/adminWriter.ts';

export type MailingProgressProps = {
  /**
   * The mailing, under way or ended.
   */
  mailing: MailingDetails;
  /**
   * Whether the project is suspended or archived, which keeps the mailing from being sent. @default false
   */
  paused?: boolean;
};
