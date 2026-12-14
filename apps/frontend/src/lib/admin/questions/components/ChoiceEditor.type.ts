import type { SvelteHTMLElements } from 'svelte/elements';
import type { FormChoice, QuestionFormError } from '#lib/admin/questions/questionForm.ts';

export type ChoiceEditorProps = Omit<SvelteHTMLElements['fieldset'], 'id'> & {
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
   * The project's locales, the default locale first, one label input each.
   */
  locales: ReadonlyArray<string>;
  /**
   * Each locale's language name, by code.
   */
  localeNames: Readonly<Record<string, string>>;
  /**
   * The locale each label is required in.
   */
  defaultLocale: string;
  /**
   * The form's errors; those on `choices` and on a choice's label or value are shown here.
   */
  errors?: ReadonlyArray<QuestionFormError>;
  /**
   * A sentence naming the languages a choice's label is missing in, by the choice's form-local key, shown after that choice's label.
   */
  missingLines?: Readonly<Record<string, string>>;
  /**
   * Called after a choice is added, removed or moved and the page shows it, since such a change fires no `input` event.
   */
  onstructurechange?: () => void;
};
