import { effectiveProjection } from '#lib/analytics/effectiveProjection.ts';
import { setClientErrorForwardPolicy } from '#lib/clientErrors/reporter.ts';
import { browser } from '$app/env';
import { buildBatch } from './batchBuilder';
import { sendBatch } from './relayTransport';
import {
  applicableConsent,
  consentPreferenceKey,
  isGlobalPrivacyControlSet,
  mayAttachTrackingId,
  mayFillVisitId,
  maySendEvents,
  maySendPageview
} from './sendPolicy';
import { createViewTracker } from './viewTracker';
import { getVisitId } from './visitId';
import type { AnalyticsProjection, AnalyticsUsage } from '#lib/analytics/modes.ts';
import type { ReactiveHandle } from '../../utils/reactiveHandle.type';
import type { UserPreferences } from '../userPreferences.type';
import type { BufferedEvent } from './batchBuilder';
import type { SendPolicyInput } from './sendPolicy';
import type { TrackingEventName } from './trackingEvent.type';
import type { TrackingDataArgument, TrackingService } from './trackingService.type';

/**
 * The inputs of the tracking service.
 */
export type TrackingServiceInputs = {
  appSettings: ReactiveHandle<AppSettings>;
  userPreferences: ReactiveHandle<UserPreferences>;
  projection: ReactiveHandle<AnalyticsProjection>;
  locale: () => string;
  /**
   * Whose use of the apps the visit is, read at each flush and for each client error report: it goes on every batch and on every report that may be forwarded.
   */
  usage: () => AnalyticsUsage;
  /**
   * The id of the current route, read inside the send-policy input's `$derived` so the input follows navigation. It picks the consent choice the policy reads (`consentPreferenceKey`): the Contestant App's own on a Contestant route, the voter app's otherwise. Default: no route, so the voter app's choice.
   */
  routeId?: () => string | null | undefined;
  /**
   * Whether an administrator is acting as an entity, read at each `startPageview` and `track` and by the client error forward policy. While it is, neither records anything and no client error is forwarded: the administrator's visits are not counted as the entity's user's, and nothing is left buffered for a later flush to send. Default: never.
   */
  actingAs?: () => boolean;
  /**
   * The test condition of the visitor's tab, read at each flush. It goes on the batch only when events may be sent, whatever the visit-id mode, and never on a batch holding only the pageview. Default: none.
   */
  testCondition?: () => string | undefined;
  /**
   * The research tracking id the visitor's tab holds, read at each flush and inside the send-policy input's `$derived`: while one is held, a voter consent that does not cover it does not apply (`applicableConsent`). It goes on the batch only when events may be sent, whatever the visit-id mode, and never on a batch holding only the pageview. Default: none.
   */
  trackingId?: () => string | undefined;
};

/**
 * Pure-rune tracking-service producer as a Svelte 5 CLASS: a rune shell over the pure tracking modules.
 * Reads its `appSettings` / `userPreferences` / `projection` inputs via `.current` getters and exposes its outputs as rune handles — no store bridge over the inputs nor the outputs.
 *
 * What it does:
 *   - The view tracker (`viewTracker.ts`) holds the current view and hands out its pageview once.
 *   - The event buffer holds the events buffered with `track` until the next flush.
 *   - While an administrator acts as an entity (`actingAs`), `startPageview` and `track` record nothing, so no view or event of theirs is ever sent.
 *   - `submitAllEvents` is the flush: it applies the send policy (`sendPolicy.ts`), builds one body with `buildBatch` (`batchBuilder.ts`) and hands it to `sendBatch` (`relayTransport.ts`), one keepalive request to the same-origin relay. Every body carries the `usage` of the visit. Events the send policy does not allow are discarded, never kept for a later flush.
 *   - The visit id comes from `getVisitId()` (`visitId.ts`), a module variable. The test condition and tracking id come from the `testCondition` and `trackingId` inputs, read at each flush and put on the batch only when events may be sent. Nothing is written to or read from a browser store.
 *   - In the browser it registers `maySendEvents` over the send-policy input as the client error reporter's forward policy (`setClientErrorForwardPolicy`), so a browser error is forwarded to the analytics provider only when this visitor's events may be sent on the current route and no administrator is acting as an entity.
 *
 * ONE TYPE, ONE IMPLEMENTATION: this class implements `TrackingService` (`trackingService.type.ts`) directly.
 *
 * The producer surface is deliberately WIDER than the consumer-facing `TrackingService`, and `appContext` forwards only part of it.
 *
 * SPREAD-SAFETY (this is the most spread-sensitive producer in the app layer): the members `appContext` forwards from this producer are carried on through the three downstream `{ ...appContext }` spreads. Svelte 5 compiles bare `$state`/`$derived` CLASS fields to PRIVATE backing fields + PROTOTYPE accessors, which are NOT own-enumerable and are DROPPED by `{ ...instance }` spread. To stay byte-identical at the consumer across that spread, every spread-consumed member MUST be an OWN-ENUMERABLE instance field:
 *   - `analyticsPolicy` / `visitId` are OBJECT-LITERAL `{ current }` handle objects assigned to instance fields (the handle VALUE is copied by spread). Their getters close over `this` via a `const self = this` capture in the constructor so they read the private `$derived` backing.
 *   - `startPageview`/`track`/`submitAllEvents`/`resetAllEvents`/`setPageVisible` are ARROW-FUNCTION FIELDS so they survive detach after the spread + consumer destructure.
 *
 * `#views` / `#events` are PRIVATE NON-REACTIVE bookkeeping fields (never read in a tracking scope) — NOT `$state`. They are separate, so clearing the events never loses the current view's pageview.
 *
 * There is NO `$effect`: the send-policy input is a synchronous `$derived`.
 */
export class TrackingServiceImpl implements TrackingService {
  ////////////////////////////////////////////////////////////////////
  // Injected inputs (private readonly rune handles)
  ////////////////////////////////////////////////////////////////////

  readonly #appSettings: ReactiveHandle<AppSettings>;
  readonly #userPreferences: ReactiveHandle<UserPreferences>;
  readonly #projection: ReactiveHandle<AnalyticsProjection>;
  readonly #locale: () => string;
  readonly #usage: () => AnalyticsUsage;
  readonly #routeId: () => string | null | undefined;
  readonly #actingAs: () => boolean;
  readonly #testCondition: () => string | undefined;
  readonly #trackingId: () => string | undefined;

  /** Whether the browser sends the Global Privacy Control signal, read once at construction. */
  readonly #globalPrivacyControl: boolean;

  ////////////////////////////////////////////////////////////////////
  // Internal state variables (private, NON-reactive bookkeeping)
  ////////////////////////////////////////////////////////////////////

  /** The monotonic clock of the view tracker and of the buffered events' ages. */
  readonly #now = (): number => performance.now();

  /** The current view and the single send of its pageview. */
  readonly #views = createViewTracker({ now: this.#now });

  /** The events waiting for the next flush. */
  #events: Array<BufferedEvent> = [];

  ////////////////////////////////////////////////////////////////////
  // Reactive state
  ////////////////////////////////////////////////////////////////////

  // Private $derived backing for the send-policy input. Declared here for type narrowing; the `$derived` is INSTALLED in the constructor (field-init order: class-field initializers run BEFORE the constructor body, so this `$derived` cannot reference the constructor-assigned inputs at the declaration site).
  #policyValue!: SendPolicyInput;

  // Own-enumerable handle-object fields (spread-safe). The actual getters are installed in the constructor so they can close over `this` to reach the private `$derived` backing field.
  readonly analyticsPolicy!: ReactiveHandle<SendPolicyInput>;
  readonly visitId!: ReactiveHandle<string | undefined>;

  constructor({
    appSettings,
    userPreferences,
    projection,
    locale,
    usage,
    routeId = () => undefined,
    actingAs = () => false,
    testCondition = () => undefined,
    trackingId = () => undefined
  }: TrackingServiceInputs) {
    this.#appSettings = appSettings;
    this.#userPreferences = userPreferences;
    this.#projection = projection;
    this.#locale = locale;
    this.#usage = usage;
    this.#routeId = routeId;
    this.#actingAs = actingAs;
    this.#testCondition = testCondition;
    this.#trackingId = trackingId;
    this.#globalPrivacyControl = browser ? isGlobalPrivacyControlSet(navigator) : false;

    // Install the send-policy input as a `$derived` AFTER the input handles are assigned (field-init order). No `$effect`. The projection is the deployment's with the project's stored analytics switch and modes applied, read through the handle so the policy follows the settings.
    this.#policyValue = $derived.by(() => {
      const key = consentPreferenceKey(this.#routeId());
      const projection = effectiveProjection(this.#projection.current, this.#appSettings.current.analytics);
      const holdsTrackingId = this.#trackingId() !== undefined;
      return {
        projection,
        globalPrivacyControl: this.#globalPrivacyControl,
        trackEvents: this.#appSettings.current.analytics.trackEvents,
        consent: applicableConsent({
          key,
          choice: this.#userPreferences.current[key],
          holdsTrackingId,
          priorConsent: projection.researchPriorConsent
        }),
        holdsTrackingId
      };
    });

    // Capture `this` so the handle-object getters reach the private backing field. The handle objects are OWN-ENUMERABLE field VALUES, so the `{ ...instance }` spread copies them intact.
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- handle-object `get current()` methods have their own `this`; `self` captures the instance to reach the private backing (the spread-safe class pattern).
    const self = this;
    this.analyticsPolicy = {
      get current() {
        return self.#policyValue;
      }
    };
    this.visitId = {
      get current() {
        return mayFillVisitId(self.#policyValue) ? getVisitId() : undefined;
      }
    };

    if (browser) setClientErrorForwardPolicy(() => !self.#actingAs() && maySendEvents(self.#policyValue), this.#usage);
  }

  ////////////////////////////////////////////////////////////////////
  // Tracking functions (arrow fields — survive detach after spread)
  ////////////////////////////////////////////////////////////////////

  startPageview = (routeId: string | null, params: Readonly<Record<string, string | undefined>> | null) => {
    if (this.#actingAs()) return;
    const visible = typeof document === 'undefined' || document.visibilityState === 'visible';
    this.#views.start({ routeId, locale: this.#locale(), params }, visible);
  };

  track = <TName extends TrackingEventName>(name: TName, ...[data]: TrackingDataArgument<TName>): void => {
    if (this.#actingAs()) return;
    this.#events.push({ name, attributes: data ?? {}, at: this.#now() });
  };

  setPageVisible = (visible: boolean) => {
    this.#views.setVisible(visible);
  };

  submitAllEvents = () => {
    const view = this.#views.currentView();
    const buffered = this.#events;
    this.#events = [];
    if (!view) return;
    const input = this.#policyValue;
    const pageview = maySendPageview(input) ? this.#views.takePageview() : undefined;
    const sendEvents = maySendEvents(input);
    const body = buildBatch({
      view,
      pageview,
      events: sendEvents ? buffered : [],
      usage: this.#usage(),
      visitId: sendEvents && input.projection.visitIdMode === 'memory' ? getVisitId() : undefined,
      testCondition: sendEvents ? this.#testCondition() : undefined,
      trackingId: mayAttachTrackingId(input) ? this.#trackingId() : undefined,
      projection: input.projection,
      now: this.#now()
    });
    if (body !== undefined) sendBatch(body);
  };

  resetAllEvents = () => {
    this.#events = [];
  };
}

/**
 * Factory wrapper preserving the `trackingService({...})` call signature. Returns the class instance itself — its forwarded members are own-enumerable, so `appContext`'s member forward and the downstream `{ ...appContext }` spreads carry them intact.
 *
 * The return type is the IMPLEMENTATION type, wider than the consumer-facing `TrackingService`; `appContext` holds it privately and forwards only part of it.
 */
export function trackingService(inputs: TrackingServiceInputs): TrackingServiceImpl {
  return new TrackingServiceImpl(inputs);
}
