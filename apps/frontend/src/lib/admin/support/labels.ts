import { isKeyOf } from '#lib/admin/utils/isKeyOf.ts';
import { CONTEXT_KEYS } from '#lib/support/labels.ts';
import type { SupportTicketNotifyState } from '@openvaa/app-shared';
import type { TranslationKey } from '#types/index.ts';
import type { SupportStatusFilter } from './listQuery';

/** The name of each status the Support page filters by, and of each ticket's status. */
export const STATUS_KEYS: Readonly<Record<SupportStatusFilter, TranslationKey>> = {
  open: 'adminApp.support.status.open',
  resolved: 'adminApp.support.status.resolved',
  spam: 'adminApp.support.status.spam',
  all: 'adminApp.support.status.all'
};

/** The sentence of each notification state; a ticket with none waits for its notification. */
export const NOTIFY_STATE_KEYS: Readonly<Record<SupportTicketNotifyState | 'pending', TranslationKey>> = {
  pending: 'adminApp.support.notify.pending',
  sending: 'adminApp.support.notify.sending',
  sent: 'adminApp.support.notify.sent',
  'no-recipient': 'adminApp.support.notify.noRecipient',
  deferred: 'adminApp.support.notify.deferred',
  failed: 'adminApp.support.notify.failed'
};

/**
 * The sentence of a ticket's notification state.
 * @param state - The state as the queue answered it; `null` before any notification was tried.
 * @returns The key of the state's sentence, the pending one for `null`.
 */
export function notifyStateKey(state: SupportTicketNotifyState | null): TranslationKey {
  return NOTIFY_STATE_KEYS[state ?? 'pending'];
}

/**
 * The label of a key of a ticket's context, the support form's own label for it.
 * @param key - The context key, as stored: `route_id`, `client_errors` and the like.
 * @returns The key of its label, or undefined for a key the vocabulary does not have.
 */
export function contextKeyLabel(key: string): TranslationKey | undefined {
  return isKeyOf(CONTEXT_KEYS, key) ? CONTEXT_KEYS[key] : undefined;
}
