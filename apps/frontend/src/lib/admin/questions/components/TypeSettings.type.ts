import type { SvelteHTMLElements } from 'svelte/elements';
import type { QuestionFormError, QuestionType } from '#lib/admin/questions/questionForm.ts';

export type TypeSettingsProps = SvelteHTMLElements['div'] & {
  /**
   * The question type whose settings are shown.
   */
  type: QuestionType;
  /**
   * The initial value of each setting, by its `custom_data` key: a text for a number, a boolean for a checkbox. Read once on mount.
   */
  settings: Record<string, string | boolean>;
  /**
   * The form's errors; those on a setting, `settings:<key>`, are shown on its field.
   */
  errors?: ReadonlyArray<QuestionFormError>;
  /**
   * How many choices the question has now, the most a ranking limit may be.
   */
  choiceCount: number;
  /**
   * Set when a ranking question with answers and no stored limits has more choices than were stored: the stored count, which the note offers as Most ranked. `null` shows no note.
   */
  rankingNote?: { storedChoiceCount: number } | null;
};
