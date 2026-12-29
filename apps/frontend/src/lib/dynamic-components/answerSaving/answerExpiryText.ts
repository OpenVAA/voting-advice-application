import type { AnswerExpiry } from '@openvaa/app-shared';
import type { AppContext } from '#lib/contexts/app/index.ts';
import type { TranslationKey } from '#types/generated/translationKey.ts';

/**
 * The sentence that says when saved answers expire, or an empty string when `keys` has none for it.
 * @param keys - The message of each kind of expiry. The one for `onDate` takes `expiryDate`, and the one for `afterDays` takes `days`.
 */
export function answerExpiryText(
  t: AppContext['t'],
  expiry: AnswerExpiry,
  keys: Record<AnswerExpiry['type'], TranslationKey | undefined>
): string {
  const key = keys[expiry.type];
  if (!key) return '';
  switch (expiry.type) {
    case 'onDate':
      return t(key, { expiryDate: expiry.date });
    case 'afterDays':
      return t(key, { days: expiry.days });
    case 'never':
      return t(key);
  }
}

/**
 * The messages of the page and the popup that ask whether to save the answers. They say nothing of answers that never expire.
 */
export const ANSWER_EXPIRY_KEYS = {
  onDate: 'components.answerSaving.expiry.onDate',
  afterDays: 'components.answerSaving.expiry.afterDays',
  never: undefined
} as const satisfies Record<AnswerExpiry['type'], TranslationKey | undefined>;
