import type { SupportTicketFailure } from '@openvaa/app-shared';
import type { Snippet } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { ButtonProps } from '#lib/components/button/index.ts';
import type { IconName } from '#lib/components/icon/index.ts';
import type { TranslationKey } from '#types/index.ts';

/**
 * The fragment of the support section on the Help page. A `ContactSupport` block with the `'help'` action links to it, and the block the Help page renders carries it as its `id`.
 */
export const SUPPORT_ANCHOR = 'support';

export type ContactSupportProps = SvelteHTMLElements['div'] & {
  /**
   * Optional lead-in rendered above the button, e.g. a sentence saying when to contact support. Not rendered with `sentence`.
   */
  children?: Snippet;
  /**
   * The translation key of a sentence holding the placeholder `{contactSupportLink}`. With it the block is that sentence, one paragraph carrying the other attributes, with the control that leads to support in place of the placeholder, and no button.
   */
  sentence?: TranslationKey;
  /**
   * Where the button or the control leads in the Contestant App: `'help'` to the support section of the Help page, `'form'` to the support form, opened in its dialog. Outside the Contestant App there is no Help page, and the block always opens the support form. @default 'help'
   */
  action?: 'help' | 'form';
  /**
   * The code of the screen the form was opened from, sent in the support request's context.
   */
  failure?: SupportTicketFailure;
  /**
   * The variant of the button. @default 'prominent'
   */
  variant?: ButtonProps['variant'];
  /**
   * The icon of the button, or `null` for a button with no icon. @default 'help' for the `'help'` action, 'feedback' for the `'form'` action
   */
  icon?: IconName | null;
  /**
   * The position of the icon in the button. Passed to the `Button`. @default the `Button`’s own default for its variant
   */
  iconPos?: ButtonProps['iconPos'];
};
