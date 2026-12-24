import type { MailingSummary } from '@openvaa/app-shared';

/** How far a mailing has come. `total` counts the people it is sent to, without those no language gave a complete text for. */
export type MailingProgress = {
  sent: number;
  /** Tried and not known to be sent. */
  failed: number;
  /** Not tried yet. */
  waiting: number;
  total: number;
  /** The part of `total` that has been tried, from 0 to 1. */
  share: number;
};

/**
 * How far a mailing has come.
 * @param counts - Its recipients by status.
 */
export function mailingProgress({
  sent = 0,
  failed = 0,
  gone = 0,
  unknown = 0,
  waiting = 0,
  sending = 0
}: MailingSummary['counts']): MailingProgress {
  const unsent = failed + gone + unknown;
  const total = sent + unsent + waiting + sending;
  return {
    sent,
    failed: unsent,
    waiting: waiting + sending,
    total,
    share: total === 0 ? 1 : (sent + unsent) / total
  };
}
