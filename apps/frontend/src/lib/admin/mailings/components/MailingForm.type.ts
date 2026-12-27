import type { Mailing } from '@openvaa/app-shared';
import type { AdminCommands } from '#lib/commands/admin/adminCommands.type.ts';
import type { CommandReply } from '#lib/commands/index.ts';

/** What the last save of a draft answered. */
export type MailingReply = CommandReply<AdminCommands['saveMailing']>;

export type MailingFormProps = {
  /**
   * The draft.
   */
  mailing: Mailing;
  /**
   * What the last save answered.
   */
  form: MailingReply | null;
  /**
   * Where Cancel goes.
   */
  cancelHref: string;
  /**
   * Whether the project is suspended or archived, which keeps the draft from being sent. @default false
   */
  inactive?: boolean;
};
