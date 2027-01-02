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
 * Only events rebuilt from the fields the closed vocabulary admits. The pageview is built here from the batch's route id and locale, its allowed parameters and a coarsened duration, and it never has a visit id. Every other event keeps its visit id only when the project's modes allow it, each mode the project stores or else the deployment's, and the visit id is a current UUIDv7, whatever the browser sent. Every other event also carries the batch's test condition and research tracking id when the batch has them, whatever the event's sensitivity and the visit-id mode; the pageview never does. Every event, the pageview included, carries the batch's `usage`. Every event is given the project and the host the route's caller supplies; the relay reads no configuration and no part of the request for them, and a request with no project keeps nothing. Nothing at all is kept for a project whose analytics switch is off, or whose stored settings have never been read; the server decides that from the project's settings, whatever the browser sent.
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
  PAGEVIEW_DURATION_ROUNDING_MS,
  SENSITIVE_EVENT_TIME_ROUNDING_MS
} from '#lib/analytics/constants.ts';
import { effectiveModes } from '#lib/analytics/effectiveProjection.ts';
import { isSensitiveEvent } from '#lib/analytics/events.schema.ts';
import { allowedPageviewParams } from '#lib/analytics/pageviewRoutes.ts';
import { isUuidV7, uuidV7TimestampMs } from '#lib/analytics/uuidv7.ts';
import { isSameOriginRequest, readSameOriginJson } from '#lib/server/http/sameOriginJson.ts';
import type { AnalyticsEvent } from '#lib/analytics/analyticsEvent.type.ts';
import type { ResearchFields } from '#lib/analytics/batch.schema.ts';
import type { ProjectAnalyticsSettings } from '#lib/analytics/effectiveProjection.ts';
import type { WireEvent } from '#lib/analytics/events.schema.ts';
import type { AnalyticsApp, AnalyticsUsage } from '#lib/analytics/modes.ts';
import type { AnalyticsConfig } from './config';
import type { EventStamp } from './stamp';

/** What the route hands the relay. */
export type RelayInput = {
  /** The incoming request. */
  request: Request;
  /** The server's own origin, e.g. `https://vaa.example.org`, against which the request's origin is checked. */
  origin: string;
  /** The project and host every event of the request is stamped with; `undefined` when the request has no project, which the relay drops. */
  stamp: EventStamp | undefined;
};

/** What the relay may use from its surroundings. */
export type RelayDeps = {
  /** The resolved analytics configuration. */
  config: AnalyticsConfig;
  /** Puts events in the queue without waiting and returns how many were kept. */
  enqueue: (events: ReadonlyArray<AnalyticsEvent>) => number;
  /**
   * The stored analytics settings of the project a request is stamped with: its switch and its consent and visit-id modes. It never rejects.
   * @returns The settings, or `undefined` while none has ever been read for the project, in which case the relay keeps nothing.
   */
  settingsFor: (project: string) => Promise<ProjectAnalyticsSettings | undefined>;
  /** The relay's clock in epoch milliseconds; `Date.now` by default. */
  now?: () => number;
};

/** The statuses the relay answers with: 204 accepted or dropped silently, 400 not a valid batch, 403 not same-origin, 413 too large, 415 not JSON. */
export type RelayStatus = 204 | 400 | 403 | 413 | 415;

/**
 * Judge one usage request and queue the events it carries.
 *
 * The steps run in order and each returns as soon as it decides: provider `none`, `Sec-GPC`, same origin, a request with no project, the project's analytics switch, media type and size, the batch, the rebuilt events, the queue. The two header checks come before the switch because they read no body and no project state, so a request they refuse waits on no settings read.
 *
 * @param input - The request, the server's own origin, and the stamp of its events.
 * @param deps - The configuration, the queue's `enqueue`, the project's stored analytics settings and an optional clock.
 * @returns The status to answer with. It never throws for anything a client sends.
 */
export async function relay(
  { request, origin, stamp }: RelayInput,
  { config, enqueue, settingsFor, now = Date.now }: RelayDeps
): Promise<RelayStatus> {
  // Nothing is kept, so nothing of the request is read.
  if (config.provider === 'none') return 204;

  const { headers } = request;
  if (headers.get('sec-gpc') !== null) return 204;
  if (!isSameOriginRequest(headers, origin)) return 403;

  // A request served for no project has no project to stamp or settings to read, so nothing more of it is read.
  if (!stamp) return 204;

  // A project with analytics off, or whose settings are not known, keeps nothing, so nothing more of the request is read.
  const projectSettings = await settingsFor(stamp.project);
  if (projectSettings === undefined || projectSettings.enabled === false) return 204;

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
    config: { ...config, ...effectiveModes(config, projectSettings) },
    app,
    ...stamp,
    routeId: batch.routeId,
    locale: batch.locale,
    usage: batch.usage,
    testCondition: batch.testCondition,
    trackingId: batch.trackingId,
    receivedAt
  };
  enqueue(batch.events.map((event) => buildEvent(event, context)));
  return 204;
}

/** What every event of one batch is built with. */
type BuildContext = {
  /** The deployment's configuration with the project's stored modes applied. */
  config: AnalyticsConfig;
  app: AnalyticsApp;
  project: string;
  host: string;
  routeId: string;
  locale: string;
  usage: AnalyticsUsage;
  receivedAt: number;
} & ResearchFields;

/**
 * Rebuild one parsed event as the event the relay keeps.
 *
 * @param event - An event that passed the vocabulary.
 * @param context - The batch's effective configuration, app, project, host, route id, locale, usage, research fields and receive time.
 */
function buildEvent(
  event: WireEvent,
  { config, app, project, host, routeId, locale, usage, testCondition, trackingId, receivedAt }: BuildContext
): AnalyticsEvent {
  const time = receivedAt - event.ago;
  if (event.name === 'pageview') {
    return {
      name: event.name,
      time,
      app,
      usage,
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
  const coarse = config.consentMode === 'free' && isSensitiveEvent(event.name);
  const built: AnalyticsEvent = {
    name: event.name,
    time: coarse ? Math.floor(time / SENSITIVE_EVENT_TIME_ROUNDING_MS) * SENSITIVE_EVENT_TIME_ROUNDING_MS : time,
    app,
    usage,
    project,
    host,
    attributes: { ...event.attributes }
  };
  const visitId = keptVisitId(event, config, receivedAt);
  if (visitId !== undefined) built.visitId = visitId;
  // Unlike the visit id, the research fields go on sensitive events and in visit-id mode none too; see phase 228.
  if (testCondition !== undefined) built.testCondition = testCondition;
  if (trackingId !== undefined) built.trackingId = trackingId;
  return built;
}

/**
 * The visit id an event may keep under the project's effective modes, whatever the browser decided.
 *
 * @param event - An event other than the pageview.
 * @param config - The effective configuration, for its two modes.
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
