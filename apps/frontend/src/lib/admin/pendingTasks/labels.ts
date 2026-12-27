import { isKeyOf } from '#lib/admin/utils/isKeyOf.ts';
import type { AcceptEffect, NominationActionOutcome, PendingTask, PendingTaskKind } from '@openvaa/app-shared';
import type { TranslationKey } from '#types/index.ts';
import type { BulkCounts, BulkSkipReason } from './bulkPlan';

/** A message that names the parent's type: one key for a party, one for an alliance. */
type ByParentType = Readonly<{ party: TranslationKey; alliance: TranslationKey }>;

/** A message, or a pair of them for wording that names the parent's type. */
type Label = TranslationKey | ByParentType;

/**
 * Whether a queue row is about an alliance rather than a party: a requested alliance, or a provisional alliance.
 * @param row - The row.
 * @returns `true` for an alliance.
 */
export function isAllianceRow(row: PendingTask): boolean {
  if (row.kind === 'requested-alliance') return true;
  return (row.kind === 'provisional' || row.kind === 'unconfirmed') && row.entity_type === 'alliance';
}

/** The key of a label for a party or for an alliance. */
function pick(label: Label, isAlliance: boolean): TranslationKey {
  if (typeof label === 'string') return label;
  return isAlliance ? label.alliance : label.party;
}

/** The name of each kind of pending task. A provisional parent is named by its type on its row, and with both in the kind filter. */
export const QUEUE_KIND_KEYS: Readonly<Record<PendingTaskKind, TranslationKey>> = {
  'requested-party': 'adminApp.pendingTasks.kinds.requestedParty',
  'requested-alliance': 'adminApp.pendingTasks.kinds.requestedAlliance',
  provisional: 'adminApp.pendingTasks.kinds.provisional.any',
  unconfirmed: 'adminApp.pendingTasks.kinds.unconfirmed',
  'name-change': 'adminApp.pendingTasks.kinds.nameChange'
};

/** The name of a provisional parent's kind on its row. */
const PROVISIONAL_KIND_KEYS: ByParentType = {
  party: 'adminApp.pendingTasks.kinds.provisional.party',
  alliance: 'adminApp.pendingTasks.kinds.provisional.alliance'
};

/** The message of each outcome of one nomination action. */
export const OUTCOME_KEYS: Readonly<Record<NominationActionOutcome, Label>> = {
  done: 'adminApp.pendingTasks.outcomes.done',
  changed: 'adminApp.pendingTasks.outcomes.changed',
  'parent-required': {
    party: 'adminApp.pendingTasks.outcomes.parentRequired.party',
    alliance: 'adminApp.pendingTasks.outcomes.parentRequired.alliance'
  },
  'parent-unconfirmed': 'adminApp.nominations.refusals.parentUnconfirmed',
  forbidden: 'adminApp.pendingTasks.outcomes.forbidden',
  duplicate: {
    party: 'adminApp.pendingTasks.outcomes.duplicate.party',
    alliance: 'adminApp.pendingTasks.outcomes.duplicate.alliance'
  },
  ambiguous: {
    party: 'adminApp.pendingTasks.outcomes.ambiguous.party',
    alliance: 'adminApp.pendingTasks.outcomes.ambiguous.alliance'
  },
  'contestant-limit': 'adminApp.common.contestantLimit',
  'not-found': 'adminApp.pendingTasks.outcomes.notFound',
  failed: 'adminApp.pendingTasks.outcomes.failed'
};

/** What accepting a requested-parent group would do, by the effect the database foresees. */
const ACCEPT_EFFECT_KEYS: Readonly<Record<AcceptEffect['type'], Label>> = {
  link: 'adminApp.pendingTasks.acceptEffect.link',
  create: 'adminApp.pendingTasks.acceptEffect.create',
  ambiguous: {
    party: 'adminApp.pendingTasks.acceptEffect.ambiguous.party',
    alliance: 'adminApp.pendingTasks.acceptEffect.ambiguous.alliance'
  }
};

/** Why a bulk action leaves a selected row out. */
const SKIP_REASON_KEYS: Readonly<Record<BulkSkipReason, Label>> = {
  'needs-choice': {
    party: 'adminApp.pendingTasks.bulk.skipped.needsChoice.party',
    alliance: 'adminApp.pendingTasks.bulk.skipped.needsChoice.alliance'
  },
  'parent-required': {
    party: 'adminApp.pendingTasks.bulk.skipped.parentRequired.party',
    alliance: 'adminApp.pendingTasks.bulk.skipped.parentRequired.alliance'
  },
  'not-applicable': 'adminApp.pendingTasks.bulk.skipped.notApplicable'
};

/**
 * The message key of an action's outcome, or of the failure for a value that is none.
 * @param outcome - The outcome as the action answered it.
 * @param isAlliance - Whether the row is about an alliance rather than a party.
 * @returns The key.
 */
export function outcomeKey(outcome: unknown, isAlliance: boolean): TranslationKey {
  const label =
    typeof outcome === 'string' && isKeyOf(OUTCOME_KEYS, outcome) ? OUTCOME_KEYS[outcome] : OUTCOME_KEYS.failed;
  return pick(label, isAlliance);
}

/**
 * The message key of what accepting a requested-parent group would do.
 * @param type - The effect the database foresees.
 * @param isAlliance - Whether the group requests an alliance rather than a party.
 * @returns The key.
 */
export function acceptEffectKey(type: AcceptEffect['type'], isAlliance: boolean): TranslationKey {
  return pick(ACCEPT_EFFECT_KEYS[type], isAlliance);
}

/**
 * The message key of why a bulk action leaves a row out.
 * @param why - The reason.
 * @param isAlliance - Whether the row is about an alliance rather than a party.
 * @returns The key.
 */
export function skipReasonKey(why: BulkSkipReason, isAlliance: boolean): TranslationKey {
  return pick(SKIP_REASON_KEYS[why], isAlliance);
}

/**
 * The name key of a queue kind, or `undefined` for a kind this page does not know.
 * @param kind - The kind as a row carries it.
 * @returns The key, or `undefined`.
 */
export function queueKindKey(kind: string): TranslationKey | undefined {
  return isKeyOf(QUEUE_KIND_KEYS, kind) ? QUEUE_KIND_KEYS[kind] : undefined;
}

/**
 * The name key of a row's kind, naming a provisional parent's type.
 * @param row - The row.
 * @returns The key.
 */
export function rowKindKey(row: PendingTask): TranslationKey {
  return row.kind === 'provisional' ? pick(PROVISIONAL_KIND_KEYS, isAllianceRow(row)) : QUEUE_KIND_KEYS[row.kind];
}

/** What a bulk action will do, one line per effect, in the order the confirmation lists them. */
export const BULK_COUNT_KEYS: Readonly<Record<keyof BulkCounts, TranslationKey>> = {
  link: 'adminApp.pendingTasks.bulk.counts.link',
  create: 'adminApp.pendingTasks.bulk.counts.create',
  confirm: 'adminApp.pendingTasks.bulk.counts.confirm',
  approve: 'adminApp.pendingTasks.bulk.counts.approve',
  reject: 'adminApp.pendingTasks.bulk.counts.reject',
  deleteParty: 'adminApp.pendingTasks.bulk.counts.delete.party',
  deleteAlliance: 'adminApp.pendingTasks.bulk.counts.delete.alliance'
};
