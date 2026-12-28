import type { Mailing } from '@openvaa/app-shared';

export type MailingProgressProps = {
  /**
   * The mailing, under way or ended.
   */
  mailing: Mailing;
  /**
   * Whether the project is suspended or archived, which keeps the mailing from being sent. @default false
   */
  paused?: boolean;
};
