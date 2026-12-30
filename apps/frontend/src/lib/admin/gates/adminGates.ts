import { SET_PASSWORD_GATE } from '#lib/auth/gates/index.ts';
import type { SecondFactorState } from '#lib/api/base/dataWriter.type.ts';
import type { Gate, UserGateFacts } from '#lib/auth/gates/index.ts';

/**
 * The id of a gate of the Admin App. Every member has a view in `ADMIN_GATE_VIEWS`.
 */
export type AdminGateId = 'setPassword' | 'secondFactor';

/**
 * What the Admin App's gates are decided on: the user-level data and the state of the account's second factor.
 */
export type AdminGateFacts = UserGateFacts & {
  /** Whether the account has a second factor and whether this session owes one. */
  readonly secondFactor: SecondFactorState;
  /** Whether the auth service refuses this session a new password until it gives the account's second factor. */
  readonly passwordNeedsSecondFactor: boolean;
};

/**
 * The gate that asks an administrator for the second factor the session owes: a code of the authenticator app, which is set up first when the account has none. The database counts none of the account's administrative grants until it is given.
 */
export const SECOND_FACTOR_GATE: Gate<'secondFactor', AdminGateFacts> = Object.freeze({
  id: 'secondFactor',
  isNeeded: ({ secondFactor }: AdminGateFacts) => secondFactor.owed
});

/**
 * The second factor, asked before the password of an account that has a factor and no password: the auth service refuses the password until the factor is given.
 */
export const SECOND_FACTOR_BEFORE_PASSWORD_GATE: Gate<'secondFactor', AdminGateFacts> = Object.freeze({
  id: 'secondFactor',
  isNeeded: (facts: AdminGateFacts) => facts.passwordNeedsSecondFactor && SET_PASSWORD_GATE.isNeeded(facts)
});

/**
 * Every gate of the Admin App, in the order they are asked, decided by `firstNeededGate` from `#lib/auth/gates/index.ts`.
 *
 * The set-password gate, then the second factor, which comes first where the password cannot be set without it. An account an identity provider made holds no admin grant, so nothing an identity provider's account lacks is asked here; and the terms of use cover the content an entity publishes, which an admin does not publish as one.
 *
 * Frozen, and free of Svelte imports, because the Admin App's protected server load imports it.
 */
export const ADMIN_GATES: ReadonlyArray<Gate<AdminGateId, AdminGateFacts>> = Object.freeze([
  SECOND_FACTOR_BEFORE_PASSWORD_GATE,
  SET_PASSWORD_GATE,
  SECOND_FACTOR_GATE
]);
