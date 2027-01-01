import type { DataApiActionResult } from '#lib/api/base/actionResult.type.ts';
import type {
  SecondFactorEnrollment,
  SecondFactorVerifyResult,
  SetPasswordOptions,
  SetPasswordResult
} from '#lib/api/base/dataWriter.type.ts';

export type AuthContext = {
  /**
   * Whether the user is currently authenticated (has a valid Supabase session).
   * Reactive via `$derived` — access as a plain boolean property.
   */
  readonly isAuthenticated: boolean;
  /**
   * Whether the last logout's sign-out failed. `logout` clears it as it starts and sets it when the sign-out rejects. A reactive accessor: read it as `ctx.logoutFailed`, never destructure.
   */
  readonly logoutFailed: boolean;

  ////////////////////////////////////////////////////////////////////
  // Wrappers for DataWriter methods NB. These automatically handle authentication via Supabase sessions.
  ////////////////////////////////////////////////////////////////////

  /**
   * Logout the user. It rejects when the sign-out failed, in which case the session may still be alive, and the caller is what tells the user.
   * @returns A Promise resolving when logout is complete.
   */
  logout: () => Promise<void>;
  /**
   * Forget that the last logout's sign-out failed. A stable function, safe to destructure.
   */
  clearLogoutFailure: () => void;

  /**
   * Change the current user's password. A session that began with a password must give the current one; a session a mailed link began needs none. Only the settings page's change-password form sends `currentPassword`; the set-password view and the password-reset page send the new password alone.
   * @param opts.password - The new password.
   * @param opts.currentPassword - The password the account has now.
   * @returns `success`, `refused` with the `reason` `current-password-required` or `current-password-wrong`, or `failure`.
   */
  setPassword: (opts: SetPasswordOptions) => Promise<SetPasswordResult>;

  /**
   * Delete the current user's own account. The caller signs the user out afterwards. A stable function, safe to destructure.
   */
  deleteAccount: () => Promise<DataApiActionResult>;

  /**
   * Start setting up an authenticator app for the current user's account. A stable function, safe to destructure.
   * @returns What the app is given: a QR code and the same secret as text.
   */
  enrollSecondFactor: () => Promise<SecondFactorEnrollment>;
  /**
   * Confirm a code of the account's authenticator app. A stable function, safe to destructure.
   * @param opts.code - The code the app shows.
   * @param opts.factorId - The factor a set-up started; the account's verified factor when left out.
   * @returns `success`, or `failure` with the `reason` `wrong` or `throttled`.
   */
  verifySecondFactor: (opts: { code: string; factorId?: string }) => Promise<SecondFactorVerifyResult>;
  /**
   * Remove the second factor of the current user's account. A stable function, safe to destructure.
   */
  removeSecondFactor: () => Promise<DataApiActionResult>;
};
