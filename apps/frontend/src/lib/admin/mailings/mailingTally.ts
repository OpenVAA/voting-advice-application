import type { MailingSummary } from '@openvaa/app-shared';

/** How far a mailing has come. `total` counts the people it is sent to, without those no language gave a complete text for. */
export type MailingTally = {
  sent: number;
  /** Not sent, or not known to be sent: failed, gone, unknown and incomplete. */
  unsent: number;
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
export function mailingTally({
  sent = 0,
  failed = 0,
  gone = 0,
  unknown = 0,
  incomplete = 0,
  waiting = 0,
  sending = 0
}: MailingSummary['counts']): MailingTally {
  const missed = failed + gone + unknown;
  const total = sent + missed + waiting + sending;
  return {
    sent,
    unsent: missed + incomplete,
    waiting: waiting + sending,
    total,
    share: total === 0 ? 1 : (sent + missed) / total
  };
}
