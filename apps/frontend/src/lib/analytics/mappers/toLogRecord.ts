/**
 * The mapping of a usage event to the application's own structured log record.
 *
 * The record's message is the event name, which is one of a closed set of constants, so a log store can key on it. The envelope members are namespaced (`openvaa.app`, `openvaa.usage`, `openvaa.project`, `openvaa.host`, `session.id`, `openvaa.testCondition`, `openvaa.trackingId`) so that they cannot collide with a payload attribute, and they are written after the payload attributes, so an attribute of the same name cannot replace them.
 */
import type { LogRecord } from '@openvaa/app-shared';
import type { AnalyticsEvent } from '../analyticsEvent.type';

/**
 * Map a usage event to an `info` log record. Pure: it reads no clock and does not change its input.
 *
 * @param event - The event as the relay keeps it.
 * @returns The record, with every payload attribute in `attributes`, followed by the app, the usage, the project, the host, and the visit id, the test condition and the tracking id when present.
 */
export function toLogRecord(event: AnalyticsEvent): LogRecord {
  return {
    level: 30,
    severityText: 'INFO',
    time: event.time,
    msg: event.name,
    attributes: {
      ...event.attributes,
      'openvaa.app': event.app,
      'openvaa.usage': event.usage,
      'openvaa.project': event.project,
      'openvaa.host': event.host,
      ...(event.visitId === undefined ? {} : { 'session.id': event.visitId }),
      ...(event.testCondition === undefined ? {} : { 'openvaa.testCondition': event.testCondition }),
      ...(event.trackingId === undefined ? {} : { 'openvaa.trackingId': event.trackingId })
    }
  };
}
