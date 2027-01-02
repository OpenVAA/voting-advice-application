import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { ErrorSummaryItem } from '../errorSummary';
import type { StatusBannerTone } from '../statusBanner';

export type FormActionsProps = SvelteHTMLElements['div'] &
  FormActionsDisabledReasonProps & {
    /**
     * The text of the primary Save button.
     */
    submitLabel: string;
    /**
     * The type of Save: `submit` submits `form` or the enclosing form, `button` calls `onSubmit`. @default 'submit'
     */
    submitType?: 'submit' | 'button';
    /**
     * The id of the form Save submits, when the row is outside it.
     */
    form?: string;
    /**
     * Called when Save is pressed while enabled.
     */
    onSubmit?: () => void;
    /**
     * The id of Save.
     */
    submitId?: string;
    /**
     * The id of an element describing Save in every state, such as a summary of what is checked before the save. The reason Save is disabled is named before it.
     */
    submitDescribedBy?: string;
    /**
     * Whether there is something to save. The bar is shown only while there is, or while it has something to say. @default false
     */
    dirty?: boolean;
    /**
     * Whether the bar stays in view with nothing to save, for a form that cannot tell or that is saved as it stands. @default false
     */
    keepShown?: boolean;
    /**
     * Whether leaving the page with something to save is asked about by the Admin App's guard. Set it to `false` where the page asks itself. @default true
     */
    guardsLeave?: boolean;
    /**
     * Whether the save is running: Save shows loading and Cancel is disabled. @default false
     */
    pending?: boolean;
    /**
     * Whether Save is disabled. With a reason it stays focusable and is described by it. @default false
     */
    submitDisabled?: boolean;
    /**
     * Called when Save is pressed while disabled with a reason, for example to move focus to the field that needs attention.
     */
    onDisabledPress?: () => void;
    /**
     * The text of Cancel. @default t('common.cancel')
     */
    cancelLabel?: string;
    /**
     * Where Cancel leads. With it, Cancel is a link.
     */
    cancelHref?: string;
    /**
     * Called when Cancel is pressed, when it has no `cancelHref`. Without either, there is no Cancel.
     */
    onCancel?: () => void;
    /**
     * The errors of the fields, in the order of the form.
     */
    errors?: ReadonlyArray<ErrorSummaryItem>;
    /**
     * What is new for each refused save, which then moves focus to its errors.
     */
    errorsKey?: unknown;
    /**
     * The outcome of the latest save, shown beside the buttons.
     */
    status?: FormStatus;
    /**
     * Whether the status is a live region. A caller that remounts the form passes `false` and announces the status from an always-mounted live region of its own. @default true
     */
    statusLive?: boolean;
    /**
     * Further messages above the row, such as a conflict with its choices or a static banner naming why Save is disabled.
     */
    messages?: Snippet;
    /**
     * What else to know before saving, such as where the changes go, shown below the state.
     */
    note?: Snippet;
    /**
     * Whether the bar spans the page and sticks to the bottom of the viewport while its container is on screen. @default true
     */
    sticky?: boolean;
    /**
     * The test id of Save.
     */
    submitTestId?: string;
    /**
     * The test id of Cancel.
     */
    cancelTestId?: string;
    /**
     * The test id of the status.
     */
    statusTestId?: string;
    /**
     * The test id of the errors.
     */
    errorsTestId?: string;
  };

/**
 * The outcome of a save, as `FormActions` shows it.
 */
export type FormStatus = {
  /**
   * The sentence saying what the save did.
   */
  message: string;
  /**
   * The tone of the outcome. @default 'success'
   */
  tone?: StatusBannerTone;
};

/**
 * The reason Save is disabled, as a sentence or as the id of an element the caller renders, but not both.
 */
type FormActionsDisabledReasonProps =
  | {
      /**
       * The sentence saying why Save is disabled, shown as Save's tooltip while it is.
       */
      submitDisabledReason?: string;
      submitDisabledReasonId?: never;
    }
  | {
      /**
       * The id of a reason element the caller renders itself, such as a static banner or a sentence in `messages`, for a reason that must stay on the page.
       */
      submitDisabledReasonId?: string;
      submitDisabledReason?: never;
    };
