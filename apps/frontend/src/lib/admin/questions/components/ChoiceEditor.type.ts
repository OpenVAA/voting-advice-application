import type { SvelteHTMLElements } from 'svelte/elements';
import type { ScaleQuestion } from '#lib/admin/questions/choiceScale.ts';
import type { FormChoice, QuestionFormError } from '#lib/admin/questions/questionForm.ts';
import type { ChoiceSharing } from './SharedChoicesDialog.type';

export type ChoiceEditorProps = Omit<SvelteHTMLElements['div'], 'id'> & {
  /**
   * The base of the ids: a choice's label inputs are `{id}-choice-{key}-label-{locale}`, its value `{id}-choice-{key}-value`, and Add choice `{id}-choice-add`. @default $props.id()
   */
  id?: string;
  /**
   * The question type, which decides whether each choice has a value.
   */
  type: 'singleChoiceOrdinal' | 'singleChoiceCategorical' | 'multipleChoiceCategorical' | 'preferenceOrder';
  /**
   * The choices the editor starts with, in display order. Read once on mount: from then on the editor owns the list.
   */
  choices: Array<FormChoice>;
  /**
   * The project's locales, the default locale first, one label input each. A label is required in the default locale.
   */
  locales: ReadonlyArray<string>;
  /**
   * Each locale's language name, by code.
   */
  localeNames: Readonly<Record<string, string>>;
  /**
   * The form's errors; those on `choices` and on a choice's label or value are shown here.
   */
  errors?: ReadonlyArray<QuestionFormError>;
  /**
   * The project's other scale questions, whose choices an ordinal question can take. @default []
   */
  scaleQuestions?: ReadonlyArray<ScaleQuestion>;
  /**
   * Those of `scaleQuestions` with the same choices as this question has stored. While there are any, the choices are locked until `sharing` is said. @default []
   */
  peers?: ReadonlyArray<ScaleQuestion>;
  /**
   * Bindable: whether the edits go to the `peers` too, undefined until the admin has said.
   */
  sharing?: ChoiceSharing;
  /**
   * Called after a change that fires no `input` event, once the page shows it.
   */
  onstructurechange?: () => void;
};
