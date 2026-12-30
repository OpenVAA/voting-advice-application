/**
 * The browser's analytics send policy: which sends are allowed and which prompts are shown.
 *
 * Every rule is a pure function of its input. Nothing here reads a global; the caller passes in the projection that applies to the project, the Global Privacy Control signal, the `trackEvents` setting and the visitor's consent that applies.
 */
import { appOfRoute } from '#lib/analytics/appOfRoute.ts';
import type { AnalyticsProjection } from '#lib/analytics/modes.ts';
import type { ConsentChoice, ConsentPreferenceKey, ConsentStatus } from '../userPreferences.type';

/**
 * The member of `UserPreferences` holding the consent choice that applies on a route. The Contestant App keeps its own choice, made when accepting the terms of use, so that it never answers the voter app's consent prompt; every other route reads the choice made in the voter app.
 *
 * @param routeId - A SvelteKit route id, e.g. `page.route.id`, or `null` / `undefined` when no route matched.
 */
export function consentPreferenceKey(routeId: string | null | undefined): ConsentPreferenceKey {
  return routeId != null && appOfRoute(routeId) === 'contestant' ? 'contestantDataConsent' : 'dataCollection';
}

/**
 * The consent that applies in the tab, given the stored choice.
 *
 * A grant of the voter app's choice that was not made while a research tracking id was held was given under the text that calls the data anonymous. While the tab holds a tracking id such a grant reads as not made, so nothing is sent under it and the voter is asked again. A refusal always stands, and so does the Contestant App's own choice.
 *
 * Where the deployment declares a prior consent of its research participants, a held tracking id reads as a grant unless the voter has refused here.
 *
 * @param input.key - The member of `UserPreferences` the choice is stored under.
 * @param input.choice - The stored choice, if any.
 * @param input.holdsTrackingId - Whether the tab holds a research tracking id.
 * @param input.priorConsent - Whether the deployment declares that the holders of a tracking id consented beforehand.
 * @returns The consent that applies, or `undefined` when no choice does.
 */
export function applicableConsent({
  key,
  choice,
  holdsTrackingId,
  priorConsent
}: {
  key: ConsentPreferenceKey;
  choice: ConsentChoice | undefined;
  holdsTrackingId: boolean;
  priorConsent: boolean;
}): ConsentStatus | undefined {
  if (key === 'dataCollection' && holdsTrackingId && priorConsent && choice?.consent !== 'denied') return 'granted';
  if (key === 'dataCollection' && holdsTrackingId && choice?.consent === 'granted' && !choice.coversTrackingId)
    return undefined;
  return choice?.consent;
}

/** Everything the send policy decides on. */
export type SendPolicyInput = {
  /** The projection the server sent, with the project's stored settings applied by `effectiveProjection`. */
  projection: AnalyticsProjection;
  /** Whether the browser sends the Global Privacy Control signal. */
  globalPrivacyControl: boolean;
  /** The `trackEvents` application setting. */
  trackEvents: boolean;
  /** The visitor's consent that applies on the current route (`applicableConsent`), or `undefined` when no choice does. */
  consent: ConsentStatus | undefined;
  /** Whether the tab holds a research tracking id. */
  holdsTrackingId?: boolean;
};

/**
 * True when the navigator-like object reports the Global Privacy Control signal. Only the boolean `true` counts; a browser without the property reports `undefined`.
 *
 * The parameter is any object, because the DOM's `Navigator` type does not declare `globalPrivacyControl`; the property is looked up with `in`.
 *
 * @param nav - The navigator, or any object that may carry the property.
 */
export function isGlobalPrivacyControlSet(nav?: object): boolean {
  return nav !== undefined && 'globalPrivacyControl' in nav && nav.globalPrivacyControl === true;
}

/** The relay is usable when analytics is active (`projection.active`) and the visitor has not sent Global Privacy Control. */
export function relayUsable(input: Pick<SendPolicyInput, 'projection' | 'globalPrivacyControl'>): boolean {
  return input.projection.active && !input.globalPrivacyControl;
}

/** The pageview is sent whenever the relay is usable, whatever `trackEvents` and the consent choice are. */
export function maySendPageview(input: SendPolicyInput): boolean {
  return relayUsable(input);
}

/** Every other event needs a usable relay, `trackEvents`, and either consent-free mode or a granted consent. A holder of a research tracking id who was asked and refused has none sent, in consent-free mode too. */
export function maySendEvents(input: SendPolicyInput): boolean {
  if (input.holdsTrackingId === true && input.consent === 'denied') return false;
  return (
    relayUsable(input) && input.trackEvents && (input.projection.consentMode === 'free' || input.consent === 'granted')
  );
}

/** The research tracking id goes with events only under a granted consent, in consent-free mode too: it ties the events to one respondent. */
export function mayAttachTrackingId(input: SendPolicyInput): boolean {
  return maySendEvents(input) && input.consent === 'granted';
}

/** The voter's consent prompt is shown when events could be sent, the voter app is open, no choice has been made, and the mode is gated or the tab holds a research tracking id, which is sent only under a grant. */
export function shouldShowVoterPrompt(input: SendPolicyInput & { voterAppAccessible: boolean }): boolean {
  return (
    relayUsable(input) &&
    input.trackEvents &&
    (input.projection.consentMode === 'gated' || input.holdsTrackingId === true) &&
    input.voterAppAccessible &&
    (input.consent === undefined || input.consent === 'indetermined')
  );
}

/** The contestant's opt-out is offered when events could be sent in gated mode. */
export function shouldShowContestantOptOut(input: SendPolicyInput): boolean {
  return relayUsable(input) && input.trackEvents && input.projection.consentMode === 'gated';
}

/** The visit id goes on an event only in visit-id mode `memory`, and in consent-free mode never on a sensitive event. */
export function mayAttachVisitId(input: { projection: AnalyticsProjection; sensitive: boolean }): boolean {
  return input.projection.visitIdMode === 'memory' && (input.projection.consentMode === 'gated' || !input.sensitive);
}

/** The survey link's visit id is filled only in visit-id mode `memory` and only when this visitor's events are sent. */
export function mayFillVisitId(input: SendPolicyInput): boolean {
  return input.projection.visitIdMode === 'memory' && maySendEvents(input);
}
