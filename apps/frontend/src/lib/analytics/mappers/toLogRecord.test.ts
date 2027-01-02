import { describe, expect, it } from 'vitest';
import { toLogRecord } from './toLogRecord';
import { SAMPLE_ID, SAMPLE_VISIT_ID, VALID_EVENTS } from '../events.fixtures';
import { EVENT_NAMES } from '../events.schema';
import type { AnalyticsEvent } from '../analyticsEvent.type';
import type { EventName } from '../events.schema';

/** A fixed relay time, so every expected value is a literal. */
const FIXED_TIME = 1_792_400_000_123;

/** The project and host every event is stamped with. */
const STAMP = { project: '00000000-0000-0000-0000-0000000000c1', host: 'vaa.example.org' };

/**
 * Turn a wire sample of the vocabulary into the event the relay keeps, with a fixed time, app, project and host.
 *
 * @param name - The name of the sample.
 * @returns The event, carrying the sample's visit id when the sample has one.
 */
function eventOf(name: EventName): AnalyticsEvent {
  const sample: { name: string; visitId?: string; attributes: Record<string, JSONData> } = VALID_EVENTS[name];
  const event: AnalyticsEvent = {
    name: sample.name,
    time: FIXED_TIME,
    app: 'voter',
    usage: 'public',
    ...STAMP,
    attributes: sample.attributes
  };
  if (sample.visitId !== undefined) event.visitId = sample.visitId;
  return event;
}

/** Values under the names of the envelope members, as an event's attributes could hold them. */
const FORGED_ENVELOPE = {
  'openvaa.project': 'zz9plural-forged-project',
  'openvaa.host': 'zz9plural-forged-host',
  'openvaa.app': 'zz9plural-forged-app',
  'openvaa.usage': 'zz9plural-forged-usage'
};

/** An event whose attributes hold the forged envelope values. */
function forgedEvent(): AnalyticsEvent {
  const event = eventOf('answer');
  return { ...event, attributes: { ...event.attributes, ...FORGED_ENVELOPE } };
}

describe('toLogRecord', () => {
  it('maps a sensitive event with a visit id to an info record carrying the app, the id and the payload', () => {
    expect(toLogRecord(eventOf('answer'))).toEqual({
      level: 30,
      severityText: 'INFO',
      time: FIXED_TIME,
      msg: 'answer',
      attributes: {
        'openvaa.app': 'voter',
        'openvaa.usage': 'public',
        'openvaa.project': STAMP.project,
        'openvaa.host': STAMP.host,
        'session.id': SAMPLE_VISIT_ID,
        questionId: SAMPLE_ID,
        value: 'choice_1,choice_3'
      }
    });
  });

  it('maps a non-sensitive event with no visit id to a record with no session.id key', () => {
    const record = toLogRecord({ ...eventOf('pageview'), app: 'contestant', usage: 'preview' });
    expect(record.msg).toBe('pageview');
    expect(record.attributes).toEqual({
      'openvaa.app': 'contestant',
      'openvaa.usage': 'preview',
      'openvaa.project': STAMP.project,
      'openvaa.host': STAMP.host,
      params: VALID_EVENTS.pageview.attributes.params,
      duration: 12_300
    });
    expect(record.attributes).not.toHaveProperty(['session.id']);
  });

  it('carries the test condition and the tracking id under namespaced keys when the event has them', () => {
    const record = toLogRecord({ ...eventOf('menu_open'), testCondition: 'B', trackingId: 'r_123' });
    expect(record.attributes).toEqual({
      'openvaa.app': 'voter',
      'openvaa.usage': 'public',
      'openvaa.project': STAMP.project,
      'openvaa.host': STAMP.host,
      'session.id': SAMPLE_VISIT_ID,
      'openvaa.testCondition': 'B',
      'openvaa.trackingId': 'r_123'
    });
  });

  it('adds no research key to an event without the fields', () => {
    const record = toLogRecord(eventOf('menu_open'));
    expect(record.attributes).not.toHaveProperty(['openvaa.testCondition']);
    expect(record.attributes).not.toHaveProperty(['openvaa.trackingId']);
  });

  it('writes the envelope app, usage, project and host whatever the attributes hold under those names', () => {
    expect(toLogRecord(forgedEvent()).attributes).toMatchObject({
      'openvaa.app': 'voter',
      'openvaa.usage': 'public',
      'openvaa.project': STAMP.project,
      'openvaa.host': STAMP.host
    });
  });

  it('does not change the event it maps', () => {
    const event = eventOf('answer');
    const before = structuredClone(event);
    toLogRecord(event);
    expect(event).toEqual(before);
  });

  describe.each(EVENT_NAMES.map((name) => [name]))('the event %s', (name) => {
    it('maps to an info record named by the event, holding every payload attribute', () => {
      const event = eventOf(name);
      const record = toLogRecord(event);
      expect(record.level).toBe(30);
      expect(record.severityText).toBe('INFO');
      expect(record.time).toBe(FIXED_TIME);
      expect(record.msg).toBe(name);
      expect(record.attributes).toMatchObject({
        ...event.attributes,
        'openvaa.app': 'voter',
        'openvaa.usage': 'public',
        'openvaa.project': STAMP.project,
        'openvaa.host': STAMP.host
      });
      if (event.visitId === undefined) expect(record.attributes).not.toHaveProperty(['session.id']);
      else expect(record.attributes).toHaveProperty(['session.id'], event.visitId);
    });
  });
});
