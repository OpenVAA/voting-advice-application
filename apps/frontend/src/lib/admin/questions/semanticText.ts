import { CATEGORY_TYPE_KEYS, QUESTION_TYPE_KEYS } from '#lib/admin/questions/labels.ts';
import { joinWords } from '#lib/admin/utils/joinWords.ts';
import { translate } from '#lib/i18n/index.ts';
import type { AdminChoice } from '@openvaa/app-shared';
import type { ScopePart, SemanticChange, WordingField } from '#lib/admin/questions/semanticDiff.ts';
import type { AnswerTotal } from '#lib/api/adminWriter.ts';
import type { t as TranslateMessage } from '#lib/i18n/wrapper.ts';
import type { TranslationKey } from '#types/index.ts';

/**
 * The words of the warning about a change to an answered question, for the Admin App's pages and for the server's answers to a program alike.
 */

const CHANGES = 'adminApp.questions.editor.changes';

const WORDING_KEYS: Readonly<Record<WordingField, TranslationKey>> = {
  name: 'adminApp.questions.editor.changes.questionText',
  info: 'adminApp.questions.editor.changes.infoText'
};

/** The label of each limit of a ranking question, where it differs from the other types'. */
const RANKED_LIMIT_KEYS: Readonly<Record<string, TranslationKey>> = {
  minSelections: 'adminApp.questions.editor.settings.minRanked',
  maxSelections: 'adminApp.questions.editor.settings.maxRanked'
};

const SCOPE_KEYS: Readonly<Record<ScopePart, TranslationKey>> = {
  elections: 'adminApp.questions.editor.changes.scopeElections',
  constituencies: 'adminApp.questions.editor.changes.scopeConstituencies',
  entityTypes: 'adminApp.questions.editor.changes.scopeEntityTypes'
};

/**
 * How many answers candidates and parties have given to a question, or to several that are changed together.
 * @param counts - The counts, or `null` when they could not be read.
 * @param t - The message function.
 * @param questions - How many questions the counts are of. @default 1
 */
export function answerCountsText(counts: AnswerTotal | null, t: typeof TranslateMessage, questions = 1): string {
  if (questions > 1)
    return counts === null
      ? t('adminApp.questions.editor.confirm.sharedCountsUnknown', { questions })
      : t('adminApp.questions.editor.confirm.sharedCounts', {
          questions,
          total: counts.candidates + counts.organizations
        });
  return counts === null
    ? t('adminApp.questions.editor.confirm.countsUnknown')
    : t('adminApp.questions.editor.confirm.counts', { candidates: counts.candidates, parties: counts.organizations });
}

/**
 * How many answers the questions of a category have together.
 * @param counts - The counts, or `null` when they could not be read.
 * @param t - The message function.
 */
export function categoryCountsText(counts: AnswerTotal | null, t: typeof TranslateMessage): string {
  return counts === null
    ? t('adminApp.questions.editor.confirm.categoryCountsUnknown')
    : t('adminApp.questions.editor.confirm.categoryCounts', { total: counts.candidates + counts.organizations });
}

/**
 * A new wording of one of the question's texts, as a sentence.
 * @param field - The text.
 * @param t - The message function.
 */
export function wordingChangeText(field: WordingField, t: typeof TranslateMessage): string {
  return t(WORDING_KEYS[field]);
}

/**
 * One change that alters what stored answers mean, as a sentence.
 * @param change - The change.
 * @param locale - The language of the interface.
 * @param t - The message function.
 */
export function semanticChangeText(change: SemanticChange, locale: string, t: typeof TranslateMessage): string {
  function labelText(label: AdminChoice['label']): string {
    return translate(label, locale).trim();
  }

  switch (change.code) {
    case 'type':
      return t(`${CHANGES}.type`, { from: t(QUESTION_TYPE_KEYS[change.from]), to: t(QUESTION_TYPE_KEYS[change.to]) });
    case 'categoryType':
      return t(`${CHANGES}.categoryType`, {
        from: t(CATEGORY_TYPE_KEYS[change.from]),
        to: t(CATEGORY_TYPE_KEYS[change.to])
      });
    case 'choiceLabel':
      return t(`${CHANGES}.choiceLabel`, {
        position: change.position,
        label: labelText(change.label) || t('adminApp.questions.editor.choices.heading', { position: change.position })
      });
    case 'choiceValue':
      return t(`${CHANGES}.choiceValue`, { position: change.position, from: change.from ?? '', to: change.to ?? '' });
    case 'choiceRemoved':
      return t(`${CHANGES}.choiceRemoved`, {
        label: labelText(change.label) || t('adminApp.questions.editor.choices.id', { id: String(change.id) })
      });
    case 'choiceAdded':
      return t(`${CHANGES}.choiceAdded`, { count: change.count });
    case 'bounds':
      return t(`${CHANGES}.bounds`, {
        limits: joinWords(
          change.keys.map((key) =>
            t(
              (change.type === 'preferenceOrder' && RANKED_LIMIT_KEYS[key]) ||
                (`adminApp.questions.editor.settings.${key}` as TranslationKey)
            )
          ),
          locale
        )
      });
    case 'scope':
      return t(`${CHANGES}.scope`, {
        parts: joinWords(
          change.parts.map((part) => t(SCOPE_KEYS[part])),
          locale
        )
      });
  }
}
