/**
 * Which API key a function runs with: the entry of the platform's key dictionary that the configured name variable names, else, when the dictionary holds no key at all, the legacy variable, else an error naming the variables.
 *
 * Every fake key is built by concatenation, so no literal in this file has the shape of a real secret key.
 */

import { describe, expect, it } from 'vitest';
import { API_KEY_VARIABLES, apiKeyReader, resolveApiKey, serviceRoleCandidates } from './apiKeyResolution.ts';
import type { ApiKeyKind } from './apiKeyResolution.ts';

const SECRET = 'sb_' + 'secret_' + 'dictionaryDefault0123456789';
const OTHER_SECRET = 'sb_' + 'secret_' + 'anotherNamedKey0123456789';
const PUBLISHABLE = 'sb_' + 'publishable_' + 'dictionaryDefault0123456789';
const LEGACY = 'eyJ' + 'hbGciOiJIUzI1NiJ9.' + 'legacyPayload.legacySignature';

/** A dictionary as the platform injects it: a JSON object of named keys. */
function dictionary(entries: Record<string, unknown>): string {
  return JSON.stringify(entries);
}

/** Run `fn`, return the Error it threw, and fail loudly if it did not throw at all. */
function captureError(fn: () => unknown): Error {
  try {
    fn();
  } catch (error) {
    return error as Error;
  }
  throw new Error('Expected the call to throw, but it returned normally.');
}

const KINDS: ReadonlyArray<[ApiKeyKind, string]> = [
  ['secret', SECRET],
  ['publishable', PUBLISHABLE]
];

describe('resolveApiKey', () => {
  it.each(KINDS)('returns the dictionary’s default %s key and names the dictionary', (kind, key) => {
    const resolved = resolveApiKey(kind, {
      dictionary: dictionary({ default: key }),
      legacy: LEGACY,
      entry: 'default'
    });

    expect(resolved).toEqual({ key, variable: API_KEY_VARIABLES[kind].dictionary, entry: 'default' });
  });

  it.each(KINDS)('returns the %s key of a dictionary whose only entry is the configured name', (kind, key) => {
    const resolved = resolveApiKey(kind, {
      dictionary: dictionary({ rotated_2026_12: key }),
      legacy: LEGACY,
      entry: 'rotated_2026_12'
    });

    expect(resolved).toEqual({ key, variable: API_KEY_VARIABLES[kind].dictionary, entry: 'rotated_2026_12' });
  });

  it.each(KINDS)(
    'returns the %s key of the configured entry even when a default entry holds another key',
    (kind, key) => {
      const resolved = resolveApiKey(kind, {
        dictionary: dictionary({ default: OTHER_SECRET, rotated_2026_12: key }),
        legacy: LEGACY,
        entry: 'rotated_2026_12'
      });

      expect(resolved).toEqual({ key, variable: API_KEY_VARIABLES[kind].dictionary, entry: 'rotated_2026_12' });
    }
  );

  it.each(KINDS)(
    'throws naming the %s name variable, the entry and the dictionary, and no value, when the dictionary holds other keys, whether or not a legacy key is set',
    (kind, key) => {
      const { dictionary: dictionaryName, entry: entryName } = API_KEY_VARIABLES[kind];
      for (const raw of [dictionary({ rotated_2026_12: key }), dictionary({ rotated_2026_12: key, default: '' })]) {
        for (const legacy of [LEGACY, undefined]) {
          const error = captureError(() => resolveApiKey(kind, { dictionary: raw, legacy, entry: 'default' }));

          expect(error.message).toContain(entryName);
          expect(error.message).toContain('default');
          expect(error.message).toContain(dictionaryName);
          expect(error.message).not.toContain(key);
          expect(error.message).not.toContain(raw);
          expect(error.message).not.toContain(LEGACY);
          expect(error.message).not.toContain('rotated_2026_12');
        }
      }
    }
  );

  it.each(KINDS)(
    'throws rather than read the legacy %s variable when the dictionary holds a key under another name',
    (kind) => {
      const { entry: entryName, legacy: legacyName } = API_KEY_VARIABLES[kind];
      const error = captureError(() =>
        resolveApiKey(kind, { dictionary: dictionary({ other: SECRET }), legacy: LEGACY, entry: 'default' })
      );

      expect(error.message).toContain(entryName);
      expect(error.message).not.toContain(legacyName);
      expect(error.message).not.toContain(SECRET);
    }
  );

  it.each(KINDS)('falls back from a dictionary that holds no key to the legacy %s variable', (kind) => {
    const unusable: ReadonlyArray<string | undefined> = [
      undefined,
      '',
      'not json',
      '"a JSON string"',
      '["an", "array"]',
      'null',
      '{}',
      dictionary({ default: '' }),
      dictionary({ default: '', other: 3 }),
      dictionary({ default: 42 }),
      dictionary({ default: null })
    ];

    for (const raw of unusable) {
      expect(resolveApiKey(kind, { dictionary: raw, legacy: LEGACY, entry: 'default' }), String(raw)).toEqual({
        key: LEGACY,
        variable: API_KEY_VARIABLES[kind].legacy
      });
    }
  });

  it.each(KINDS)('throws naming both %s variables when neither gives a key', (kind) => {
    const { dictionary: dictionaryName, legacy: legacyName } = API_KEY_VARIABLES[kind];

    for (const legacy of [undefined, '']) {
      const error = captureError(() => resolveApiKey(kind, { dictionary: undefined, legacy, entry: 'default' }));
      expect(error.message).toContain(dictionaryName);
      expect(error.message).toContain(legacyName);
    }
  });

  it('puts no value of the environment into its error', () => {
    const raw = dictionary({ ci: OTHER_SECRET });
    const error = captureError(() => resolveApiKey('secret', { dictionary: raw, legacy: '', entry: 'default' }));

    expect(error.message).not.toContain(OTHER_SECRET);
    expect(error.message).not.toContain(raw);
    expect(error.message).not.toContain('sb_secret_a');
  });
});

describe('apiKeyReader', () => {
  /** A reader whose log lines are collected. */
  function reader() {
    const lines: Array<string> = [];
    return { lines, read: apiKeyReader((line) => lines.push(line)) };
  }

  it('returns the resolved key', () => {
    const { read } = reader();

    expect(read('secret', { dictionary: dictionary({ default: SECRET }), legacy: LEGACY, entry: 'default' })).toBe(
      SECRET
    );
    expect(read('publishable', { dictionary: undefined, legacy: LEGACY, entry: 'default' })).toBe(LEGACY);
  });

  it('logs the source of each kind once, on its first read', () => {
    const { lines, read } = reader();
    const secretValues = { dictionary: dictionary({ default: SECRET }), legacy: LEGACY, entry: 'default' };

    read('secret', secretValues);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('SUPABASE_SECRET_KEYS');

    read('secret', secretValues);
    expect(lines).toHaveLength(1);

    read('publishable', { dictionary: undefined, legacy: LEGACY, entry: 'default' });
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('SUPABASE_ANON_KEY');
  });

  it('names the dictionary and the entry of a dictionary read, and the legacy variable alone of a fallback read', () => {
    const { lines, read } = reader();

    read('secret', { dictionary: dictionary({ default: SECRET }), legacy: LEGACY, entry: 'default' });
    read('publishable', { dictionary: undefined, legacy: LEGACY, entry: 'default' });

    expect(lines).toEqual([
      '[api-keys] the secret key is read from SUPABASE_SECRET_KEYS entry default',
      '[api-keys] the publishable key is read from SUPABASE_ANON_KEY'
    ]);
  });

  it('logs again when the configured entry changes, and once per entry', () => {
    const { lines, read } = reader();
    const raw = dictionary({ default: SECRET, rotated_2026_12: OTHER_SECRET });

    read('secret', { dictionary: raw, legacy: LEGACY, entry: 'default' });
    read('secret', { dictionary: raw, legacy: LEGACY, entry: 'default' });
    expect(read('secret', { dictionary: raw, legacy: LEGACY, entry: 'rotated_2026_12' })).toBe(OTHER_SECRET);
    read('secret', { dictionary: raw, legacy: LEGACY, entry: 'rotated_2026_12' });

    expect(lines).toEqual([
      '[api-keys] the secret key is read from SUPABASE_SECRET_KEYS entry default',
      '[api-keys] the secret key is read from SUPABASE_SECRET_KEYS entry rotated_2026_12'
    ]);
    for (const line of lines) {
      for (const key of [SECRET, OTHER_SECRET]) {
        expect(line).not.toContain(key.slice(0, key.indexOf('_', 3) + 2));
        expect(line).not.toContain(String(key.length));
      }
    }
  });

  it('names the legacy variable when the key came from the fallback', () => {
    const { lines, read } = reader();

    read('secret', { dictionary: 'not json', legacy: LEGACY, entry: 'default' });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('SUPABASE_SERVICE_ROLE_KEY');
    expect(lines[0]).not.toContain('SUPABASE_SECRET_KEYS');
  });

  it('logs no key, no part of one beyond its type prefix and no length', () => {
    const { lines, read } = reader();

    read('secret', { dictionary: dictionary({ default: SECRET }), legacy: LEGACY, entry: 'default' });
    read('publishable', { dictionary: dictionary({ default: PUBLISHABLE }), legacy: LEGACY, entry: 'default' });

    for (const [line, key] of [
      [lines[0], SECRET],
      [lines[1], PUBLISHABLE]
    ]) {
      expect(line).not.toContain(key.slice(0, key.indexOf('_', 3) + 2));
      expect(line).not.toContain(LEGACY.slice(0, 4));
      expect(line).not.toContain(String(key.length));
    }
  });

  it('logs nothing for a read that throws, and logs the first read that succeeds', () => {
    const { lines, read } = reader();

    captureError(() => read('secret', { dictionary: undefined, legacy: undefined, entry: 'default' }));
    expect(lines).toHaveLength(0);

    read('secret', { dictionary: undefined, legacy: LEGACY, entry: 'default' });
    expect(lines).toHaveLength(1);
  });
});

describe('serviceRoleCandidates', () => {
  it('answers the secret key alone when no legacy key is set', () => {
    expect(serviceRoleCandidates({ secret: SECRET, legacyServiceRole: undefined })).toEqual([SECRET]);
  });

  it('answers the secret key and a different legacy key, in that order', () => {
    expect(serviceRoleCandidates({ secret: SECRET, legacyServiceRole: LEGACY })).toEqual([SECRET, LEGACY]);
  });

  it('answers a key set under both names once', () => {
    expect(serviceRoleCandidates({ secret: LEGACY, legacyServiceRole: LEGACY })).toEqual([LEGACY]);
  });

  it('leaves out an empty legacy key', () => {
    expect(serviceRoleCandidates({ secret: SECRET, legacyServiceRole: '' })).toEqual([SECRET]);
  });

  it('never answers an empty list or an empty key', () => {
    for (const legacyServiceRole of [undefined, '', LEGACY, SECRET]) {
      const candidates = serviceRoleCandidates({ secret: SECRET, legacyServiceRole });
      expect(candidates.length).toBeGreaterThan(0);
      expect(candidates).not.toContain('');
    }
  });
});
