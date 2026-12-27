import type { Mailing } from '@openvaa/app-shared';

export type MailingSendProps = {
  /**
   * The draft, with its texts saved.
   */
  mailing: Mailing;
  /**
   * Whether the project is suspended or archived, which keeps the draft from being sent. @default false
   */
  inactive?: boolean;
};
