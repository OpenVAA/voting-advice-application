import type { EntityType } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { SupportContextInput } from '#lib/support/collectContext.ts';

export type SupportFormProps = SvelteHTMLElements['form'] &
  SupportContextInput & {
    /**
     * The entity the request is about, e.g. the contestant's entity the page names. It is sent as given; the server keeps it only for an editor of that entity.
     */
    entity?: { type: EntityType; id: string };
    /**
     * An address to prefill the reply field with. @default the signed-in user's address, when the page knows it
     */
    replyEmail?: string;
    /**
     * Called when the user closes the form, from its Close button in the dialog variant.
     */
    onClose?: () => void;
    /**
     * Whether the form is in a dialog, with a Close button, or inline on a page. @default 'dialog'
     */
    variant?: 'dialog' | 'inline';
  };

/** The states of the support form. */
export type SupportFormStatus = 'default' | 'sending' | 'sent' | 'error';

/** Why the form shows its error state. */
export type SupportFormErrorReason = 'throttled' | 'archived' | 'failure' | 'timeout' | 'noProject';
