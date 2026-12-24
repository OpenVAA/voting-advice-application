import { describe, expect, it } from 'vitest';
import { parseAnswers } from './parseAnswers';

describe('parseAnswers', () => {
  it('reads a localized text and a list of them in the locale, falling back to another locale', () => {
    const parsed = parseAnswers(
      {
        text: { value: { en: 'English', fi: 'Suomi' } },
        fallback: { value: { fi: 'Vain suomeksi' } },
        list: { value: [{ en: 'One' }, { en: 'Two' }] }
      },
      'en'
    );
    expect(parsed?.text?.value).toBe('English');
    expect(parsed?.fallback?.value).toBe('Vain suomeksi');
    expect(parsed?.list?.value).toStrictEqual(['One', 'Two']);
  });

  it('resolves a stored image with resolveImage, and no other value', () => {
    const parsed = parseAnswers(
      {
        image: { value: { path: 'project/candidates/id/image.png', alt: 'Portrait' } },
        notAnImage: { value: { path: 'a.png', url: 'https://example.org/a.png' } },
        choices: { value: ['a', 'b'] }
      },
      'en',
      { resolveImage: (stored) => ({ url: `https://storage/${stored.path}`, alt: stored.alt }) }
    );
    expect(parsed?.image?.value).toStrictEqual({
      url: 'https://storage/project/candidates/id/image.png',
      alt: 'Portrait'
    });
    expect(parsed?.notAnImage?.value).toStrictEqual({ path: 'a.png', url: 'https://example.org/a.png' });
    expect(parsed?.choices?.value).toStrictEqual(['a', 'b']);
  });

  it('leaves a stored image missing when resolveImage cannot resolve it', () => {
    const parsed = parseAnswers({ image: { value: { path: '' } } }, 'en', { resolveImage: () => undefined });
    expect(parsed?.image?.value).toBeUndefined();
  });

  it('skips an empty entry and returns undefined for no answers', () => {
    expect(parseAnswers({ a: null, b: undefined, c: { value: 1 } }, 'en')).toStrictEqual({
      c: { value: 1, info: '' }
    });
    expect(parseAnswers(null, 'en')).toBeUndefined();
    expect(parseAnswers(undefined, 'en')).toBeUndefined();
  });
});
