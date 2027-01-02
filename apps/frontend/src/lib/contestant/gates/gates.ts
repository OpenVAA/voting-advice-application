import { SECOND_FACTOR_BEFORE_PASSWORD_GATE, SET_PASSWORD_GATE } from '#lib/auth/gates/index.ts';
import type { Gate, PasswordGateFacts } from '#lib/auth/gates/index.ts';

/**
 * # The Contestant App's gates
 *
 * A gate is something a signed-in user must do before any protected page of the Contestant App is shown to them. This is the Contestant App's list of them, decided by the shared runner `firstNeededGate` of `#lib/auth/gates`: the protected layout's server load asks it which gate of this list applies and, when one does, returns its id in place of the page data; the layout then renders that gate's view (see `gateViews.ts`) in place of the page.
 *
 * ## The contract
 *
 * 1. **The order of `CONTESTANT_GATES` is the order the gates are asked in, and the first needed one is the one shown.** The order lives in this array and nowhere else, so a gate is inserted ahead of another by adding one entry here and one view to `GATE_VIEWS`.
 * 2. **Each gate is decided on the user-level data and on four facts of the request, never on an entity.** A predicate receives `ContestantGateFacts`: the shared `PasswordGateFacts`, which hold the signed-in user's `BasicUserData` and whether a new password needs the account's second factor first, and the arrival marker the identity provider's callback left, whether answers are locked and whether the project asks its contestants for a second factor the session has not given. Nothing about the entity the user edits is among them, which is what lets the load decide the gates before it reads any entity. The user-level data says whether the account has a password as a boolean, and what state its address is in, on every read, so a user whose facts were not read cannot be given to the list.
 * 3. **The arrival marker only ever adds a gate.** It is a cookie the browser's owner can set or delete, so no predicate reads it in a way that lets it remove a gate the user-level data asks for.
 * 4. **The array and its entries are frozen.** The server load imports this module, so it is state shared by every concurrent request in the SSR module graph. There is no mutable binding in this file and no Svelte import: the views live in `gateViews.ts`, which only the layout imports.
 */

/**
 * The id of a gate. Every member has a view in `GATE_VIEWS`.
 */
export type ContestantGateId = 'secondFactor' | 'setPassword' | 'identityProvider' | 'termsOfUse';

/**
 * Whether the identity provider's callback made the account (`created`) or found one (`existing`), as its httpOnly marker says; `null` when no marker is present.
 */
export type IdentityProviderArrival = 'created' | 'existing' | null;

/**
 * What every gate is decided on: the signed-in user's user-level data and four facts of the request.
 */
export type ContestantGateFacts = PasswordGateFacts & {
  /** The arrival marker the identity provider's callback left, read from its cookie. */
  readonly arrival: IdentityProviderArrival;
  /** Whether the project's answers are locked. */
  readonly answersLocked: boolean;
  /** Whether the project asks its contestants for a second factor this session has not given, as the database answers it. */
  readonly secondFactorOwed: boolean;
};

/**
 * One entry of the gate list.
 */
export type ContestantGate = Gate<ContestantGateId, ContestantGateFacts>;

/**
 * Every gate of the Contestant App, in the order they are asked.
 */
export const CONTESTANT_GATES: ReadonlyArray<ContestantGate> = Object.freeze([
  Object.freeze({
    id: 'secondFactor',
    // Two reasons: the project asks its contestants for the factor, and the auth service refuses a new password until an account that has one gives it.
    isNeeded: (facts: ContestantGateFacts) =>
      facts.secondFactorOwed || SECOND_FACTOR_BEFORE_PASSWORD_GATE.isNeeded(facts)
  }),
  SET_PASSWORD_GATE,
  Object.freeze({
    id: 'identityProvider',
    // Three reasons, any one of which asks: no address to sign in with; the identity's own party has no name and answers are not locked, so the name can still be typed; and, once after the provider found the account, a notice for an account that has given an address.
    isNeeded: ({ user, arrival, answersLocked }: ContestantGateFacts) =>
      user.address.state === 'none' ||
      (user.ownOrganizationUnnamed === true && answersLocked !== true) ||
      arrival === 'existing'
  }),
  Object.freeze({
    id: 'termsOfUse',
    // Any stored acceptance counts: the value is the time the database stamped, and its presence is the acceptance.
    isNeeded: ({ user }: ContestantGateFacts) => user.termsOfUseAccepted == null
  })
]);
