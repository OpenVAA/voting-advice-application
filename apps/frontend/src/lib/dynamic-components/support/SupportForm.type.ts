import type { SvelteHTMLElements } from 'svelte/elements';
import type { SupportOpenInput } from '#lib/support/supportOpenInput.ts';

export type SupportFormProps = SvelteHTMLElements['form'] &
  SupportOpenInput & {
    /**
     * Called when the user closes the form, from its Close button in the dialog variant.
     */
    onClose?: () => void;
    /**
     * Whether the form is in a dialog, with a Close button, or inline on a page. @default 'dialog'
     */
    variant?: 'dialog' | 'inline';
  };

/** The state of the support form: `sent` carries the ticket's reference, `error` why the filing failed. */
export type SupportFormState =
  | { status: 'default' | 'sending' }
  | { status: 'sent'; reference: string }
  | { status: 'error'; reason: 'throttled' | 'archived' | 'failure' | 'timeout' };
