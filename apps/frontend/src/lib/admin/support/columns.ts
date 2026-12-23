import type { TranslationKey } from '#types/index.ts';

/**
 * The columns of the support queue.
 *
 * - `reference`: the ticket's reference, the one the sender was told, as the row's header.
 * - `category`: what the sender said the ticket is about.
 * - `created`: when the ticket was filed.
 * - `status`: open, resolved or spam.
 * - `notification`: what became of the email to the administrators who asked to be told and the explicit contact.
 * - `details`: the message, the reply address and the details sent with it, behind a disclosure.
 */
export type SupportColumnId = 'reference' | 'category' | 'created' | 'status' | 'notification' | 'details';

/** One column of the queue, by id and header. */
export interface SupportColumn {
  id: SupportColumnId;
  /** The column header. */
  label: TranslationKey;
}

/** The columns of the support queue, in their order. */
export const SUPPORT_COLUMNS: ReadonlyArray<SupportColumn> = [
  { id: 'reference', label: 'adminApp.support.columns.reference' },
  { id: 'category', label: 'adminApp.support.columns.category' },
  { id: 'created', label: 'adminApp.support.columns.created' },
  { id: 'status', label: 'adminApp.support.columns.status' },
  { id: 'notification', label: 'adminApp.support.columns.notification' },
  { id: 'details', label: 'adminApp.support.columns.details' }
];
