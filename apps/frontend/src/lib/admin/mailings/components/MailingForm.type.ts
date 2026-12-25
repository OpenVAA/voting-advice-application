import type { Mailing } from '@openvaa/app-shared';
import type { MailingReply } from '#lib/server/admin/mailingPages.ts';

export type MailingFormProps = {
  /**
   * The draft.
   */
  mailing: Mailing;
  /**
   * What the page's `save` action last answered.
   */
  form: MailingReply | null;
  /**
   * Where Cancel goes.
   */
  cancelHref: string;
};
