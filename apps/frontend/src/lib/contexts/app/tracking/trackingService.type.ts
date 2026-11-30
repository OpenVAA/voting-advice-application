import type { TrackingEventData, TrackingEventName } from './trackingEvent.type';

/**
 * A service provider for tracking functions.
 *
 * This is the ONE tracking-service type: the producer (`trackingService.svelte.ts`) implements it directly and `appContext` forwards it.
 *
 * CONSUMER-FACING SURFACE — the producer is wider than this type, and `appContext` forwards part of it; see the forwarding block in `appContext.svelte.ts`.
 *
 * Every event goes into one buffer, and `submitAllEvents` sends the view's `view` event and the buffered events as one batch to the relay, only while the send policy allows events (`maySendEvents`). The browser sends no pageview: the server counts it.
 */
export type TrackingService = {
  /**
   * Call at the start of a page view. While events may be sent, this starts timing the view, whose `view` event, with its visible duration, is sent at the first flush after this call and never again; while they may not, no view is timed. A route that is not on the pageview list, or no route at all, starts no view.
   * @param routeId - The route id of the page, e.g. `page.route.id`, or `null` when there is none
   * @param params - The route parameters of the page; only those the pageview list allows for the route are kept
   */
  startView: (routeId: string | null, params: Readonly<Record<string, string | undefined>> | null) => void;
  /**
   * Buffer an analytics event, to be sent with the next flush. Nothing is sent by this call.
   * @param name - Event name, one of the vocabulary
   * @param data - The event's attributes. Required when the event has a required attribute, optional when it has none.
   */
  track: <TName extends TrackingEventName>(name: TName, ...data: TrackingDataArgument<TName>) => void;
  /**
   * Re-apply the send policy to the current view after a change of the consent choice. When events may now be sent and no view is timed, a view of the route last given to `startView` starts now, so its duration counts from this call. When they may not, the current view and the event buffer are dropped.
   */
  refreshView: () => void;
  /**
   * Flush: when events may be sent, send the current view's `view` event, when it has not been sent, and the buffered events in one request to the relay. The buffer is empty afterwards; when events may not be sent, it is emptied and nothing is sent.
   */
  submitAllEvents: () => void;
  /**
   * Clear the event buffer. The current view is kept.
   */
  resetAllEvents: () => void;
  /**
   * Report a change of the page's visibility, so that the view's duration counts only the time the page was visible.
   * @param visible - Whether the page is visible now
   */
  setPageVisible: (visible: boolean) => void;
};

/**
 * The keys of `TData` that are required, or `never` when every key is optional or there is none.
 */
type RequiredKeys<TData> = {
  [TKey in keyof TData]-?: Record<never, never> extends Pick<TData, TKey> ? never : TKey;
}[keyof TData];

/**
 * The data argument of a tracking call for the event `TName`: required when the event has at least one required attribute, optional when it has none.
 */
export type TrackingDataArgument<TName extends TrackingEventName> = [RequiredKeys<TrackingEventData<TName>>] extends [
  never
]
  ? [data?: TrackingEventData<TName>]
  : [data: TrackingEventData<TName>];
