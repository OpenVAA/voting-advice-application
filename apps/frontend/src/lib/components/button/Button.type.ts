import type { Snippet } from 'svelte';
import type { HTMLAttributes } from 'svelte/elements';
import type { IconName } from '#lib/components/icon/index.ts';

export type ButtonProps = ButtonBaseElementProps &
  ButtonDisabledReasonProps & {
    /**
     * A snippet for adding a badge to the button.
     */
    badge?: Snippet;
    /**
     * The required text of the button. If `variant` is `icon`, the text will be used as the `aria-label` and `title` for the button. You can override both by providing them as attributes, e.g. `aria-label="Another text"`.
     */
    text: string;
    /**
     * Plain text shown after `text`, in normal weight and the secondary colour, e.g. how long until the button can be pressed. It is part of the button's name. Not shown for the `icon` and `floating-icon` variants.
     */
    suffix?: string;
    /**
     * Attributes of the element that holds `suffix`, e.g. an `id` that describes the button and a `data-testid`.
     */
    suffixProps?: HTMLAttributes<HTMLSpanElement>;
    /**
     * The name of the icon to use in the button or `null` if no icon should be used. @default 'next' if `variant='main'`, otherwise `null`
     */
    icon?: IconName | null;
    /**
     * The color of the button or text. @default 'primary'
     */
    color?: Color | null;
    /**
     * Whether the button is disabled. This can also be used with buttons rendered as `<a>` elements.
     */
    disabled?: boolean | null;
    /**
     * Where the tooltip of a `disabledReason` stands: centred over the button, or with its end at the button's end, for a button at the end of the page, where a centred one would widen the page.
     * @default 'center'
     */
    tooltipAlign?: 'center' | 'end';
    /**
     * Called when the button is pressed while it is disabled with a `disabledReasonId` or a `disabledReason`, e.g. to move focus to the field that needs attention.
     */
    onDisabledPress?: ((e: MouseEvent) => void) | null;
    /**
     * Type of the button, which defines it's appearance. @default 'normal'
     */
    variant?: 'main' | 'prominent' | 'icon' | 'normal' | 'responsive-icon' | 'secondary' | 'floating-icon' | null;
    /**
     * Makes the `icon` variant as wide as it is high, for a button that stands flush in a field or a row. @default false
     */
    tight?: boolean;
    /**
     * Position of the icon in the button. Only relevant if `icon` is not `null` and `variant` is not `icon` or `floating-icon`. `top` is not supported by `main`, `prominent` and `responsive-icon`. @default 'end' for the icons `next`, `skip` and `skipNext`, otherwise 'start'
     */
    iconPos?: 'start' | 'end' | 'top';
    /**
     * Set to `true` to show a loading spinner instead of the possible icon and disable the button. @default false
     */
    loading?: boolean;
    /**
     * The text shown when `loading` is `true`. @default t('common.loading')
     */
    loadingText?: string;
  };

/**
 * The reason a disabled button gives, as the id of a visible sentence or as the sentence itself, but not both.
 */
type ButtonDisabledReasonProps =
  | {
      /**
       * The id of the visible sentence that says why the button is disabled. While the button is `disabled`, not `loading`, and given this, it stays in the Tab order: it is rendered as a `<button>` marked `aria-disabled="true"` instead of natively disabled, is described by the sentence, and a press of it, by any means, neither calls `onclick`, submits a form nor follows `href`, but calls `onDisabledPress`.
       */
      disabledReasonId?: string | null;
      disabledReason?: never;
    }
  | {
      /**
       * The sentence that says why the button is disabled, shown as its tooltip on hover and keyboard focus, not on touch, and describing it through a hidden copy. It behaves as `disabledReasonId` does.
       */
      disabledReason?: string | null;
      disabledReasonId?: never;
    };

/**
 * Base element properties for Button. Uses a single type instead of a union of `SvelteHTMLElements['a'] | SvelteHTMLElements['button']` to avoid "union too complex" TypeScript errors when consumers spread `Partial<ButtonProps>` as restProps.
 * The component renders as `<a>` or `<button>` dynamically based on `href`.
 */
type ButtonBaseElementProps = HTMLAttributes<HTMLElement> & {
  /** If provided, the button renders as an `<a>` element. */
  href?: string | null;
  /** The type attribute for the button element. */
  type?: 'button' | 'submit' | 'reset' | string | null;
  /** Anchor-specific: target window/frame. */
  target?: string | null;
  /** Anchor-specific: relationship to linked resource. */
  rel?: string | null;
  /** Anchor-specific: download filename. */
  download?: unknown;
  /** Button-specific: the id of the form the button submits when it stands outside that form. */
  form?: string | null;
  /** Button-specific: the name of the field a submit button adds to its form's data when it is pressed. */
  name?: string | null;
  /** Button-specific: the value of the field `name` names. */
  value?: string | null;
  /** Button-specific: form action URL. */
  formaction?: string | null;
  /** Button-specific: skip form validation. */
  formnovalidate?: boolean | null;
  /** Click handler. */
  onclick?: ((e: MouseEvent) => void) | null;
};
