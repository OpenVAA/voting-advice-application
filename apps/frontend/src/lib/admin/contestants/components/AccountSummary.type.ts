import type { ContestantAccountDetail } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { SubmitFunction } from '$app/forms';

export type AccountSummaryProps = SvelteHTMLElements['section'] & {
  /** The account. */
  account: ContestantAccountDetail;
  /** The contestant's name, which the confirmations name. */
  contestantName: string;
  /** The full identifier, once revealed. */
  revealed?: string | null;
  /** The enhance callback of every form of the account. */
  submit: SubmitFunction;
};
