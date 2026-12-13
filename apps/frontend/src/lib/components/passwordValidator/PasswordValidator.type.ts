import type { SvelteHTMLElements } from 'svelte/elements';

export type PasswordValidatorProps = SvelteHTMLElements['div'] & {
  /**
   * The id of the rule list, for a password field to name in its `aria-describedby`. @default a per-instance id from `$props.id()`
   */
  id?: string;
  /**
   * The password to validate.
   */
  password?: string;
  /**
   * The username used to prevent the password from being too similar. @default ''
   */
  username?: string;
  /**
   * Bindable: Whether the password is valid.
   */
  validPassword?: boolean;
};
