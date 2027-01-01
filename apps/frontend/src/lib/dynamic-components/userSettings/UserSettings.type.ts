import type { Snippet } from 'svelte';
import type { AuthContext } from '#lib/contexts/auth/index.ts';

/** The sentences of the settings that differ between the apps. */
export type UserSettingsTexts = {
  /** What the address is used for, below its field. */
  emailInfo: string;
  /** Which language mail to the user is sent in. */
  mailLanguage: string;
  password: {
    /** The section's heading and the text of its button. */
    update: string;
    current: string;
    currentInfo: string;
    currentRequired: string;
    currentWrong: string;
    updated: string;
  };
  deleteAccount: {
    title: string;
    info: string;
    start: string;
    confirm: string;
    /** Said when the account may not be deleted. */
    refused: string;
    /** Said when the deletion failed. */
    error: string;
  };
};

export type UserSettingsProps = {
  /**
   * See {@link UserSettingsTexts}.
   */
  texts: UserSettingsTexts;
  /**
   * The address shown in the locked field.
   */
  email?: string;
  /**
   * The address given to a password manager as the user name of the new password. Left out for an address that is not proved.
   */
  username?: string;
  /**
   * Rendered below the address, inside its section.
   */
  emailExtra?: Snippet;
  /**
   * Whether the session must give the account's second factor before a new password is taken.
   */
  secondFactorNeeded: boolean;
  /**
   * Called after the second factor is given; it reruns the loads, so that `secondFactorNeeded` is read again.
   */
  onSecondFactorGiven: () => Promise<void>;
  /**
   * Stores the new password.
   */
  setPassword: AuthContext['setPassword'];
  /**
   * Deletes the user's account.
   */
  deleteAccount: AuthContext['deleteAccount'];
  /**
   * Called after the account is deleted, to sign the user out.
   */
  onDeleted: () => Promise<void>;
  /**
   * Where support is asked, linked below the password. No link without one.
   */
  supportHref?: string;
  /**
   * Sections rendered between the password and the deletion, such as the two-step sign-in.
   */
  sections?: Snippet;
  /**
   * Set to `true` on a dark (`base-300`) background. @default false
   */
  onShadedBg?: boolean;
};
