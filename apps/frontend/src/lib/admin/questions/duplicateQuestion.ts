import { catalogMessageIn } from '#lib/i18n/index.ts';
import type { AdminQuestionEditorRow, AdminQuestionFields } from '@openvaa/app-shared';

/** The keys of `custom_data` whose files belong to the one question they were uploaded for. */
const MEDIA_KEYS = ['video', 'hero'] as const;

/**
 * The columns of a duplicate of a question: all that its editor sets, its name marked as a duplicate in each language it is written in. The files of its media are not duplicated, since they are removed with the question they belong to.
 * @param question - The question.
 * @returns The columns, without an order key.
 */
export function duplicatedQuestionFields(question: AdminQuestionEditorRow): AdminQuestionFields {
  const { name, short_name, info, type, category_id, choices, election_ids, constituency_ids, entity_type } = question;
  const { allow_open, required, custom_data } = question;
  return {
    name:
      name &&
      Object.fromEntries(
        Object.entries(name).map(([locale, text]) => [
          locale,
          text?.trim() ? catalogMessageIn('adminApp.questions.duplicate.name', { name: text }, locale) : text
        ])
      ),
    short_name,
    info,
    type,
    category_id,
    choices,
    election_ids,
    constituency_ids,
    entity_type,
    allow_open,
    required,
    custom_data:
      custom_data &&
      Object.fromEntries(Object.entries(custom_data).filter(([key]) => !MEDIA_KEYS.some((media) => media === key)))
  };
}

/** Whether a question has media that a duplicate of it leaves out. */
export function hasOwnMedia({ custom_data }: Pick<AdminQuestionEditorRow, 'custom_data'>): boolean {
  return MEDIA_KEYS.some((key) => custom_data?.[key] !== undefined);
}
