import { describe, expect, it } from 'vitest';
import { awaitServedLocales, readServedLocales } from './servedLocales';

/** A served document whose HTML root publishes a default and the offered locales. */
function documentWith(defaultLocale: string, locales: string): string {
  return `<!doctype html>\n<html lang="${defaultLocale}" data-default-locale="${defaultLocale}" data-locales="${locales}"><head></head></html>`;
}

/** A fake clock whose sleep advances it, so a poll runs without waiting. */
function fakeClock(): { now: () => number; sleep: (ms: number) => Promise<void> } {
  let time = 0;
  return {
    now: () => time,
    sleep: async (ms) => {
      time += ms;
    }
  };
}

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

  it('reads once when the server already serves the expected locales, in any order', async () => {
    let reads = 0;
    await awaitServedLocales({
      read: async () => {
        reads++;
        return documentWith('en', 'sv,en,fi');
      },
      expected,
      ...fakeClock()
    });
    expect(reads).toBe(1);
  });

  it('polls past a memo that still serves the previous locales', async () => {
    const answers = [documentWith('fi', 'fi,en'), documentWith('fi', 'fi,en'), documentWith('en', 'en,fi,sv')];
    let reads = 0;
    await awaitServedLocales({
      read: async () => answers[Math.min(reads++, answers.length - 1)],
      expected,
      ...fakeClock()
    });
    expect(reads).toBe(3);
  });

  it('fails naming the expected and the last served locales when the deadline passes', async () => {
    await expect(
      awaitServedLocales({ read: async () => documentWith('fi', 'fi,en'), expected, timeoutMs: 5_000, ...fakeClock() })
    ).rejects.toThrow(/en; en,fi,sv.*fi; en,fi/s);
  });
});
