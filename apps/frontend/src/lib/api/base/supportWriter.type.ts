import type { SupportTicketCategory, SupportTicketContext } from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';

/**
 * The `SupportWriter` interface defines the API call for filing a support ticket.
 */
export interface SupportWriter {
  /**
   * File one ticket in the writer's project.
   * @param input - The ticket.
   * @returns The outcome; never throws.
   */
  fileTicket: (input: FileTicketInput) => Promise<FileTicketOutcome>;
}

/**
 * What filing a ticket resolves to: `filed` with the reference the reporter is shown; `throttled` when the caller or the project is past its limit; `archived` when the project is archived or unknown; `invalid` for an argument or context the backend refused; `timeout` when the call was aborted at its deadline; `failure` otherwise.
 */
export type FileTicketOutcome =
  | { type: 'filed'; reference: string }
  | { type: 'throttled' }
  | { type: 'archived' }
  | { type: 'invalid' }
  | { type: 'timeout' }
  | { type: 'failure' };

/** One ticket as the support form files it. */
export interface FileTicketInput {
  /** The token of this request: a retry with the same token files at most one ticket. */
  clientToken: string;
  category: SupportTicketCategory;
  message: string;
  /** The address the reporter typed for a reply; absent for none. */
  replyEmail?: string;
  /** The entity the ticket is about; it is kept only for its own editor. */
  entity?: { type: EntityType; id: string };
  context: SupportTicketContext;
  /** The value of the form's hidden trap field. */
  trap: string;
  /** The milliseconds since the draft was begun. */
  fillMs: number;
  /** The milliseconds after which the call is aborted. */
  timeoutMs: number;
}
