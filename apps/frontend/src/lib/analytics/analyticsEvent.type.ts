import type { EXCEPTION_EVENT, ExceptionEventAttributes } from './events.schema';
import type { AnalyticsApp } from './modes';

/**
 * One usage event in the shape the relay keeps it in, before it is mapped to any provider's format.
 *
 * @typeParam TName - The event name, narrowed by the vocabulary that admits it.
 * @typeParam TAttributes - The event's attributes, narrowed by the vocabulary that admits them.
 */
export type AnalyticsEvent<
  TName extends string = string,
  TAttributes extends Record<string, JSONData> = Record<string, JSONData>
> = {
  /** The event name. */
  name: TName;
  /** Epoch milliseconds, as stamped by the relay. */
  time: number;
  /** The app the event belongs to, derived from the route id of the view it belongs to. */
  app: AnalyticsApp;
  /** The visit id, present only when the event may carry it. */
  visitId?: string;
  /** The test condition of the visitor's tab, present on every kept event but the pageview when the batch carried one. */
  testCondition?: string;
  /** The research tracking id of the visitor's tab, present on every kept event but the pageview when the batch carried one. */
  trackingId?: string;
  /** The event's attributes, as its vocabulary entry admits them. */
  attributes: TAttributes;
};

/** The `$exception` event the server builds from a client error report. It never has a visit id, a test condition or a tracking id. */
export type ExceptionEvent = Omit<
  AnalyticsEvent<typeof EXCEPTION_EVENT, ExceptionEventAttributes>,
  'visitId' | 'testCondition' | 'trackingId'
>;
