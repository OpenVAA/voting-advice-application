import type { RankingRangeLabels } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type { AnyChoice, Image } from '@openvaa/data';
import type { Snippet } from 'svelte';
import type { HTMLAttributes, HTMLInputAttributes } from 'svelte/elements';
import type { ImageEdits, ImageTools } from './imageEditor/imageEdits';

export type InputProps =
  | ({
      type: 'text';
    } & HideableLabelProps &
      InputPropsBase<string>)
  | ({
      type: 'url';
      /**
       * Whether the input judges an entry when it is committed. While `true`, one that is not a URL shows the input's own error and leaves the value as it was, and a usable one is stored without its spaces. Set it to `false` where the caller judges the entry itself, for example when the form is submitted: every entry is then stored as typed. @default true
       */
      validate?: boolean;
    } & HideableLabelProps &
      InputPropsBase<string>)
  | ({
      type: 'email';
      /**
       * Whether the input judges an entry when it is committed. While `true`, one that is not an address shows the input's own error and leaves the value as it was, and a usable one is stored without its spaces. Set it to `false` where the caller judges the entry itself, for example when the form is submitted: every entry is then stored as typed. @default true
       */
      validate?: boolean;
    } & HideableLabelProps &
      InputPropsBase<string>)
  | ({
      type: 'password';
      /**
       * A rule string for browsers that suggest passwords, e.g. `'minlength: 8; required: digit;'`. It reaches the control with the other attributes of the HTML element. It is outside the HTML standard, and some browsers read it. @default undefined
       */
      passwordrules?: string;
    } & (
      | (HideableLabelProps & { joinedSide?: undefined })
      | {
          hideLabel: true;
          /**
           * The side on which the field touches another password field, with square corners and one line between the two. Only with `hideLabel`. @default undefined
           */
          joinedSide?: 'above' | 'below';
        }
    ) &
      InputPropsBase<string>)
  | ({
      type: 'text-multilingual';
    } & InputPropsBase<LocalizedString>)
  | ({
      type: 'textarea';
    } & InputPropsBase<string>)
  | ({
      type: 'textarea-multilingual';
    } & InputPropsBase<LocalizedString>)
  | ({
      type: 'multiple-text';
    } & InputPropsBase<Array<string>>)
  | ({
      type: 'multiple-text-multilingual';
    } & InputPropsBase<Array<LocalizedString>>)
  | ({
      type: 'number';
    } & InputPropsBase<number>)
  | ({
      type: 'date';
    } & InputPropsBase<string>)
  | ({
      type: 'color';
    } & InputPropsBase<string>)
  | ({
      type: 'boolean';
    } & InputPropsBase<boolean>)
  | ({
      type: 'image';
    } & InputPropsBase<Image>)
  | ({
      type: 'select';
    } & InputPropsBase<Id, 'select'>)
  | ({
      type: 'select-multiple';
    } & InputPropsBase<Array<Id>, 'select'>)
  | ({
      type: 'ranking';
      /**
       * Whether the sentence stating how many choices to rank is drawn in the warning colour while the number ranked is outside the bounds. @default false
       */
      warnUnmetConstraint?: boolean;
      /**
       * The labels of the two ends of the ranking, already localized, passed to the ranking input. @default undefined
       */
      rangeLabels?: RankingRangeLabels;
    } & InputPropsBase<Array<Id>, 'select'>);

/**
 * What the single-line text kinds take besides the shared properties.
 */
type HideableLabelProps = {
  /**
   * Whether the input shows its label only as the placeholder, which is gone once something is typed. The label still names the input to screen readers. Use it only where the function of the input is clear from the context, such as signing in. @default false
   */
  hideLabel?: boolean;
};

/**
 * Any allowed `type` property in `InputProps`.
 */
export type InputType = InputProps['type'];

/**
 * @typeParam TValue - The type of value associated with the input.
 * @typeParam TElement - The element the kind renders. Only `'select'` changes the type: it admits `options`. The attributes are `HTMLAttributes<HTMLElement>` for every kind, because `SvelteHTMLElements[TElement]` makes the `InputProps` union too complex for TypeScript.
 */
export type InputPropsBase<TValue, TElement extends string = 'input'> = Omit<
  HTMLAttributes<HTMLElement>,
  'disabled' | 'id' | 'label' | 'value'
> & {
  /**
   * The label shown above the input, or above the group of inputs if `multilingual`.
   */
  label: string;
  /**
   * Any additional props to be passed to the container element of the input. @default {}
   */
  containerProps?: HTMLAttributes<HTMLDivElement>;
  /**
   * The id of the input. If not provided, a unique id will be generated.
   */
  id?: string;
  /**
   * Additional info displayed below the input.
   */
  info?: string;
  /**
   * Works the same way as a normal `input`'s `disabled` attribute.
   */
  disabled?: boolean;
  /**
   * If `locked` the input will be disabled and a lock icon follows the label.
   */
  locked?: boolean;
  /**
   * The `autocomplete` token of the control, for an input that collects a value the browser can fill in, such as the user's own name. It reaches the control with the other attributes of the HTML element. @default undefined
   */
  autocomplete?: HTMLInputAttributes['autocomplete'];
  /**
   * The most characters the control takes. It reaches the control with the other attributes of the HTML element. @default undefined
   */
  maxlength?: HTMLInputAttributes['maxlength'];
  /**
   * Whether the control's text can be read and selected but not edited. It reaches the control with the other attributes of the HTML element. @default undefined
   */
  readonly?: HTMLInputAttributes['readonly'];
  /**
   * The name the control is submitted under in a form. It reaches the control with the other attributes of the HTML element. @default undefined
   */
  name?: HTMLInputAttributes['name'];
  /**
   * Whether the browser may correct what is typed into the control, as Safari does. It reaches the control with the other attributes of the HTML element. @default undefined
   */
  autocorrect?: HTMLInputAttributes['autocorrect'];
  /**
   * If `true`, a badge follows the label while the value is empty, or stands inside the field with `hideLabel`, and the control of a kind that renders one control is marked `aria-required`. @default false
   */
  required?: boolean;
  /**
   * The locale whose entry must not be blank, for the multilingual text kinds. On a `required` input, `required` is then judged on that entry instead of on the whole value, that locale's field is shown even while the translations are hidden, and the required language is named in the info line. A locale that is not a supported one is ignored. @default undefined
   */
  requiredLocale?: TValue extends LocalizedString ? string : never;
  /**
   * Bindable: the value of the input. For the `color` kind, a hex colour; the kind emits lowercase `#rrggbb`, or `undefined` for no colour.
   */
  value?: TValue | null;
  /**
   * Bindable: the message shown as the input's inline error. A caller sets it to put the input in error, and the input sets it itself when it refuses an entry, such as an address that is not one. Cleared when the user edits the input.
   */
  error?: string;
  /**
   * When the text kinds take an entry in. With `'change'`, when it is committed. With `'input'`, a single-line kind (`text`, `url`, `email`) takes it on every keystroke: the value is set to the text as typed and `onChange` is called, without the judgement a commit makes, which still runs when the entry is committed. A textarea kind (`textarea`, `textarea-multilingual`) with `'input'` reports the text once typing has paused for `TEXTAREA_COMMIT_DELAY_MS`, at once when the field is committed, and before the input is destroyed. Such a report goes to the `onChange` given when the text was typed, so a handler that depends on route state must bind its target in the function it passes. Other kinds ignore it. @default 'change'
   */
  commitOn?: 'change' | 'input';
  /**
   * The test id of the inline error. @default 'input-error'
   */
  errorTestId?: string;
  /**
   * A word naming why the input is in error, written on the inline error as `data-reason`. Nothing is written without one.
   */
  errorReason?: string;
  /**
   * Set to `true` if using the component on a dark (`base-300`) background. @default false
   */
  onShadedBg?: boolean;
  /**
   * Event handler triggered when the value changes.
   * NB. The type of `value` is `TValue` but TS will not let us define it here.
   * @param value - The new value of the input. In case of an `image`, it will be a `ImageWithFile` object with a `file` property.
   */
  onChange?: (value: unknown) => void;
  /**
   * The options to show for a `select` or `select-multiple` input, or the choices to rank for a `ranking` input.
   */
  options?: TElement extends 'select' ? Array<AnyChoice> : never;
  /**
   * If `true`, enables ordering of the values of a `select-multiple` input. @default false
   */
  ordered?: TValue extends Array<unknown> ? boolean : never;
  /**
   * The minimum number of rows for a `multiple-text` input. When `> 1`, that many rows are rendered initially and per-row removal is prevented below this floor. For a `ranking` input, the fewest choices to rank, passed to the ranking input as `minSelections`. @default 1
   */
  minItems?: TValue extends Array<unknown> ? number : never;
  /**
   * The least value a `number` input takes. The info line states it, and an entry below it is refused with an error.
   */
  min?: TValue extends number ? number : never;
  /**
   * The greatest value a `number` input takes. The info line states it, and an entry above it is refused with an error.
   */
  max?: TValue extends number ? number : never;
  /**
   * The maximum number of rows for a `multiple-text` input. When set, the Add button is disabled once the row count reaches this ceiling. For a `select-multiple` input, the most options to select: once they are, a sentence saying so takes the combobox's place. The info line states a limit below the number of options. For a `ranking` input, the most choices to rank, passed to the ranking input as `maxSelections`.
   */
  maxItems?: TValue extends Array<unknown> ? number : never;
  /**
   * The maximum file size for `image` inputs. @default 20 * 1024**2 (20MB)
   */
  maxFilesize?: TValue extends Image ? number : never;
  /**
   * A control for the `image` kind's row, rendered after the button that opens the file dialog, as that button's sibling. The caller decides when it is shown. @default undefined
   */
  imageAction?: TValue extends Image ? Snippet : never;
  /**
   * The tools the `image` kind offers for its image: a button that turns it a quarter to the left at a press, and one that opens a dialog where it is cropped and, with `crop-background`, freed of its background colour, which suits a logo. An edited image is reported by `onChange` as a chosen file is. Without it, there are none. @default undefined
   */
  imageTools?: TValue extends Image ? ImageTools : never;
  /**
   * Called after `onChange` when an image edited with one of the `image` kind's tools is taken in, with what was done to it. Not called when every edit is taken back. @default undefined
   */
  onImageEdited?: TValue extends Image ? (edits: ImageEdits) => void : never;
  /**
   * A control at the end of each selected row of a `select-multiple` input, before the row's own buttons, given the row's option. @default undefined
   */
  optionAction?: TValue extends Array<unknown> ? Snippet<[option: AnyChoice]> : never;
  /**
   * The file types the `image` kind's file dialog offers, as the `accept` attribute of its file input. @default 'image/jpeg, image/png, image/gif'
   */
  accept?: TValue extends Image ? string : never;
  /**
   * How the `image` kind's preview fits its square: `cover` crops the image to fill it, `contain` shows the whole image. @default 'cover'
   */
  imageFit?: TValue extends Image ? 'cover' | 'contain' : never;
  /**
   * The id of the form the `image` kind's file input belongs to, for a file posted with a form the input is not inside. With `name`, the chosen file is posted as that form's field. @default undefined
   */
  form?: TValue extends Image ? string : never;
  /**
   * The sentence on the `image` kind's size limit in its info line, for a limit that the default sentence cannot state, such as one per file type. @default t('components.input.imageInfo', { maxFilesize })
   */
  imageInfo?: TValue extends Image ? string : never;
  /**
   * Additional info displayed below the input for multilingual input together with possible `info`. @default t('components.input.multilingualInfo')
   */
  multilingualInfo?: TValue extends LocalizedString | Array<LocalizedString> ? string : never;
};
