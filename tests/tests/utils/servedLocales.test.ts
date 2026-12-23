import { beforeEach, describe, expect, it, vi } from 'vitest';
import { awaitServedLocales, readRootAttribute, readServedLocales } from './servedLocales';

/** A served document whose HTML root publishes a default and the offered locales. */
function documentWith(defaultLocale: string, locales: string): string {
  return `<!doctype html>\n<html lang="${defaultLocale}" data-default-locale="${defaultLocale}" data-locales="${locales}"><head></head></html>`;
}

describe('readRootAttribute', () => {
  it('reads an attribute of the HTML root alone', () => {
    const html = '<html lang="fi" data-locales="fi,en"><body lang="sv" data-other="x"></body></html>';
    expect(readRootAttribute(html, 'lang')).toBe('fi');
    expect(readRootAttribute(html, 'data-locales')).toBe('fi,en');
  });

  it('answers the empty string for an attribute the root does not carry', () => {
    expect(readRootAttribute('<html lang="fi"><body data-other="x"></body></html>', 'data-other')).toBe('');
    expect(readRootAttribute('no document', 'lang')).toBe('');
  });
});

describe('readServedLocales', () => {
  it('reads the default and the offered locales off the HTML root', () => {
    expect(readServedLocales(documentWith('fi', 'fi,en'))).toEqual({ defaultLocale: 'fi', locales: ['fi', 'en'] });
  });

  it('answers empty values for a document without the attributes', () => {
    expect(readServedLocales('<html lang="en"></html>')).toEqual({ defaultLocale: '', locales: [] });
  });
});

describe('awaitServedLocales', () => {
  const expected = { defaultLocale: 'en', locales: ['en', 'fi', 'sv'] };

  beforeEach(() => {
    vi.useFakeTimers();
    return () => {
      vi.useRealTimers();
    };
  });

  it('reads once when the server already serves the expected locales, in any order', async () => {
    let reads = 0;
    await awaitServedLocales({
      read: async () => {
        reads++;
        return documentWith('en', 'sv,en,fi');
      },
      expected
    });
    expect(reads).toBe(1);
  });

  it('polls past a memo that still serves the previous locales', async () => {
    const answers = [documentWith('fi', 'fi,en'), documentWith('fi', 'fi,en'), documentWith('en', 'en,fi,sv')];
    let reads = 0;
    const served = awaitServedLocales({
      read: async () => answers[Math.min(reads++, answers.length - 1)],
      expected
    });
    await vi.advanceTimersByTimeAsync(1_000);
    await served;
    expect(reads).toBe(3);
  });

  it('fails naming the expected and the last served locales when the deadline passes', async () => {
    const failure = expect(
      awaitServedLocales({ read: async () => documentWith('fi', 'fi,en'), expected })
    ).rejects.toThrow(/en; en,fi,sv.*fi; en,fi/s);
    await vi.advanceTimersByTimeAsync(30_000);
    await failure;
  });
});
