import { describe, expect, it } from 'vitest';
import {
  keptMessage,
  parseWireReport,
  redactMessage,
  safeBuild,
  safeErrorType,
  safeFrames,
  safeRouteId
} from './scrub';

/**
 * The scrubber reduces a reported error to the closed vocabulary. Each case feeds it a value holding personal data, or a shape outside the vocabulary, and checks what survives.
 */

describe('redactMessage', () => {
  it('replaces a quoted name and a URL with its query and fragment', () => {
    const redacted = redactMessage('Cannot read "Matti Meikäläinen" at https://vaa.example/x?email=a@b.fi#k');
    expect(redacted).toContain('[value]');
    expect(redacted).toContain('[url]');
    for (const leaked of ['Matti', 'Meikäläinen', 'https', '?', 'email=', '#k']) expect(redacted).not.toContain(leaked);
  });

  it.each([
    ['an email address', 'sent to matti.meikalainen@example.org failed', '[email]', 'matti.meikalainen'],
    ['a JWT', 'bad token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl here', '[token]', 'eyJ'],
    [
      'a long opaque run',
      'sb-access-token abcdefghijklmnopqrstuvwxyz0123',
      '[token]',
      'abcdefghijklmnopqrstuvwxyz0123'
    ],
    ['a UUID', 'no row 3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b', '[id]', '3f2b8c1e'],
    ['a postcode', 'postcode 00100 unknown', '[number]', '00100'],
    ['a phone number', 'call +358401234567', '[number]', '358401234567'],
    ['a single-quoted span', "property 'Mannerheimintie 1' of undefined", '[value]', 'Mannerheimintie'],
    ['a backtick-quoted span', 'unexpected `Kyllä` here', '[value]', 'Kyllä']
  ])('replaces %s', (_name, message, placeholder, leaked) => {
    const redacted = redactMessage(message);
    expect(redacted).toContain(placeholder);
    expect(redacted).not.toContain(leaked);
  });

  it('cuts a long message to 300 characters', () => {
    expect(redactMessage('x '.repeat(500))).toHaveLength(300);
  });

  it('treats a value that is not a string as empty', () => {
    expect(redactMessage(42 as unknown as string)).toBe('');
  });
});

describe('keptMessage', () => {
  it('drops the message of an application error class', () => {
    expect(keptMessage('Error', 'Answer to q1 was Matti')).toBeUndefined();
    expect(keptMessage('DOMException', 'The operation was aborted for Matti')).toBeUndefined();
  });

  it('keeps an engine message', () => {
    expect(keptMessage('TypeError', 'x is not a function')).toBe('x is not a function');
  });

  it('keeps the probe message verbatim', () => {
    expect(keptMessage('TypeError', 'probe abcdefghijkl')).toBe('probe abcdefghijkl');
  });

  it('redacts an engine message', () => {
    expect(keptMessage('TypeError', 'Cannot read "Matti"')).toBe('Cannot read [value]');
  });

  it('keeps only the first line of an engine message', () => {
    expect(keptMessage('TypeError', 'bad\n    at Matti Meikalainen (/_app/x.js:1:1)')).toBe('bad');
  });

  it('keeps nothing for a message that is not a string', () => {
    expect(keptMessage('TypeError', undefined)).toBeUndefined();
    expect(keptMessage('TypeError', { name: 'Matti' })).toBeUndefined();
  });
});

describe('safeErrorType', () => {
  it.each([
    ['TypeError', 'TypeError'],
    ['ProbeAbcdefghijklError', 'ProbeAbcdefghijklError'],
    ['matti meikäläinen', 'Error'],
    [`A${'b'.repeat(64)}`, 'Error'],
    [undefined, 'Error']
  ])('maps %s to %s', (input, expected) => {
    expect(safeErrorType(input)).toBe(expected);
  });
});

describe('safeFrames', () => {
  it('keeps at most five frames', () => {
    const frames = Array.from({ length: 8 }, (_, i) => `fn${i} /_app/x.js:${i + 1}:1`);
    expect(safeFrames(frames)).toEqual(frames.slice(0, 5));
  });

  it.each([
    ['a query', 'fn /_app/x.js?v=1:1:1'],
    ['a fragment', 'fn /_app/x.js#a:1:1'],
    ['a URL instead of a path', 'fn https://vaa.example/_app/x.js:1:1'],
    ['a two-word name', 'Matti Meikalainen /_app/x.js:1:1'],
    ['an over-long frame', `fn /${'a'.repeat(140)}/${'b'.repeat(140)}.js:1:1`]
  ])('drops a frame with %s', (_name, frame) => {
    expect(safeFrames([frame, 'kept /_app/y.js:2:3'])).toEqual(['kept /_app/y.js:2:3']);
  });

  it.each(['new Foo /_app/x.js:1:1', 'async load /_app/x.js:1:1', ' /_app/x.js:1:1'])('keeps %j', (frame) => {
    expect(safeFrames([frame])).toEqual([frame]);
  });

  it.each([
    ['the page path with an entity id', ' /en/contestant/candidate/0b7c5c1e-3f6a-4d2b-9a8e-1c2d3e4f5a6b:31:12'],
    ['a page path with an email-like segment', 'start /en/contestant/matti@example.fi:1:1'],
    ['a path ending in no script extension', 'fn /_app/immutable/x.css:1:1']
  ])('drops a frame at %s', (_name, frame) => {
    expect(safeFrames([frame, 'kept /_app/y.js:2:3'])).toEqual(['kept /_app/y.js:2:3']);
  });

  it('keeps a script frame intact', () => {
    const frames = [
      'start /_app/immutable/entry/start.CAbc12de.js:1:2048',
      'load /node_modules/@sveltejs/kit/src/runtime/client/client.js:10:5',
      'f /@fs/home/user/vaa/packages/data/dist/index.mjs:3:4',
      'g /src/routes/contestant/[id]/+page.svelte:7:8',
      'h /src/lib/x.ts:9:10'
    ];
    expect(safeFrames(frames)).toEqual(frames);
  });

  it('redacts an id, an email and a token in a script path, and scrubs its own output unchanged', () => {
    const frames = [
      'f /_app/0b7c5c1e-3f6a-4d2b-9a8e-1c2d3e4f5a6b/x.js:1:1',
      'g /a/matti@example.fi/x.js:1:1',
      'h /a/eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl/x.js:1:1'
    ];
    const kept = safeFrames(frames);
    expect(kept).toEqual(['f /_app/[id]/x.js:1:1', 'g /a/[email]/x.js:1:1', 'h /a/[token]/x.js:1:1']);
    expect(safeFrames(kept)).toEqual(kept);
  });

  it('keeps nothing from a value that is not an array of strings', () => {
    expect(safeFrames('fn /_app/x.js:1:1')).toEqual([]);
    expect(safeFrames([1, null, {}])).toEqual([]);
  });
});

describe('safeRouteId', () => {
  it.each([
    ['/(voters)/elections', '/(voters)/elections'],
    ['/contestant/(protected)', '/contestant/(protected)'],
    ['/en/elections', null],
    ['/(voters)/elections?x=1', null],
    [null, null],
    ['constructor', null]
  ])('maps %s to %s', (input, expected) => {
    expect(safeRouteId(input)).toBe(expected);
  });
});

describe('safeBuild', () => {
  it.each([
    ['1a2b3c4', '1a2b3c4'],
    ['a b', null],
    ['a'.repeat(65), null],
    [7, null]
  ])('maps %s to %s', (input, expected) => {
    expect(safeBuild(input)).toBe(expected);
  });
});

describe('parseWireReport', () => {
  const valid = {
    kind: 'error',
    routeId: '/(voters)/elections',
    build: '1a2b3c4',
    error: { type: 'TypeError', message: 'x is not a function', frames: ['fn /_app/x.js:1:1'] }
  };

  it('accepts the documented shape', () => {
    expect(parseWireReport(valid)).toEqual({ ok: true, report: valid });
  });

  it('accepts a navigation report with a 5xx status', () => {
    const result = parseWireReport({ ...valid, kind: 'navigation', status: 503 });
    expect(result.ok).toBe(true);
  });

  it('keeps the usage', () => {
    expect(parseWireReport({ ...valid, usage: 'preview' })).toEqual({
      ok: true,
      report: { ...valid, usage: 'preview' }
    });
  });

  it('keeps the forward only when the browser allowed it', () => {
    expect(parseWireReport({ ...valid, forward: true })).toEqual({ ok: true, report: { ...valid, forward: true } });
    expect(parseWireReport({ ...valid, forward: false })).toEqual({ ok: true, report: valid });
  });

  it('returns every field scrubbed', () => {
    const result = parseWireReport({
      kind: 'rejection',
      routeId: '/en/elections?email=a@b.fi',
      build: 'a b',
      error: {
        type: 'Error',
        message: 'Matti Meikäläinen',
        frames: ['Matti Meikalainen /_app/x.js:1:1', 'fn /_app/x.js?v=1:1:1']
      }
    });
    expect(result).toEqual({
      ok: true,
      report: { kind: 'rejection', routeId: null, build: null, error: { type: 'Error', frames: [] } }
    });
  });

  it.each([
    ['an unknown top-level key', { ...valid, url: '/en/elections' }],
    ['an unknown error key', { ...valid, error: { ...valid.error, stack: 'x' } }],
    ['a kind outside the three', { ...valid, kind: 'warning' }],
    ['a status on a non-navigation kind', { ...valid, status: 500 }],
    ['a status outside 500-599', { ...valid, kind: 'navigation', status: 404 }],
    ['a fractional status', { ...valid, kind: 'navigation', status: 500.5 }],
    ['an over-long route id', { ...valid, routeId: `/${'a'.repeat(300)}` }],
    ['an over-long message', { ...valid, error: { ...valid.error, message: 'a'.repeat(3000) } }],
    ['too many frames', { ...valid, error: { ...valid.error, frames: Array(100).fill('fn /x.js:1:1') } }],
    ['a usage outside the three', { ...valid, usage: 'voter' }],
    ['a forward that is not a boolean', { ...valid, forward: 'yes' }],
    ['a missing error', { kind: 'error', routeId: null, build: 'b' }]
  ])('refuses %s', (_name, input) => {
    expect(parseWireReport(input)).toEqual({ ok: false });
  });

  it.each([[null], [0], ['x'], [[]], [[valid]], [{ a: { b: { c: { d: {} } } } }], [undefined]])(
    'never throws on %j',
    (input) => {
      expect(() => parseWireReport(input)).not.toThrow();
      expect(parseWireReport(input)).toEqual({ ok: false });
    }
  );
});
