/**
 * The auth admin calls a sign-in or recovery link is minted with, for every function that issues one.
 *
 * SHARED. The module lives in `functions/_shared/`, the directory for modules more than one function uses. Each function spreads `linkMinter(admin)` into its effects; the order the calls are made in is `mintAccountLink`'s, in `signInLink.ts`.
 */

import type { SupabaseClient } from './clients.ts';
import type { LinkMinter } from './signInLink.ts';

/**
 * The three minting effects, each wired to the auth admin API of a service-role client.
 *
 * @param admin - A client holding the service role
 * @returns The effects `mintAccountLink` asks for
 */
export function linkMinter(admin: SupabaseClient): LinkMinter {
  return {
    async createPasswordlessUser(address) {
      // An invite creates the user with no password. Its token is discarded: the token handed on is minted next, as a magiclink, which leaves the password unset when it is verified.
      const { error } = await admin.auth.admin.generateLink({ type: 'invite', email: address });
      // A confirmed user already exists for the address. That is the one answer that is not a failure here.
      if (error && error.code !== 'email_exists') throw error;
    },

    async mintMagicLink(address) {
      const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email: address });
      if (error) throw error;
      return data.properties.hashed_token;
    },

    async mintRecoveryToken(address) {
      // A recovery link is minted for an account that exists. For an address with none the auth service answers an error, which the caller treats as any other failure.
      const { data, error } = await admin.auth.admin.generateLink({ type: 'recovery', email: address });
      if (error) throw error;
      return data.properties.hashed_token;
    }
  };
}
