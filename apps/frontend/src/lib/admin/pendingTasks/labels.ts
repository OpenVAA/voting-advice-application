import type { AcceptEffect, NominationActionOutcome, PendingTaskKind } from '@openvaa/app-shared';
import type { TranslationKey } from '#types/index.ts';
import type { BulkCounts, BulkSkipReason } from './bulkPlan';

/** The name of each kind of pending task. */
export const QUEUE_KIND_KEYS: Readonly<Record<PendingTaskKind, TranslationKey>> = {
  'requested-party': 'adminApp.pendingTasks.kinds.requestedParty',
  'requested-alliance': 'adminApp.pendingTasks.kinds.requestedAlliance',
  provisional: 'adminApp.pendingTasks.kinds.provisional',
  unconfirmed: 'adminApp.pendingTasks.kinds.unconfirmed',
  'name-change': 'adminApp.pendingTasks.kinds.nameChange'
};

/** The message of each outcome of one nomination action. */
export const OUTCOME_KEYS: Readonly<Record<NominationActionOutcome, TranslationKey>> = {
  done: 'adminApp.pendingTasks.outcomes.done',
  changed: 'adminApp.pendingTasks.outcomes.changed',
  'parent-required': 'adminApp.pendingTasks.outcomes.parentRequired',
  forbidden: 'adminApp.pendingTasks.outcomes.forbidden',
  duplicate: 'adminApp.pendingTasks.outcomes.duplicate',
  ambiguous: 'adminApp.pendingTasks.outcomes.ambiguous',
  'not-found': 'adminApp.pendingTasks.outcomes.notFound',
  failed: 'adminApp.pendingTasks.outcomes.failed'
};

/** What accepting a requested-parent group would do, by the effect the database foresees. */
export const ACCEPT_EFFECT_KEYS: Readonly<Record<AcceptEffect['type'], TranslationKey>> = {
  link: 'adminApp.pendingTasks.acceptEffect.link',
  create: 'adminApp.pendingTasks.acceptEffect.create',
  ambiguous: 'adminApp.pendingTasks.acceptEffect.ambiguous'
};

/**
 * The message key of an action's outcome, or of the failure for a value that is none.
 * @param outcome - The outcome as the action answered it.
 * @returns The key.
 */
export function outcomeKey(outcome: unknown): TranslationKey {
  return typeof outcome === 'string' && isKeyOf(OUTCOME_KEYS, outcome) ? OUTCOME_KEYS[outcome] : OUTCOME_KEYS.failed;
}

/**
 * The name key of a queue kind, or `undefined` for a kind this page does not know.
 * @param kind - The kind as a row carries it.
 * @returns The key, or `undefined`.
 */
export function queueKindKey(kind: string): TranslationKey | undefined {
  return isKeyOf(QUEUE_KIND_KEYS, kind) ? QUEUE_KIND_KEYS[kind] : undefined;
}

/** Whether `key` is an own key of `record`, so a name every object inherits is none. */
function isKeyOf<TRecord extends object>(record: TRecord, key: string): key is Extract<keyof TRecord, string> {
  return Object.hasOwn(record, key);
}

/** Why a bulk action leaves a selected row out. */
export const SKIP_REASON_KEYS: Readonly<Record<BulkSkipReason, TranslationKey>> = {
  'needs-choice': 'adminApp.pendingTasks.bulk.skipped.needsChoice',
  'parent-required': 'adminApp.pendingTasks.bulk.skipped.parentRequired',
  'not-applicable': 'adminApp.pendingTasks.bulk.skipped.notApplicable'
};

/** What a bulk action will do, one line per effect, in the order the confirmation lists them. */
export const BULK_COUNT_KEYS: Readonly<Record<keyof BulkCounts, TranslationKey>> = {
  link: 'adminApp.pendingTasks.bulk.counts.link',
  create: 'adminApp.pendingTasks.bulk.counts.create',
  confirm: 'adminApp.pendingTasks.bulk.counts.confirm',
  approve: 'adminApp.pendingTasks.bulk.counts.approve',
  reject: 'adminApp.pendingTasks.bulk.counts.reject',
  delete: 'adminApp.pendingTasks.bulk.counts.delete'
};
