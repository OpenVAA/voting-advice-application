import { describe, expect, test } from 'vitest';
import { findEnglishLeaks, SEED_TEXT_ALLOWLIST } from './englishLeakScan';
import type { LeakCatalogue } from './englishLeakScan';

const catalogue: LeakCatalogue = {
  en: {
    'adminApp.jobs.title': 'Jobs Monitoring',
    'adminApp.questions.columns.type': 'Type',
    'adminApp.questions.count': '{count} questions',
    'adminApp.questions.help': 'Read <strong>this</strong>',
    'adminApp.questions.ok': 'OK',
    'common.cancel': 'Cancel',
    'common.save': 'Save',
    'error.404': 'Page not found, sorry!',
    'components.close': 'Close',
    'contestantApp.home.title': 'Welcome'
  },
  locale: {
    'adminApp.jobs.title': 'Töiden seuranta',
    'adminApp.questions.columns.type': 'Tyyppi',
    'adminApp.questions.count': '{count} kysymystä',
    'adminApp.questions.help': 'Lue <strong>tämä</strong>',
    'adminApp.questions.ok': 'OK',
    'common.cancel': 'Peruuta',
    'common.save': 'Tallenna',
    'common.short': 'Save',
    'error.404': 'Sivua ei löytynyt, anteeksi!',
    'components.close': 'Sulje',
    'contestantApp.home.title': 'Tervetuloa'
  }
};

describe('findEnglishLeaks', () => {
  test('reports an English value the locale translates differently, naming its key', () => {
    expect(findEnglishLeaks(['Jobs Monitoring'], 'fi', { catalogue })).toEqual([
      { text: 'Jobs Monitoring', key: 'adminApp.jobs.title' }
    ]);
  });

  test('reports nothing for a string whose locale value equals the English one', () => {
    expect(findEnglishLeaks(['OK'], 'fi', { catalogue })).toEqual([]);
  });

  test('reports nothing for a string that is a value of the locale catalogue at another key', () => {
    expect(findEnglishLeaks(['Save'], 'fi', { catalogue })).toEqual([]);
  });

  test('never matches a value holding a placeholder or an HTML tag', () => {
    expect(findEnglishLeaks(['{count} questions', 'Read <strong>this</strong>'], 'fi', { catalogue })).toEqual([]);
  });

  test('normalises whitespace before comparing', () => {
    expect(findEnglishLeaks(['  Jobs\n   Monitoring  '], 'fi', { catalogue })).toEqual([
      { text: 'Jobs Monitoring', key: 'adminApp.jobs.title' }
    ]);
  });

  test('ignores a string with fewer than two letters', () => {
    const short: LeakCatalogue = {
      en: { 'common.x': 'X', 'common.y': '1 ·' },
      locale: { 'common.x': 'Y', 'common.y': '1 –' }
    };
    expect(findEnglishLeaks(['X', '1 ·', ''], 'fi', { catalogue: short })).toEqual([]);
  });

  test('ignores a key outside the scanned namespaces', () => {
    expect(findEnglishLeaks(['Welcome'], 'fi', { catalogue })).toEqual([]);
  });

  test('scans the namespaces it is given', () => {
    expect(findEnglishLeaks(['Welcome', 'Cancel'], 'fi', { catalogue, namespaces: ['contestantApp.'] })).toEqual([
      { text: 'Welcome', key: 'contestantApp.home.title' }
    ]);
  });

  test('scans adminApp, common, error and components by default', () => {
    const leaks = findEnglishLeaks(['Type', 'Cancel', 'Page not found, sorry!', 'Close'], 'fi', { catalogue });
    expect(leaks.map(({ key }) => key)).toEqual([
      'adminApp.questions.columns.type',
      'common.cancel',
      'error.404',
      'components.close'
    ]);
  });

  test('reports nothing for an allowlisted string', () => {
    expect(findEnglishLeaks(['Cancel'], 'fi', { catalogue, allowlist: ['Cancel'] })).toEqual([]);
  });

  test('the shipped allowlist is a list of strings', () => {
    for (const entry of SEED_TEXT_ALLOWLIST) expect(typeof entry).toBe('string');
  });

  test('reports the fixed English fallbacks in any non-English locale', () => {
    const fallbacks = ['Not found', 'Internal server error', 'Unknown error', 'Error: 500'];
    expect(findEnglishLeaks(fallbacks, 'sv', { catalogue })).toEqual(fallbacks.map((text) => ({ text })));
    expect(findEnglishLeaks(['Error: 5000', 'Error: abc'], 'sv', { catalogue })).toEqual([]);
  });

  test('reports nothing in English', () => {
    expect(findEnglishLeaks(['Jobs Monitoring', 'Unknown error'], 'en', { catalogue })).toEqual([]);
  });

  test('reports each leaking string once', () => {
    expect(findEnglishLeaks(['Cancel', 'Cancel'], 'fi', { catalogue })).toHaveLength(1);
  });

  test('reads the real catalogues when none is injected', () => {
    const jobs = findEnglishLeaks(['Jobs Monitoring'], 'fi');
    expect(jobs).toHaveLength(1);
    expect(jobs[0].key).toMatch(/^adminApp\./);
    expect(findEnglishLeaks(['Jobs Monitoring'], 'sv')).toHaveLength(1);
  });
});
