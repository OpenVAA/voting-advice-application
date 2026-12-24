/**
 * `resolveVideoContent` — the stored video resolved for one locale: the per-locale video map, the localized texts and the caption file with its language.
 */

import { describe, expect, it } from 'vitest';
import { resolveVideoContent } from './resolveVideoContent';

const base = {
  title: 'Title',
  sources: ['/v.webm'],
  poster: '/p.jpg'
};

/** Every locale the cases below store a value in, offered unless a case narrows them. */
const LOCALES = ['en', 'fi', 'sv', 'da', 'pt'];

function resolve(stored: unknown, locale: string, defaultLocale: string, locales: ReadonlyArray<string> = LOCALES) {
  const result = resolveVideoContent(stored, { locale, defaultLocale, locales });
  if (!result.success) throw new Error(result.error);
  return result.video;
}

describe('resolveVideoContent: captions', () => {
  const captions = { fi: '/fi.vtt', en: '/en.vtt' };

  it('picks the caption file of the locale', () => {
    expect(resolve({ ...base, captions }, 'fi', 'en').captions).toEqual({ src: '/fi.vtt', lang: 'fi' });
  });

  it('falls back to the default locale’s file and marks its language', () => {
    expect(resolve({ ...base, captions }, 'sv', 'en').captions).toEqual({ src: '/en.vtt', lang: 'en' });
  });

  it('falls back to the first file in key order when neither locale has one', () => {
    expect(resolve({ ...base, captions }, 'sv', 'da').captions).toEqual({ src: '/fi.vtt', lang: 'fi' });
  });

  it('reads a legacy caption string as the default locale’s file', () => {
    expect(resolve({ ...base, captions: '/c.vtt' }, 'fi', 'en').captions).toEqual({ src: '/c.vtt', lang: 'en' });
  });

  it('soft-matches a region-tagged locale to its language key', () => {
    expect(resolve({ ...base, captions }, 'fi-FI', 'en').captions).toEqual({ src: '/fi.vtt', lang: 'fi' });
  });

  it('skips an empty-string caption entry', () => {
    expect(resolve({ ...base, captions: { fi: '', en: '/en.vtt' } }, 'fi', 'sv').captions).toEqual({
      src: '/en.vtt',
      lang: 'en'
    });
  });
});

describe('resolveVideoContent: per-locale video map', () => {
  const videoA = { ...base, title: 'A', sources: ['/a.webm'], captions: '/a.vtt' };
  const videoB = { ...base, title: 'B', sources: ['/b.webm'], captions: { en: '/b.vtt' } };

  it('picks the whole video of the locale', () => {
    const video = resolve({ fi: videoA, en: videoB }, 'en', 'fi');
    expect(video.title).toBe('B');
    expect(video.sources).toEqual(['/b.webm']);
    expect(video.captions).toEqual({ src: '/b.vtt', lang: 'en' });
  });

  it('falls back to the default locale’s video', () => {
    const video = resolve({ fi: videoA, en: videoB }, 'sv', 'fi');
    expect(video.title).toBe('A');
    expect(video.sources).toEqual(['/a.webm']);
  });

  it('marks the plain strings of a fallback video with its key, and a localized text with its own', () => {
    const fallback = { ...videoA, description: 'Kuvaus', transcript: { sv: 'Utskrift' } };
    expect(resolve({ fi: fallback, en: videoB }, 'da', 'fi')).toMatchObject({
      title: 'A',
      titleLang: 'fi',
      description: 'Kuvaus',
      descriptionLang: 'fi',
      transcript: 'Utskrift',
      transcriptLang: 'sv'
    });
  });

  it('marks a plain caption URL with the key of its video, not the default locale', () => {
    expect(resolve({ fi: videoA, en: videoB }, 'fi', 'en').captions).toEqual({ src: '/a.vtt', lang: 'fi' });
  });

  it('soft-matches a region-tagged locale to its language key', () => {
    expect(resolve({ fi: videoA, en: videoB }, 'en-GB', 'fi').title).toBe('B');
  });
});

describe('resolveVideoContent: localized texts', () => {
  const texts = {
    ...base,
    captions: '/c.vtt',
    title: { fi: 'Otsikko', en: 'Title' },
    description: { fi: 'Kuvaus', en: 'Description' },
    transcript: { en: 'Transcript' }
  };

  it('picks the locale’s strings', () => {
    const video = resolve(texts, 'fi', 'en');
    expect(video.title).toBe('Otsikko');
    expect(video.description).toBe('Kuvaus');
  });

  it('falls back to the default locale’s string', () => {
    expect(resolve(texts, 'fi', 'en').transcript).toBe('Transcript');
    expect(resolve(texts, 'sv', 'en').title).toBe('Title');
  });

  it('falls back to the first non-empty string', () => {
    expect(resolve({ ...texts, title: { fi: '', sv: 'Rubrik' } }, 'da', 'en').title).toBe('Rubrik');
  });

  it('marks each text with the locale key it was picked from', () => {
    expect(resolve(texts, 'fi', 'en')).toMatchObject({ titleLang: 'fi', descriptionLang: 'fi', transcriptLang: 'en' });
    expect(resolve(texts, 'sv', 'en').titleLang).toBe('en');
    expect(resolve(texts, 'sv', 'da')).toMatchObject({ descriptionLang: 'fi', transcriptLang: 'en' });
    expect(resolve({ ...texts, description: { 'fi-FI': 'Kuvaus' } }, 'fi', 'en').descriptionLang).toBe('fi-FI');
  });

  it('leaves the language of the plain strings of a single video unset', () => {
    const video = resolve({ ...texts, title: 'Plain', description: 'Plain', transcript: 'Plain' }, 'fi', 'en');
    expect(video.transcript).toBe('Plain');
    expect(video).not.toHaveProperty('titleLang');
    expect(video).not.toHaveProperty('descriptionLang');
    expect(video).not.toHaveProperty('transcriptLang');
  });

  it('prefers the bare language over another region of it', () => {
    expect(resolve({ ...texts, title: { 'pt-BR': 'BR', pt: 'PT' } }, 'pt-PT', 'en').title).toBe('PT');
  });

  it('passes a plain string through', () => {
    expect(resolve({ ...base, captions: '/c.vtt', title: 'Plain' }, 'fi', 'en').title).toBe('Plain');
  });

  it('carries the media fields through unchanged', () => {
    const video = resolve(
      { ...base, captions: '/c.vtt', waitingSources: ['/w.webm'], aspectRatio: 1.5, alignment: 'top' },
      'fi',
      'en'
    );
    expect(video).toMatchObject({
      sources: ['/v.webm'],
      poster: '/p.jpg',
      waitingSources: ['/w.webm'],
      aspectRatio: 1.5,
      alignment: 'top'
    });
  });
});

describe('resolveVideoContent: the offered locales', () => {
  const finnish = { ...base, title: 'A', captions: '/a.vtt' };
  const swedish = { ...base, title: 'B', captions: '/b.vtt' };

  it('never picks a video of a locale the project does not offer', () => {
    expect(resolve({ sv: swedish, fi: finnish }, 'en', 'en', ['en', 'fi']).title).toBe('A');
  });

  it('refuses a per-locale map with no video in the offered locales, naming the stored ones', () => {
    const result = resolveVideoContent(
      { sv: swedish, da: finnish },
      { locale: 'en', defaultLocale: 'en', locales: ['en'] }
    );
    expect(result.success).toBe(false);
    expect(!result.success && result.error).toContain('sv, da');
  });

  it('leaves out captions, a description and a transcript stored in no offered locale', () => {
    const texts = {
      ...base,
      title: { sv: 'Rubrik' },
      captions: { sv: '/sv.vtt' },
      description: { sv: 'Beskrivning' },
      transcript: { sv: 'Utskrift' }
    };
    const video = resolve(texts, 'en', 'en', ['en']);
    expect(video).toEqual({ sources: base.sources, poster: base.poster, title: '' });
  });

  it('picks a key of an offered locale’s family', () => {
    expect(resolve({ ...finnish, title: { 'fi-FI': 'Otsikko' } }, 'fi', 'en', ['en', 'fi']).titleLang).toBe('fi-FI');
  });
});

describe('resolveVideoContent: noSpeech', () => {
  it('returns noSpeech, the localized description and no captions', () => {
    const video = resolve({ ...base, noSpeech: true, description: { fi: 'Kuvaus', en: 'Description' } }, 'en', 'fi');
    expect(video.noSpeech).toBe(true);
    expect(video.description).toBe('Description');
    expect(video.captions).toBeUndefined();
  });
});

describe('resolveVideoContent: invalid input', () => {
  it.each([[null], ['a string'], [42], [undefined]])('refuses %j without throwing', (stored) => {
    const result = resolveVideoContent(stored, { locale: 'fi', defaultLocale: 'en', locales: LOCALES });
    expect(result.success).toBe(false);
  });

  it('names the issue paths of a refused video', () => {
    const result = resolveVideoContent({ ...base }, { locale: 'fi', defaultLocale: 'en', locales: LOCALES });
    expect(result.success).toBe(false);
    expect(!result.success && result.error).toContain('captions');
  });

  it('names the locale in the path of a refused per-locale video', () => {
    const result = resolveVideoContent({ fi: { ...base } }, { locale: 'fi', defaultLocale: 'en', locales: LOCALES });
    expect(result.success).toBe(false);
    expect(!result.success && result.error).toMatch(/fi\.captions/);
  });
});
