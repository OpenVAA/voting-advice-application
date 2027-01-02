import type {
  ContestantAdminResults,
  Mailing,
  MailingList,
  MailingTemplates,
  ServedEntityType
} from '@openvaa/app-shared';
import type { ContestantSearch } from './contestants.type';
import type { AdminRefusal, ContestantAdminOutcome } from './outcomes.type';

/** Mails to many contestants of this writer's project. */
export interface MailingAdminWriter {
  /**
   * Create a draft without texts.
   * @param type - The contestants' type.
   * @param group - Whom it goes to.
   * @returns The draft's id, or a refusal.
   */
  createMailing(type: ServedEntityType, group: MailingGroup): Promise<MailingWriteOutcome<{ id: string }>>;
  /**
   * One page of the mailings, the newest first.
   * @param page - The page, from 1.
   */
  listMailings(page: number): Promise<{ type: 'success'; list: MailingList } | { type: 'failure' }>;
  /**
   * One mailing, with its texts, its group and the recipients who were not sent it.
   * @param id - The mailing.
   */
  getMailing(
    id: string
  ): Promise<{ type: 'success'; mailing: MailingDetails } | { type: 'not-found' } | { type: 'failure' }>;
  /**
   * Store a draft's texts.
   * @param id - The mailing.
   * @param templates - The subject and the body by locale.
   * @param expected - The version the texts were written over.
   */
  saveMailing(id: string, templates: MailingTemplates, expected: string): Promise<MailingWriteOutcome>;
  /**
   * Delete a draft.
   * @param id - The mailing.
   */
  deleteMailing(id: string): Promise<MailingWriteOutcome>;
  /**
   * Whom a saved draft would go to now, what keeps it from being sent, and one recipient's copy.
   * @param id - The mailing.
   * @param recipient - The recipient whose copy is shown, by its place among the preview's `people`.
   */
  previewMailing(
    id: string,
    recipient: number
  ): Promise<ContestantAdminOutcome<{ preview: ContestantAdminResults['mailing-preview'] }>>;
  /**
   * Mail one recipient's copy of a saved draft to the caller's own address.
   * @param id - The mailing.
   * @param recipient - The recipient, by its place among the preview's `people`.
   */
  testMailing(id: string, recipient: number): Promise<ContestantAdminOutcome<ContestantAdminResults['mailing-test']>>;
  /**
   * Send a draft to the recipients of its preview. Nothing is sent when the texts, the recipients or how many of them get a complete mail have changed since.
   * @param id - The mailing.
   * @param preview - The `digest`, the version (`updated_at`) and the count of `recipients` of the preview that was confirmed.
   */
  startMailing(
    id: string,
    preview: { digest: string; updated_at: string; recipients: number }
  ): Promise<ContestantAdminOutcome<ContestantAdminResults['mailing-start']>>;
  /**
   * Send no more of a mailing under way.
   * @param id - The mailing.
   */
  stopMailing(id: string): Promise<MailingWriteOutcome>;
  /**
   * Ask for the next run of a mailing under way that stands still.
   * @param id - The mailing.
   */
  continueMailing(id: string): Promise<MailingWriteOutcome>;
}

/** Whom a new mailing goes to: named contestants, or everyone a search of the contestant list finds, counted anew until the mailing is started. */
export type MailingGroup = { ids: ReadonlyArray<string> } | MailingSearch;

/** A search of the contestant list as a mailing's group. The contestants' type is the mailing's own. */
export type MailingSearch = Omit<ContestantSearch, 'entityType'>;

/** The outcome of a write to a mailing. `changed`: its state or its texts are no longer those that the write was made against. */
export type MailingWriteOutcome<TOk extends object = object> =
  ({ type: 'success' } & TOk) | { type: 'changed' } | { type: 'not-found' } | AdminRefusal;

/** One mailing. Its group is how many contestants were named, or the search of the contestant list it goes to. */
export type MailingDetails = Omit<Mailing, 'group'> & { group: { count: number } | MailingSearch };
