/**
 * `StoredVideoContentSchema` and `StoredVideoFieldSchema` — the stored shape of a question's `custom_data.video`.
 *
 * Covers the caption forms (locale map and legacy string), the `noSpeech` rules, strictness at every level, the URL allowlist, the aspect-ratio bounds and the per-locale video map.
 */

import { describe, expect, it } from 'vitest';
import { StoredVideoContentSchema, StoredVideoFieldSchema } from './storedVideo.schema';
import type { z } from 'zod';

const base = {
  title: { fi: 'Otsikko', en: 'Title' },
  sources: ['/e2e-placeholder/q1.webm'],
  poster: '/e2e-placeholder/q1.jpg'
};

function issuePaths(input: unknown, schema: z.ZodType = StoredVideoContentSchema): Array<string> {
  const result = schema.safeParse(input);
  expect(result.success).toBe(false);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
}

describe('StoredVideoContentSchema', () => {
  it('accepts a legacy caption string', () => {
    expect(StoredVideoContentSchema.safeParse({ ...base, captions: '/c.vtt' }).success).toBe(true);
  });

  it('accepts a caption locale map', () => {
    const result = StoredVideoContentSchema.safeParse({ ...base, captions: { fi: '/fi.srt', en: '/en.vtt' } });
    expect(result.success).toBe(true);
  });

  it('refuses a video with neither captions nor noSpeech, naming `captions`', () => {
    expect(issuePaths(base)).toContain('captions');
  });

  it.each([[{}], [{ fi: '' }]])('refuses the empty caption map %j, naming `captions`', (captions) => {
    expect(issuePaths({ ...base, captions }).some((path) => path.startsWith('captions'))).toBe(true);
  });

  it('accepts a noSpeech video with a localized description and no captions', () => {
    const result = StoredVideoContentSchema.safeParse({ ...base, noSpeech: true, description: { fi: 'Kuvaus' } });
    expect(result.success).toBe(true);
  });

  it('refuses a noSpeech video without a description, naming `description`', () => {
    expect(issuePaths({ ...base, noSpeech: true })).toContain('description');
  });

  it('refuses a noSpeech video with an empty description, naming `description`', () => {
    expect(
      issuePaths({ ...base, noSpeech: true, description: { fi: '' } }).some((path) => path.startsWith('description'))
    ).toBe(true);
  });

  it('refuses a noSpeech video that also has captions, naming `captions`', () => {
    expect(issuePaths({ ...base, noSpeech: true, description: { fi: 'Kuvaus' }, captions: '/c.vtt' })).toContain(
      'captions'
    );
  });

  it('refuses `noSpeech: false`', () => {
    expect(issuePaths({ ...base, captions: '/c.vtt', noSpeech: false })).toContain('noSpeech');
  });

  it('refuses an unknown top-level key', () => {
    expect(StoredVideoContentSchema.safeParse({ ...base, captions: '/c.vtt', bogus: 1 }).success).toBe(false);
  });

  it('refuses a non-string value inside the caption map', () => {
    expect(StoredVideoContentSchema.safeParse({ ...base, captions: { fi: { src: '/fi.vtt' } } }).success).toBe(false);
  });

  it('refuses an unknown key inside a per-locale video', () => {
    const result = StoredVideoFieldSchema.safeParse({ fi: { ...base, captions: '/c.vtt', bogus: 1 } });
    expect(result.success).toBe(false);
  });

  it.each([['javascript:alert(1)'], ['data:video/webm;base64,AAAA'], ['//evil.example/x.webm'], ['']])(
    'refuses the source URL %j',
    (source) => {
      expect(StoredVideoContentSchema.safeParse({ ...base, captions: '/c.vtt', sources: [source] }).success).toBe(
        false
      );
    }
  );

  it('refuses a poster or waiting-source URL that is not root-relative or http(s)', () => {
    expect(StoredVideoContentSchema.safeParse({ ...base, captions: '/c.vtt', poster: 'javascript:x' }).success).toBe(
      false
    );
    expect(
      StoredVideoContentSchema.safeParse({ ...base, captions: '/c.vtt', waitingSources: ['data:x'] }).success
    ).toBe(false);
  });

  it('refuses the caption URL `ftp://x`', () => {
    expect(StoredVideoContentSchema.safeParse({ ...base, captions: { fi: 'ftp://x' } }).success).toBe(false);
  });

  it.each([['/e2e-placeholder/q1.webm'], ['https://cdn.example/x.mp4'], ['http://cdn.example/x.mp4']])(
    'accepts the source URL %j',
    (source) => {
      expect(StoredVideoContentSchema.safeParse({ ...base, captions: '/c.vtt', sources: [source] }).success).toBe(true);
    }
  );

  it('refuses an empty source list', () => {
    expect(StoredVideoContentSchema.safeParse({ ...base, captions: '/c.vtt', sources: [] }).success).toBe(false);
  });

  it.each([[0], [-1], [Number.NaN], [Number.POSITIVE_INFINITY]])('refuses the aspect ratio %s', (aspectRatio) => {
    expect(StoredVideoContentSchema.safeParse({ ...base, captions: '/c.vtt', aspectRatio }).success).toBe(false);
  });

  it('accepts an aspect ratio and an alignment', () => {
    const result = StoredVideoContentSchema.safeParse({
      ...base,
      captions: '/c.vtt',
      aspectRatio: 16 / 9,
      alignment: 'top-left'
    });
    expect(result.success).toBe(true);
  });

  it('refuses an unknown alignment', () => {
    expect(StoredVideoContentSchema.safeParse({ ...base, captions: '/c.vtt', alignment: 'middle' }).success).toBe(
      false
    );
  });
});

describe('StoredVideoFieldSchema', () => {
  it('accepts the single form', () => {
    expect(StoredVideoFieldSchema.safeParse({ ...base, captions: '/c.vtt' }).success).toBe(true);
  });

  it('accepts a whole video per locale', () => {
    const result = StoredVideoFieldSchema.safeParse({
      fi: { ...base, captions: '/fi.vtt' },
      en: { ...base, captions: { en: '/en.vtt' } }
    });
    expect(result.success).toBe(true);
  });

  it('refuses an invalid per-locale video with the path starting at its locale', () => {
    const paths = issuePaths({ fi: { ...base } }, StoredVideoFieldSchema);
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.every((path) => path.startsWith('fi'))).toBe(true);
  });

  it('refuses a single-form video that is invalid without reporting it as a locale map', () => {
    const paths = issuePaths({ ...base }, StoredVideoFieldSchema);
    expect(paths).toContain('captions');
  });
});
