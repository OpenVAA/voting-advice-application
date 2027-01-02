import type { ResearchFields } from './batch.schema';
import type { EXCEPTION_EVENT, ExceptionEventAttributes } from './events.schema';
import type { AnalyticsApp, AnalyticsUsage } from './modes';

/**
 * One usage event in the shape the relay keeps it in, before it is mapped to any provider's format.
 *
 * @typeParam TName - The event name, narrowed by the vocabulary that admits it.
 * @typeParam TAttributes - The event's attributes, narrowed by the vocabulary that admits them.
 */
export type AnalyticsEvent<
  TName extends string = string,
  TAttributes extends Record<string, JSONData> = Record<string, JSONData>
> = UntaggedEvent<TName, TAttributes> & EventTags;

/** The `$exception` event the server builds from a client error report. It never has a visit id, a test condition or a tracking id. */
export type ExceptionEvent = UntaggedEvent<typeof EXCEPTION_EVENT, ExceptionEventAttributes>;

/**
 * What ties an event to a visit or to a study. The research fields are present on every kept event but the pageview when the batch carried them.
 */
export type EventTags = {
  /** The visit id, present only when the event may carry it. */
  visitId?: string;
} & ResearchFields;

/**
 * An event with no {@link EventTags}: what every event has.
 *
 * @typeParam TName - The event name.
 * @typeParam TAttributes - The event's attributes.
 */
export type UntaggedEvent<TName extends string, TAttributes extends Record<string, JSONData>> = {
  /** The event name. */
  name: TName;
  /** Epoch milliseconds, as stamped by the relay. */
  time: number;
  /** The app the event belongs to, derived from the route id of the view it belongs to. */
  app: AnalyticsApp;
  /** Whose use the event records, as the browser said it. */
  usage: AnalyticsUsage;
  /** The id of the project the server serves. Set by the server, never taken from the browser. */
  project: string;
  /** The host the server served the request on. Set by the server, never taken from the browser. */
  host: string;
  /** The event's attributes, as its vocabulary entry admits them. */
  attributes: TAttributes;
};
