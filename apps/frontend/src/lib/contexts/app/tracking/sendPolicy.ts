/**
 * The browser's analytics send policy: which sends are allowed and which prompts are shown.
 *
 * Every rule is a pure function of its input. Nothing here reads a global; the caller passes in the projection the server sent, the Global Privacy Control signal, the `trackEvents` setting, the app of the current route, whether that app is open, and the visitor's stored consent choice for that app.
 *
 * Consent is per app: the voter app, the Contestant App and the Admin App each keep their own choice, and no app ever reads another app's. A route outside the three apps has no choice and sends nothing.
 *
 * The browser never sends a pageview: the server counts it as it answers the page request. Every send of the browser, the duration-bearing `view` included, needs `maySendEvents`.
 */
import { appOfRoute } from '$lib/analytics/appOfRoute';
import type { AnalyticsApp, AnalyticsProjection } from '$lib/analytics/modes';
import type { ConsentPreferenceKey, ConsentStatus } from '../userPreferences.type';

/** The member of `UserPreferences` holding each app's own consent choice. */
const CONSENT_KEY_OF_APP: Readonly<Record<AnalyticsApp, ConsentPreferenceKey>> = {
  voter: 'dataCollection',
  contestant: 'contestantConsent',
  admin: 'adminConsent'
};

/**
 * The member of `UserPreferences` holding the consent choice that applies on a route: the choice of the app the route belongs to (`appOfRoute`). An app never reads another app's choice, so a choice made in one app never answers another app's prompt nor covers its events.
 *
 * @param routeId - A SvelteKit route id, e.g. `page.route.id`, or `null` / `undefined` when no route matched.
 * @returns The app's member, or `undefined` for a route outside the three apps and for no route: there is no choice to read or write there.
 */
export function consentPreferenceKey(routeId: string | null | undefined): ConsentPreferenceKey | undefined {
  const app = routeId == null ? undefined : appOfRoute(routeId);
  return app === undefined ? undefined : consentKeyOfApp(app);
}

/**
 * The member of `UserPreferences` holding an app's own consent choice: `dataCollection` for the voter app, `contestantConsent` for the Contestant App and `adminConsent` for the Admin App.
 *
 * @param app - The app whose choice is read or written.
 */
export function consentKeyOfApp(app: AnalyticsApp): ConsentPreferenceKey {
  return CONSENT_KEY_OF_APP[app];
}

/** Everything the send policy decides on. */
export type SendPolicyInput = {
  /** What the server tells the browser about analytics. */
  projection: AnalyticsProjection;
  /** Whether the browser sends the Global Privacy Control signal. */
  globalPrivacyControl: boolean;
  /** The `trackEvents` application setting. */
  trackEvents: boolean;
  /** The app the current route belongs to (`appOfRoute`), or `undefined` outside the three apps. */
  app: AnalyticsApp | undefined;
  /** Whether that app is open. Only the voter app closes: while `access.voterApp` is off or the application is under maintenance. */
  appOpen: boolean;
  /** The visitor's stored consent choice for the app of the current route (`consentPreferenceKey`), or `undefined` when none is stored or the route is outside the three apps. */
  consent: ConsentStatus | undefined;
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

/** The relay is usable when a provider is configured and the visitor has not sent Global Privacy Control. */
export function relayUsable(input: Pick<SendPolicyInput, 'projection' | 'globalPrivacyControl'>): boolean {
  return input.projection.active && !input.globalPrivacyControl;
}

/**
 * Whether the browser may send anything to the relay: a usable relay, `trackEvents`, a route inside one of the three apps, that app open, and either consent-free mode or a granted consent of that app. The same rule decides whether a view is timed at all, so no visible time is measured before it holds.
 */
export function maySendEvents(input: SendPolicyInput): boolean {
  return (
    relayUsable(input) &&
    input.trackEvents &&
    input.app !== undefined &&
    input.appOpen &&
    (input.projection.consentMode === 'free' || input.consent === 'granted')
  );
}

/** True when the consent choice of the route's app is still to be made. */
function undecided(input: SendPolicyInput): boolean {
  return input.consent === undefined || input.consent === 'indetermined';
}

/** True when events could be sent in gated mode once a consent is given. */
function consentAsked(input: SendPolicyInput): boolean {
  return relayUsable(input) && input.trackEvents && input.projection.consentMode === 'gated';
}

/**
 * The voter's consent prompt is shown on a voter app route when events could be sent in gated mode, the voter app is open and the voter app's choice has not been made.
 *
 * @param input - The send-policy input.
 */
export function shouldShowVoterPrompt(input: SendPolicyInput): boolean {
  return consentAsked(input) && input.app === 'voter' && input.appOpen && undecided(input);
}

/** The Admin App's consent prompt is shown on an Admin App route when events could be sent in gated mode and the Admin App's choice has not been made. */
export function shouldShowAdminPrompt(input: SendPolicyInput): boolean {
  return consentAsked(input) && input.app === 'admin' && undecided(input);
}

/** The Contestant App's consent choice, an unticked opt-in, is offered when events could be sent in gated mode. Accepting the terms of use never answers it. */
export function shouldShowConsentChoice(input: SendPolicyInput): boolean {
  return consentAsked(input);
}

/** The visit id goes on an event only in visit-id mode `memory`, and in consent-free mode never on an event that stays unlinked there (`isUnlinkedInFreeMode`: the sensitive events and the `view`). */
export function mayAttachVisitId(input: { projection: AnalyticsProjection; unlinkedInFreeMode: boolean }): boolean {
  return (
    input.projection.visitIdMode === 'memory' && (input.projection.consentMode === 'gated' || !input.unlinkedInFreeMode)
  );
}

/** The survey link's visit id is filled only in visit-id mode `memory` and only when this visitor's events are sent. */
export function mayFillVisitId(input: SendPolicyInput): boolean {
  return input.projection.visitIdMode === 'memory' && maySendEvents(input);
}
