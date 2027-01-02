import { describe, expect, it } from 'vitest';
import { VALID_EXCEPTION_EVENT } from '#lib/analytics/events.fixtures.ts';
import { EventSchema, ExceptionEventAttributesSchema } from '#lib/analytics/events.schema.ts';
import { CLIENT_ERROR_DROPPED_LOG_MESSAGE, CLIENT_ERROR_LOG_MESSAGE } from '#lib/clientErrors/clientErrorReport.ts';
import { toExceptionEvent } from './toExceptionEvent';
import type { LogRecord } from '@openvaa/app-shared';
import type { EventStamp } from '#lib/server/analytics/stamp.ts';

/**
 * The mapping of a client error line's record to an `$exception` event: the closed set of properties it copies, the frames it parses, and the records it does not map.
 */

/** A voter error record with two frames, as the handler writes it. */
const RECORD: LogRecord = {
  level: 50,
  severityText: 'ERROR',
  time: 1_792_400_000_000,
  msg: CLIENT_ERROR_LOG_MESSAGE,
  err: { type: 'TypeError', message: 'x is not a function', stack: 'fn /_app/x.js:2:3\nnew Foo /_app/y.js:10:20' },
  attributes: {
    kind: 'error',
    app: 'voter',
    routeId: '/(voters)/elections',
    usage: 'preview',
    build: 'server-1',
    clientBuild: 'client-1'
  }
};

/** The project and host the event is stamped with. */
const STAMP: EventStamp = { project: '00000000-0000-0000-0000-0000000000c1', host: 'vaa.example.org' };

describe('toExceptionEvent', () => {
  it('maps a voter error record to an $exception event with a closed set of properties', () => {
    const event = toExceptionEvent(RECORD, STAMP);
    expect(event).toMatchObject({ name: '$exception', time: RECORD.time, app: 'voter', usage: 'preview', ...STAMP });
    expect(event).not.toHaveProperty('visitId');
    expect(Object.keys(event!.attributes).sort()).toEqual([
      '$exception_level',
      '$exception_list',
      'build',
      'clientBuild',
      'kind',
      'routeId'
    ]);
    expect(event!.attributes).toMatchObject({
      $exception_level: 'error',
      kind: 'error',
      routeId: '/(voters)/elections',
      build: 'server-1',
      clientBuild: 'client-1'
    });
    expect(event!.attributes.$exception_list).toEqual([
      {
        type: 'TypeError',
        value: 'x is not a function',
        mechanism: { handled: false, synthetic: false },
        stacktrace: {
          type: 'raw',
          frames: [
            { platform: 'web:javascript', function: 'fn', filename: '/_app/x.js', lineno: 2, colno: 3, in_app: true },
            {
              platform: 'web:javascript',
              function: 'new Foo',
              filename: '/_app/y.js',
              lineno: 10,
              colno: 20,
              in_app: true
            }
          ]
        }
      }
    ]);
  });

  it('keeps the status of a navigation record', () => {
    const event = toExceptionEvent(
      { ...RECORD, attributes: { ...RECORD.attributes, kind: 'navigation', status: 503 } },
      STAMP
    );
    expect(event!.attributes.status).toBe(503);
  });

  it('builds the event of the vocabulary fixture from the matching record', () => {
    const event = toExceptionEvent(
      {
        ...RECORD,
        attributes: { ...RECORD.attributes, kind: 'navigation', status: 503, usage: 'public' }
      },
      STAMP
    );
    expect(event).toEqual(VALID_EXCEPTION_EVENT);
    expect(ExceptionEventAttributesSchema.safeParse(event!.attributes).success).toBe(true);
  });

  it('maps nothing for a record whose attributes are outside the vocabulary', () => {
    expect(
      toExceptionEvent({ ...RECORD, attributes: { ...RECORD.attributes, kind: 'unknown' } }, STAMP)
    ).toBeUndefined();
    expect(toExceptionEvent({ ...RECORD, attributes: { ...RECORD.attributes, build: 7 } }, STAMP)).toBeUndefined();
  });

  it('is refused by the vocabulary the relay admits from browsers', () => {
    const { name, attributes } = VALID_EXCEPTION_EVENT;
    expect(EventSchema.safeParse({ name, ago: 0, attributes }).success).toBe(false);
  });

  it('gives a record without a stack no stacktrace', () => {
    const event = toExceptionEvent({ ...RECORD, err: { type: 'Error', message: '' } }, STAMP);
    const [exception] = event!.attributes.$exception_list as Array<Record<string, unknown>>;
    expect(exception).not.toHaveProperty('stacktrace');
  });

  it('names an anonymous frame ?', () => {
    const event = toExceptionEvent(
      { ...RECORD, err: { type: 'TypeError', message: '', stack: ' /_app/x.js:1:2' } },
      STAMP
    );
    const [exception] = event!.attributes.$exception_list as Array<{
      stacktrace: { frames: Array<{ function: string }> };
    }>;
    expect(exception.stacktrace.frames[0].function).toBe('?');
  });

  it('maps nothing for a record without an app', () => {
    expect(
      toExceptionEvent({ ...RECORD, attributes: { ...RECORD.attributes, app: null, routeId: null } }, STAMP)
    ).toBeUndefined();
  });

  it('maps nothing for the drop-count line', () => {
    expect(
      toExceptionEvent(
        {
          level: 40,
          severityText: 'WARN',
          time: 1,
          msg: CLIENT_ERROR_DROPPED_LOG_MESSAGE,
          attributes: { dropped: 3 }
        },
        STAMP
      )
    ).toBeUndefined();
  });
});
