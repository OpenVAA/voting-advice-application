import { configureLogger } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseAnswers } from '#lib/api/utils/parseAnswers.ts';
import { setDefaultLocale, setProjectLocales } from '#lib/i18n/index.ts';
import { parseAnswersColumn, parseColorColumn, parseImageColumn } from './parseJsonbColumn';
import type { LogRecord } from '@openvaa/app-shared';

/**
 * Specification for the adapter's two shared JSONB parse helpers: an absent and a malformed column are never the same value, and a malformed one keeps what partial preserve can save.
 *
 * Two cases name the posture they pin, because a name is a claim: a case whose name described a collapse to an empty value would assert that contract in prose while its body asserted this one. In the malformed-required-member case, dropping the required `path` makes the retry fail too, so there is genuinely no survivor, and the case states that through the outcome's own `status` rather than through a bare empty value. In the nested-unrecognised-member case, the offending top-level member is dropped, `{ path: 'a.png' }` re-parses cleanly, and the result is a usable image with the focal point discarded.
 *
 * The fourth case in the first block states the core rule as an assertion at this site — a malformed image and an absent image are not equal.
 *
 * Two assertion idioms survive both inversions unchanged, and deliberately so: the `records[0].attributes?.issues` path assertion, and the sentinel that the serialised record does not contain the offending VALUE. The `rejectedKeys` field is the one attribute that reads FROM the offending object, so it gets its own sentinel — key NAMES may be disclosed, what was stored under them may not.
 *
 * The capture threshold below is `'warn'`, and `error` sits ABOVE it, so every parse-failure record is captured. There are zero `log.warn` sites in the non-test tree, and no case here counts records by level or expects a non-empty warn tier.
 */

const supabaseUrl = 'http://localhost:54321';

let records: Array<LogRecord>;

beforeEach(() => {
  records = [];
  configureLogger({ level: 'warn', sink: (record) => records.push(record) });
});

afterEach(() => {
  configureLogger({ level: 'silent', sink: undefined });
  setDefaultLocale(null);
  setProjectLocales(null);
});

describe('parseImageColumn', () => {
  it('yields `ok` with an absolute URL derived from a valid stored image', () => {
    const result = parseImageColumn({ path: 'proj/logo.png' }, supabaseUrl, { column: 'elections.image', id: 'e1' });

    expect(result.status).toBe('ok');
    expect(result.value?.url).toBe('http://localhost:54321/storage/v1/object/public/public-assets/proj/logo.png');
    expect(records).toHaveLength(0);
  });

  it('yields `absent` and emits no record for an absent column', () => {
    expect(parseImageColumn(null, supabaseUrl, { column: 'elections.image' })).toEqual({ status: 'absent' });
    expect(parseImageColumn(undefined, supabaseUrl, { column: 'elections.image' })).toEqual({ status: 'absent' });
    expect(records).toHaveLength(0);
  });

  it('yields `malformed` with no survivor when the required path member is unacceptable', () => {
    const result = parseImageColumn({ path: 42 }, supabaseUrl, { column: 'elections.image', id: 'e1' });

    expect(result.status).toBe('malformed');
    expect(result.value).toBeUndefined();
    expect(records).toHaveLength(1);
    expect(records[0].severityText).toBe('ERROR');
    expect(records[0].attributes).toEqual({
      column: 'elections.image',
      id: 'e1',
      issues: ['path'],
      rejectedKeys: [],
      preserved: false
    });
  });

  it('distinguishes a malformed stored image from an absent one', () => {
    const malformed = parseImageColumn({ path: 42 }, supabaseUrl, { column: 'elections.image', id: 'e1' });
    const absent = parseImageColumn(null, supabaseUrl, { column: 'elections.image', id: 'e1' });

    expect(malformed).not.toEqual(absent);
    expect(malformed.status).toBe('malformed');
    expect(absent.status).toBe('absent');
  });

  it('yields a usable image with the focal point discarded when a nested member is unrecognised', () => {
    const result = parseImageColumn({ path: 'a.png', focalPoint: { x: 1, y: 2, bogus: 3 } }, supabaseUrl, {
      column: 'elections.image'
    });

    expect(result.status).toBe('malformed');
    expect(result.value?.url).toBe('http://localhost:54321/storage/v1/object/public/public-assets/a.png');
    expect(records).toHaveLength(1);
    expect(records[0].severityText).toBe('ERROR');
    expect(records[0].attributes?.issues).toEqual(['focalPoint']);
    expect(records[0].attributes?.preserved).toBe(true);
  });

  it('never carries the offending value into the record', () => {
    parseImageColumn({ path: 'a.png', secretKey: 'do-not-log-me' }, supabaseUrl, { column: 'candidates.image' });

    // The refused KEY name is disclosed; what was stored under it is not.
    expect(records[0].attributes?.rejectedKeys).toEqual(['secretKey']);
    expect(JSON.stringify(records[0])).not.toContain('do-not-log-me');
  });
});

describe('parseAnswersColumn', () => {
  it('yields `ok` with the validated stored answers unchanged', () => {
    const stored = { q1: { value: 3, info: { en: 'Because' } }, q2: { value: ['a', 'b'] }, q3: null };

    const result = parseAnswersColumn(stored, { column: 'candidates.answers', id: 'c1' });

    expect(result).toEqual({ status: 'ok', value: stored });
    expect(records).toHaveLength(0);
  });

  it('yields `absent` and emits no record for an absent column', () => {
    expect(parseAnswersColumn(null, { column: 'candidates.answers' })).toEqual({ status: 'absent' });
    expect(records).toHaveLength(0);
  });

  it('keeps a plain-text open answer readable in a project that does not offer the default locale of the pool', () => {
    setDefaultLocale('fi');
    setProjectLocales(['fi']);

    const result = parseAnswersColumn({ q1: { value: 3, info: 'Because' } }, { column: 'candidates.answers' });

    expect(parseAnswers(result.value, 'fi')?.q1?.info).toBe('Because');
  });

  it('keeps the acceptable question ids and drops only the one carrying an unknown key', () => {
    const result = parseAnswersColumn(
      { q1: { value: 3, bogusAnswerKey: true }, q2: { value: 'ok' } },
      {
        column: 'candidates.answers',
        id: 'c1'
      }
    );

    expect(result.status).toBe('malformed');
    expect(result.value).toEqual({ q2: { value: 'ok' } });
    expect(records).toHaveLength(1);
    expect(records[0].severityText).toBe('ERROR');
    expect(records[0].attributes).toEqual({
      column: 'candidates.answers',
      id: 'c1',
      issues: ['q1'],
      rejectedKeys: ['bogusAnswerKey'],
      preserved: true
    });
  });
});

describe('parseColorColumn', () => {
  const source = { column: 'organizations.color', id: 'o1' };

  it('yields `ok` for a stored default-theme colour, with its dark-theme one', () => {
    const result = parseColorColumn({ normal: '#2546a8', dark: '#6b8dd6' }, source);

    expect(result).toEqual({ status: 'ok', value: { normal: '#2546a8', dark: '#6b8dd6' } });
    expect(records).toHaveLength(0);
  });

  // The database accepts each of these: none names a colour for the default theme, so none is a colour here, and none is a failure.
  it.each([
    ['a dark-theme colour alone', { dark: '#123456' }],
    ['a null normal colour', { normal: null, dark: '#123456' }],
    ['an empty object', {}]
  ])('yields `absent` and emits no record for %s', (_form, stored) => {
    const result = parseColorColumn(stored, source);

    expect(result.status).toBe('absent');
    expect(result.value).toBeUndefined();
    expect(records).toHaveLength(0);
  });

  it('yields `malformed` with no value for a colour object whose only member is no colour', () => {
    const result = parseColorColumn({ dark: 'red' }, source);

    expect(result.status).toBe('malformed');
    expect(result.value).toBeUndefined();
    expect(records).toHaveLength(1);
  });
});
