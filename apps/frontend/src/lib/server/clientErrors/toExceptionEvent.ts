/**
 * The mapping of a client error line's record to an `$exception` usage event, for an analytics provider that tracks errors.
 *
 * It copies a closed set of fields from the record, which the handler has already rebuilt from the scrubbed report: the error's type, message and path-only frames, the kind, the route id, the status of a navigation error and the two build ids. The event's project and host are the stamp its caller hands it. It adds nothing that identifies the visitor or the visit: the event has no visit id, so a provider gives it a fresh random id of its own.
 *
 * A record whose route is not a page of the apps has no app, which every usage event requires; it is not mapped, and stays in the server log only. Nor is a record that does not say whose use of the apps the error was met in, which every usage event requires too. Nor is a record whose attributes fall outside {@link ExceptionEventAttributesSchema}.
 */
import { EXCEPTION_EVENT, ExceptionEventAttributesSchema } from '#lib/analytics/events.schema.ts';
import { ANALYTICS_APPS, ANALYTICS_USAGES } from '#lib/analytics/modes.ts';
import { CLIENT_ERROR_LOG_MESSAGE } from '#lib/clientErrors/clientErrorReport.ts';
import type { LogRecord } from '@openvaa/app-shared';
import type { ExceptionEvent } from '#lib/analytics/analyticsEvent.type.ts';
import type { ExceptionFrame } from '#lib/analytics/events.schema.ts';
import type { AnalyticsApp, AnalyticsUsage } from '#lib/analytics/modes.ts';
import type { EventStamp } from '#lib/server/analytics/stamp.ts';

/** One line of the record's stack: a function name, possibly empty, a path, the line and the column. */
const FRAME_LINE = /^(.*) (\/\S+):(\d+):(\d+)$/;

/**
 * Map a client error record to an `$exception` event. Pure: it reads no clock, never throws and does not change its input.
 *
 * @param record - A record the client error handler wrote.
 * @param stamp - The project and host of the request the record was written for.
 * @returns The event, carrying the stamp, or `undefined` for a record that is not a client error line, has no app or no usage, or has attributes outside the event's vocabulary.
 */
export function toExceptionEvent(record: LogRecord, stamp: EventStamp): ExceptionEvent | undefined {
  if (record.msg !== CLIENT_ERROR_LOG_MESSAGE || record.err === undefined) return undefined;
  const attributes = record.attributes ?? {};
  const { app, usage } = attributes;
  if (!isAnalyticsApp(app) || !isAnalyticsUsage(usage)) return undefined;

  const frames = parseFrames(record.err.stack);
  const parsed = ExceptionEventAttributesSchema.safeParse({
    $exception_list: [
      {
        type: record.err.type,
        value: record.err.message,
        mechanism: { handled: false, synthetic: false },
        ...(frames.length === 0 ? {} : { stacktrace: { type: 'raw', frames } })
      }
    ],
    $exception_level: 'error',
    kind: attributes.kind,
    routeId: attributes.routeId,
    ...(attributes.status === undefined ? {} : { status: attributes.status }),
    build: attributes.build,
    clientBuild: attributes.clientBuild
  });
  if (!parsed.success) return undefined;
  return {
    name: EXCEPTION_EVENT,
    time: record.time,
    app,
    usage,
    project: stamp.project,
    host: stamp.host,
    attributes: parsed.data
  };
}

/**
 * Whether a value is one of the apps.
 *
 * @param value - The record's `app` attribute.
 */
function isAnalyticsApp(value: unknown): value is AnalyticsApp {
  return typeof value === 'string' && (ANALYTICS_APPS as ReadonlyArray<string>).includes(value);
}

/**
 * Whether a value is one of the usages.
 *
 * @param value - The record's `usage` attribute.
 */
function isAnalyticsUsage(value: unknown): value is AnalyticsUsage {
  return typeof value === 'string' && (ANALYTICS_USAGES as ReadonlyArray<string>).includes(value);
}

/**
 * Parse the record's stack into PostHog's raw frames, skipping any line that does not have the frame form.
 *
 * @param stack - The record's stack, one `function path:line:column` per line.
 */
function parseFrames(stack: string | undefined): Array<ExceptionFrame> {
  if (stack === undefined) return [];
  const frames = new Array<ExceptionFrame>();
  for (const line of stack.split('\n')) {
    const match = FRAME_LINE.exec(line);
    if (match === null) continue;
    const [, name, filename, lineno, colno] = match;
    frames.push({
      platform: 'web:javascript',
      function: name === '' ? '?' : name,
      filename,
      lineno: Number(lineno),
      colno: Number(colno),
      in_app: true
    });
  }
  return frames;
}
