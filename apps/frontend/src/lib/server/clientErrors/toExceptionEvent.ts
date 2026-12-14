/**
 * The mapping of a client error line's record to an `$exception` usage event, for an analytics provider that tracks errors.
 *
 * It copies a closed set of fields from the record, which the handler has already rebuilt from the scrubbed report: the error's type, message and path-only frames, the kind, the route id, the status of a navigation error and the two build ids. It adds nothing that identifies the visitor or the visit: the event has no visit id, so a provider gives it a fresh random id of its own.
 *
 * A record whose route is not a page of the apps has no app, which every usage event requires; it is not mapped, and stays in the server log only.
 */
import { ANALYTICS_APPS } from '#lib/analytics/modes.ts';
import { CLIENT_ERROR_LOG_MESSAGE } from '#lib/clientErrors/clientErrorReport.ts';
import type { LogRecord } from '@openvaa/app-shared';
import type { AnalyticsEvent } from '#lib/analytics/analyticsEvent.type.ts';
import type { AnalyticsApp } from '#lib/analytics/modes.ts';

/** The name of the event. */
const EXCEPTION_EVENT = '$exception';

/** One line of the record's stack: a function name, possibly empty, a path, the line and the column. */
const FRAME_LINE = /^(.*) (\/\S+):(\d+):(\d+)$/;

/**
 * Map a client error record to an `$exception` event. Pure: it reads no clock, never throws and does not change its input.
 *
 * @param record - A record the client error handler wrote.
 * @returns The event, or `undefined` for a record that is not a client error line or has no app.
 */
export function toExceptionEvent(record: LogRecord): AnalyticsEvent<typeof EXCEPTION_EVENT> | undefined {
  if (record.msg !== CLIENT_ERROR_LOG_MESSAGE || record.err === undefined) return undefined;
  const attributes = record.attributes ?? {};
  const app = attributes.app;
  if (!isAnalyticsApp(app)) return undefined;

  const frames = parseFrames(record.err.stack);
  const exception: Record<string, JSONData> = {
    type: record.err.type,
    value: record.err.message,
    mechanism: { handled: false, synthetic: false },
    ...(frames.length === 0 ? {} : { stacktrace: { type: 'raw', frames } })
  };
  return {
    name: EXCEPTION_EVENT,
    time: record.time,
    app,
    attributes: {
      $exception_list: [exception],
      $exception_level: 'error',
      kind: toJson(attributes.kind),
      routeId: toJson(attributes.routeId),
      ...(attributes.status === undefined ? {} : { status: toJson(attributes.status) }),
      build: toJson(attributes.build),
      clientBuild: toJson(attributes.clientBuild)
    }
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
 * A record attribute as a JSON value: a string, a number or `null`; anything else becomes `null`.
 *
 * @param value - The attribute.
 */
function toJson(value: unknown): string | number | null {
  return typeof value === 'string' || typeof value === 'number' ? value : null;
}

/**
 * Parse the record's stack into PostHog's raw frames, skipping any line that does not have the frame form.
 *
 * @param stack - The record's stack, one `function path:line:column` per line.
 */
function parseFrames(stack: string | undefined): Array<JSONData> {
  if (stack === undefined) return [];
  const frames = new Array<JSONData>();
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
