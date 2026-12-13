/**
 * The relay: the one place a visitor's usage request is judged and turned into events.
 *
 * It is a function over the request and the configuration rather than a route, so that what it reads and what it keeps can be tested with no server. The route hands it the request and the server's own origin, and answers with the status it returns.
 *
 * ## What it reads
 *
 * Five request headers by name, `sec-gpc`, `sec-fetch-site`, `origin`, `content-type` and `content-length`, and the body; all but `sec-gpc` are read by `readSameOriginJson`, the preamble the relay and the client error handler share. No other header is read and no client address is taken, so the visitor's address, software and credentials never reach an event, a log record or a provider. No hash of anything is computed.
 *
 * ## What it keeps
 *
 * Only events rebuilt from the fields the closed vocabulary admits. The pageview is built here from the batch's route id and locale, its allowed parameters and a coarsened duration, and it never has a visit id. Every other event keeps its visit id only when the deployment's modes allow it and the visit id is a current UUIDv7, whatever the browser sent. Every event is given the project and the host the route's caller supplies; the relay reads no configuration and no part of the request for them.
 *
 * ## When it answers
 *
 * As soon as the events are in the queue. It never waits for a provider. A request that carries `Sec-GPC` is answered exactly like an accepted one, so the answer does not reveal that it was dropped.
 */
import { log } from '@openvaa/app-shared';
import { appOfRoute } from '#lib/analytics/appOfRoute.ts';
import { parseBatch } from '#lib/analytics/batch.schema.ts';
import {
  MAX_BODY_BYTES,
  MAX_PAGEVIEW_DURATION_MS,
  MAX_VISIT_ID_SKEW_MS,
  PAGEVIEW_DURATION_ROUNDING_MS
} from '#lib/analytics/constants.ts';
import { isSensitiveEvent } from '#lib/analytics/events.schema.ts';
import { allowedPageviewParams } from '#lib/analytics/pageviewRoutes.ts';
import { isUuidV7, uuidV7TimestampMs } from '#lib/analytics/uuidv7.ts';
import { readSameOriginJson } from '#lib/server/http/sameOriginJson.ts';
import type { AnalyticsEvent } from '#lib/analytics/analyticsEvent.type.ts';
import type { ResearchFields } from '#lib/analytics/batch.schema.ts';
import type { WireEvent } from '#lib/analytics/events.schema.ts';
import type { AnalyticsApp } from '#lib/analytics/modes.ts';
import type { AnalyticsConfig } from './config';

/** What the route hands the relay. */
export type RelayInput = {
  /** The incoming request. */
  request: Request;
  /** The server's own origin, e.g. `https://vaa.example.org`, against which the request's origin is checked. */
  origin: string;
  /** The id of the project the server serves, which every event of the request is stamped with. */
  project: string;
  /** The host the server serves the request on, which every event of the request is stamped with. */
  host: string;
};

/** What the relay may use from its surroundings. */
export type RelayDeps = {
  /** The resolved analytics configuration. */
  config: AnalyticsConfig;
  /** Puts events in the queue without waiting and returns how many were kept. */
  enqueue: (events: ReadonlyArray<AnalyticsEvent>) => number;
  /** The relay's clock in epoch milliseconds; `Date.now` by default. */
  now?: () => number;
};

/** The statuses the relay answers with: 204 accepted or dropped silently, 400 not a valid batch, 403 not same-origin, 413 too large, 415 not JSON. */
export type RelayStatus = 204 | 400 | 403 | 413 | 415;

/**
 * Judge one usage request and queue the events it carries.
 *
 * The steps run in order and each returns as soon as it decides: provider `none`, `Sec-GPC`, same origin, media type and size, the batch, the rebuilt events, the queue.
 *
 * @param input - The request, the server's own origin, and the project and host to stamp the events with.
 * @param deps - The configuration, the queue's `enqueue` and an optional clock.
 * @returns The status to answer with. It never throws for anything a client sends.
 */
export async function relay(
  { request, origin, project, host }: RelayInput,
  { config, enqueue, now = Date.now }: RelayDeps
): Promise<RelayStatus> {
  // Nothing is kept, so nothing of the request is read.
  if (config.provider === 'none') return 204;

  if (request.headers.get('sec-gpc') !== null) return 204;
  const body = await readSameOriginJson(request, origin, MAX_BODY_BYTES);
  if ('status' in body) return body.status;
  const batch = parseBatch(body.json);
  if (!batch.ok) return 400;

  const app = appOfRoute(batch.routeId);
  if (app === undefined) return 400;

  // The count only: a rejected event, its parse issues and the request stay out of the log.
  if (batch.dropped > 0) log.debug('Analytics relay dropped events that failed validation', { dropped: batch.dropped });
  if (batch.events.length === 0) return 204;

  const receivedAt = now();
  const context: BuildContext = {
    config,
    app,
    project,
    host,
    routeId: batch.routeId,
    locale: batch.locale,
    receivedAt
  };
  enqueue(batch.events.map((event) => buildEvent(event, context)));
  return 204;
}

/** What every event of one batch is built with. */
type BuildContext = {
  config: AnalyticsConfig;
  app: AnalyticsApp;
  project: string;
  host: string;
  routeId: string;
  locale: string;
  receivedAt: number;
} & ResearchFields;

/**
 * Rebuild one parsed event as the event the relay keeps.
 *
 * @param event - An event that passed the vocabulary.
 * @param context - The batch's configuration, app, project, host, route id, locale and receive time.
 */
function buildEvent(
  event: WireEvent,
  { config, app, project, host, routeId, locale, receivedAt }: BuildContext
): AnalyticsEvent {
  const time = receivedAt - event.ago;
  if (event.name === 'pageview') {
    return {
      name: event.name,
      time,
      app,
      project,
      host,
      attributes: {
        routeId,
        locale,
        duration: coarseDuration(event.attributes.duration),
        params: allowedPageviewParams(routeId, event.attributes.params)
      }
    };
  }
  const built: AnalyticsEvent = { name: event.name, time, app, project, host, attributes: { ...event.attributes } };
  const visitId = keptVisitId(event, config, receivedAt);
  if (visitId !== undefined) built.visitId = visitId;
  // Unlike the visit id, the research fields go on sensitive events and in visit-id mode none too; see phase 228.
  if (testCondition !== undefined) built.testCondition = testCondition;
  if (trackingId !== undefined) built.trackingId = trackingId;
  return built;
}

/**
 * The visit id an event may keep under the deployment's modes, whatever the browser decided.
 *
 * @param event - An event other than the pageview.
 * @param config - The configuration, for its two modes.
 * @param receivedAt - The relay's clock.
 * @returns The visit id, or `undefined` when the event has none or must not keep it.
 */
function keptVisitId(
  event: Exclude<WireEvent, { name: 'pageview' }>,
  config: AnalyticsConfig,
  receivedAt: number
): string | undefined {
  const { visitId } = event;
  if (visitId === undefined) return undefined;
  if (config.visitIdMode !== 'memory') return undefined;
  if (config.consentMode === 'free' && isSensitiveEvent(event.name)) return undefined;
  if (!isUuidV7(visitId)) return undefined;
  // A negated comparison, so that a NaN timestamp removes the visit id too.
  if (!(Math.abs(receivedAt - uuidV7TimestampMs(visitId)) <= MAX_VISIT_ID_SKEW_MS)) return undefined;
  return visitId;
}

/**
 * A pageview duration capped at the longest recorded and rounded down to the rounding step.
 *
 * @param duration - The visible milliseconds the browser reported.
 */
function coarseDuration(duration: number): number {
  const capped = Math.min(Math.max(0, duration), MAX_PAGEVIEW_DURATION_MS);
  return Math.floor(capped / PAGEVIEW_DURATION_ROUNDING_MS) * PAGEVIEW_DURATION_ROUNDING_MS;
}
