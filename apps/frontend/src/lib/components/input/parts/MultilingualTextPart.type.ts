import type { HTMLAttributes } from 'svelte/elements';

/**
 * Props for the `MultilingualTextPart` component — the per-locale field stack rendered by `Input` for its `text-multilingual` and `textarea-multilingual` kinds.
 *
 * The part renders the fields and reports edits; it owns no value. The label above the stack, the translation-visibility toggle, the info text and the error message all stay with `Input`, which is why this contract carries neither of them.
 */
export type MultilingualTextPartProps = {
  /**
   * The id of the owning `Input`. Per-locale field ids are derived from it, and the group label it renders is referenced as `{id}-label` by every field's `aria-labelledby`.
   */
  id: string;
  /**
   * Which multilingual kind to render: a single-line input per locale, or a textarea per locale.
   */
  type: 'text-multilingual' | 'textarea-multilingual';
  /**
   * The current value. A `LocalizedString` in practice; typed loosely because `Input`'s own `value` is the union across every kind and is narrowed by the branch that renders this part. @default undefined
   */
  value?: unknown;
  /**
   * The placeholder shown in every locale's field. @default undefined
   */
  placeholder?: string | null;
  /**
   * Whether the fields are disabled. @default false
   */
  disabled?: boolean;
  /**
   * Whether every supported locale's field is rendered. When `false` only the displayed locale and the `requiredLocale` render; the per-locale language labels are held at zero opacity while a single field is on screen. @default false
   */
  isTranslationsVisible?: boolean;
  /**
   * The locale whose field is the required one: it is rendered even while the translations are hidden, placed directly after the displayed locale's field, and marked `aria-required`. `Input` passes it only for a `required` input whose `requiredLocale` is a supported locale. @default undefined
   */
  requiredLocale?: string;
  /**
   * The ids of the elements that describe the input — the info line and the inline error `Input` renders, and any the caller passed — set as every field's `aria-describedby`. @default undefined
   */
  describedBy?: string;
  /**
   * The id of the translation info `Input` renders, set as the displayed locale's field's `aria-describedby` after `describedBy`. `Input` gives it only while the translations are hidden, so that the info is read with that one field and not again with every field. @default undefined
   */
  translationInfoId?: string;
  /**
   * Whether `Input` is showing an error, which marks every field `aria-invalid`. @default false
   */
  invalid?: boolean;
  /**
   * The text typed into each locale's field since `Input` last reported it. A locale's entry, when present, is shown in place of its entry in `value`. @default undefined
   */
  pendingText?: Partial<LocalizedString>;
  /**
   * Any remaining attributes the caller passed to `Input`, spread onto every locale's field. @default {}
   */
  restProps?: HTMLAttributes<HTMLElement>;
  /**
   * Event handler triggered when a locale's field changes.
   * @param event - The originating change event.
   * @param locale - The locale whose field changed.
   */
  onChange?: (event: { currentTarget: HTMLInputElement | HTMLTextAreaElement }, locale: string) => void;
  /**
   * Event handler triggered on every edit of a locale's field. It replaces an `oninput` among `restProps`, which `Input` calls itself.
   * @param event - The originating input event.
   * @param locale - The locale whose field was edited.
   */
  onInput?: (event: Event & { currentTarget: HTMLInputElement | HTMLTextAreaElement }, locale: string) => void;
};
