// @vitest-environment node
/**
 * The review sheet export: one row per in-scope string of a locale with where it is shown, its width limit and its notes, in sections and in the candidate's flow order; the two optional inputs and their fixed formats; and, against the real catalogues and source, that no in-scope string is missing and none appears twice.
 */

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readCsv, ReviewInputError } from './csv.ts';
import {
  buildReviewRows,
  COLUMNS,
  exportReviewSheets,
  MAIL_TEMPLATES,
  parseShortened,
  parseWidths,
  readDraftKeys
} from './exportReviewSheets.ts';
import { buildKeyUsage } from './keyUsage.ts';
import {
  ADMIN_FILE_PREFIX,
  CONTESTANT_FILE_PREFIX,
  REVIEW_LOCALES,
  SHARED_FILES,
  VOTER_SV_KEYS
} from './reviewScope.ts';
import { collectStrings } from '../i18n/messageCatalog.ts';
import type { ReviewLocale } from './reviewScope.ts';

let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'review-export-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

/**
 * Write the sandbox's files.
 * @param files - File contents by path relative to the sandbox root; an object is written as JSON.
 */
async function tree(files: Record<string, string | object>): Promise<void> {
  for (const [file, content] of Object.entries(files)) {
    const full = path.join(root, file);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, typeof content === 'string' ? content : JSON.stringify(content, null, 2) + '\n');
  }
}

/** A plural message in the inlang form, one text per count. */
function plural(one: string, other: string): Array<object> {
  return [
    {
      declarations: ['input count', 'local countPlural = count: plural'],
      selectors: ['countPlural'],
      match: { 'countPlural=one': one, 'countPlural=*': other }
    }
  ];
}

/** The sandbox catalogue in en, fi and sv, and the source that uses it. */
async function sandbox(): Promise<void> {
  const files: Record<string, string | object> = {};
  for (const locale of ['en', 'fi', 'sv']) {
    const tag = locale === 'en' ? '' : ` ${locale}`;
    files[`messages/${locale}/contestantApp.login.json`] = {
      'contestantApp.login': { title: `Sign in${tag}`, submit: `Continue${tag}`, unused: `Unused${tag}` }
    };
    files[`messages/${locale}/common.json`] = {
      common: {
        login: `Log in${tag}`,
        voterOnly: `Voters${tag}`,
        count: plural(`One${tag}`, `{count}${tag}`),
        ...(locale === 'fi' ? { fiOnly: 'Vain suomeksi' } : {})
      }
    };
    files[`messages/${locale}/error.json`] = { error: { default: `Error${tag}`, voterError: `Oops${tag}` } };
    files[`messages/${locale}/adminApp.jobs.json`] = { 'adminApp.jobs': { draft: `Draft${tag}`, old: `Old${tag}` } };
    files[`messages/${locale}/results.json`] = { results: { alliance: { numShown: plural(`1${tag}`, `n${tag}`) } } };
  }
  files['src/routes/contestant/login/+page.svelte'] = [
    "<h1>{t('contestantApp.login.title')}</h1>",
    "<Button text={t('contestantApp.login.submit')} />",
    "<p>{t('common.login')} {t('error.default')} {t('common.count', { count })}</p>"
  ].join('\n');
  files['src/routes/contestant/(protected)/settings/+page.svelte'] = "<p>{t('common.fiOnly')}</p>";
  files['src/routes/(voters)/results/+page.svelte'] = "<p>{t('common.voterOnly')} {t('error.voterError')}</p>";
  await tree(files);
}

const MAILS = {
  SIGN_IN_MAIL_TEMPLATES: {
    en: { subject: '{appName}: Sign-in link', intro: 'Open this link:' },
    fi: { subject: '{appName}: Kirjautumislinkki', intro: 'Avaa linkki:' },
    sv: { subject: '{appName}: Inloggningslänk', intro: 'Öppna länken:' }
  }
};

/**
 * Build the rows of the sandbox for a locale.
 */
function rows(locale: ReviewLocale, extra: Partial<Parameters<typeof buildReviewRows>[0]> = {}) {
  return buildReviewRows({
    locale,
    messagesDir: path.join(root, 'messages'),
    mailTemplates: MAILS,
    keyUsage: buildKeyUsage({ srcDir: path.join(root, 'src'), messagesDir: path.join(root, 'messages') }),
    draftKeys: new Set(['adminApp.jobs.draft']),
    ...extra
  });
}

describe('buildReviewRows', () => {
  it('holds one row per in-scope leaf, plural variants apart, with its source, text, screen and empty review columns', async () => {
    await sandbox();
    const fi = rows('fi');
    const byId = new Map(fi.map((row) => [row.id, row]));
    const title = byId.get('catalogue:fi/contestantApp.login.json#contestantApp.login.title');
    expect(title).toMatchObject({
      key: 'contestantApp.login.title',
      en: 'Sign in',
      current: 'Sign in fi',
      whereShown: 'contestant/login',
      corrected: '',
      reviewerComment: '',
      section: 1
    });
    expect(byId.get('catalogue:fi/common.json#common.count#0/countPlural=one')?.current).toBe('One fi');
    expect(byId.get('catalogue:fi/common.json#common.count#0/countPlural=*')?.current).toBe('{count} fi');
    expect(byId.get('catalogue:fi/contestantApp.login.json#contestantApp.login.unused')).toMatchObject({
      section: 1,
      whereShown: 'not found by the map'
    });
    expect(byId.get('catalogue:fi/common.json#common.voterOnly')?.section).toBe(5);
    expect(byId.get('catalogue:fi/common.json#common.fiOnly')).toMatchObject({ en: '', section: 1 });
    expect(byId.get('catalogue:fi/common.json#common.fiOnly')?.note).toMatch(/no en source/);
    expect(new Set(fi.map((row) => row.id)).size).toBe(fi.length);
  });

  it('takes a key of any other catalogue file only when the Contestant App uses it', async () => {
    await sandbox();
    const ids = rows('fi').map((row) => row.id);
    expect(ids).toContain('catalogue:fi/error.json#error.default');
    expect(ids).not.toContain('catalogue:fi/error.json#error.voterError');
    expect(rows('fi').find((row) => row.key === 'error.default')?.section).toBe(1);
  });

  it('adds one row per mail sentence of the locale, the Admin App drafts only, and the voter strings for sv only', async () => {
    await sandbox();
    const fi = rows('fi');
    const subject = fi.find((row) => row.id === 'mail:SIGN_IN_MAIL_TEMPLATES.fi.subject');
    expect(subject).toMatchObject({
      en: '{appName}: Sign-in link',
      current: '{appName}: Kirjautumislinkki',
      whereShown: 'mail: sign-in',
      section: 2
    });
    expect(fi.filter((row) => row.section === 2)).toHaveLength(2);
    expect(fi.find((row) => row.key === 'adminApp.jobs.draft')?.section).toBe(3);
    expect(fi.find((row) => row.key === 'adminApp.jobs.old')).toBeUndefined();
    expect(fi.find((row) => row.key === 'results.alliance.numShown')).toBeUndefined();
    const sv = rows('sv').filter((row) => row.key === 'results.alliance.numShown');
    expect(sv.map((row) => row.section)).toEqual([4, 4]);
  });

  it('orders the rows by section, then by the flow, then by key', async () => {
    await sandbox();
    const fi = rows('fi');
    const sections = fi.map((row) => row.section);
    expect(sections).toEqual([...sections].sort());
    const first = fi.filter((row) => row.section === 1).map((row) => row.key);
    expect(first.indexOf('contestantApp.login.title')).toBeLessThan(first.indexOf('common.fiOnly'));
    expect(first.indexOf('common.fiOnly')).toBeLessThan(first.indexOf('contestantApp.login.unused'));
  });

  it('notes a read-first row and a shortened string, and states a measured width limit', async () => {
    await sandbox();
    const fi = rows('fi', {
      shortened: [
        { key: 'contestantApp.login.submit', locale: 'fi', old: 'Jatka eteenpäin', new: 'Continue fi', why: 'fit' }
      ],
      widths: { viewportWidth: 320, measuredAt: '2026-12-05', kinds: { button: { boxPx: 240, avgGlyphPx: 8 } } }
    });
    const byKey = new Map(fi.map((row) => [row.key, row]));
    expect(byKey.get('common.login')?.note).toMatch(/read first/);
    expect(byKey.get('contestantApp.login.submit')?.note).toBe('shortened to fit 320 px; was: Jatka eteenpäin');
    expect(byKey.get('contestantApp.login.submit')?.widthLimit).toBe(
      'button at 320 px: wraps between words; one word must fit about 30 characters'
    );
    expect(byKey.get('contestantApp.login.title')?.widthLimit).toBe('');
    expect(fi.find((row) => row.id === 'mail:SIGN_IN_MAIL_TEMPLATES.fi.subject')?.note).toMatch(/read first/);
  });
});

describe('parseShortened and parseWidths', () => {
  it('reads the single line none and the five-column table, and refuses any other shape', () => {
    expect(parseShortened('none\n')).toEqual([]);
    expect(
      parseShortened(
        '| key | locale | old | new | why |\n|---|---|---|---|---|\n| common.login | sv | Logga in \\| nu | Logga in | 320 px |\n'
      )
    ).toEqual([{ key: 'common.login', locale: 'sv', old: 'Logga in | nu', new: 'Logga in', why: '320 px' }]);
    expect(() => parseShortened('| key | old | new |\n|---|---|---|\n')).toThrow(/key \| locale/);
    expect(() =>
      parseShortened('| key | locale | old | new | why |\n|---|---|---|---|---|\n| a | da | b | c | d |\n')
    ).toThrow();
  });

  it('reads the documented widths and refuses a file without kinds', () => {
    const widths = { viewportWidth: 320, measuredAt: '2026-12-05', kinds: { h1: { boxPx: 288, avgGlyphPx: 14.5 } } };
    expect(parseWidths(JSON.stringify(widths))).toEqual(widths);
    expect(() => parseWidths(JSON.stringify({ viewportWidth: 320, measuredAt: '2026-12-05' }))).toThrow(/kinds/);
    expect(() => parseWidths(JSON.stringify({ ...widths, kinds: { link: { boxPx: 1, avgGlyphPx: 1 } } }))).toThrow(
      /link/
    );
  });
});

describe('exportReviewSheets', () => {
  it('writes the sheet and its JSON twin and returns the count of each section', async () => {
    await sandbox();
    const outDir = path.join(root, 'out');
    const counts = await exportReviewSheets({
      locale: 'fi',
      outDir,
      messagesDir: path.join(root, 'messages'),
      srcDir: path.join(root, 'src'),
      mailTemplates: MAILS,
      draftKeys: new Set(['adminApp.jobs.draft'])
    });
    const sheet = readCsv(new Uint8Array(await readFile(path.join(outDir, 'fi.csv'))));
    const twin = JSON.parse(await readFile(path.join(outDir, 'fi.json'), 'utf8'));
    expect(sheet[0]).toEqual([...COLUMNS]);
    expect(sheet).toHaveLength(twin.rows.length + 1);
    expect(twin.locale).toBe('fi');
    expect(Object.values(counts).reduce((sum, count) => sum + count, 0)).toBe(twin.rows.length);
    expect(counts[2]).toBe(2);
  });

  it('exports no Admin App drafts without a revision to read them against', async () => {
    await sandbox();
    const counts = await exportReviewSheets({
      locale: 'fi',
      outDir: path.join(root, 'out'),
      messagesDir: path.join(root, 'messages'),
      srcDir: path.join(root, 'src'),
      mailTemplates: MAILS
    });
    expect(counts[3]).toBe(0);
  });
});

describe('readDraftKeys', () => {
  /** Run git in the sandbox repository. */
  function git(...args: Array<string>): string {
    return execFileSync('git', ['-c', 'user.name=review', '-c', 'user.email=review@example.org', ...args], {
      cwd: root,
      encoding: 'utf8'
    });
  }

  /** A sandbox repository with one committed Admin App file, then that file changed and a second one added. */
  async function repository(): Promise<string> {
    const localeDir = path.join(root, 'messages', 'fi');
    await mkdir(localeDir, { recursive: true });
    git('init', '--quiet');
    await writeFile(
      path.join(localeDir, 'adminApp.jobs.json'),
      JSON.stringify({ adminApp: { jobs: { kept: 'Pidetty', changed: 'Vanha' } } })
    );
    git('add', '.');
    git('commit', '--quiet', '-m', 'base');
    await writeFile(
      path.join(localeDir, 'adminApp.jobs.json'),
      JSON.stringify({ adminApp: { jobs: { kept: 'Pidetty', changed: 'Uusi', added: 'Lisätty' } } })
    );
    await writeFile(
      path.join(localeDir, 'adminApp.users.json'),
      JSON.stringify({ adminApp: { users: { title: 'Käyttäjät' } } })
    );
    return path.join(root, 'messages');
  }

  it('holds the strings changed or added since the revision, a file new since then whole', async () => {
    const messagesDir = await repository();
    expect(readDraftKeys('fi', messagesDir, 'HEAD')).toEqual(
      new Set(['adminApp.jobs.changed', 'adminApp.jobs.added', 'adminApp.users.title'])
    );
  });

  it('refuses a revision git does not know', async () => {
    const messagesDir = await repository();
    expect(() => readDraftKeys('fi', messagesDir, 'no-such-revision')).toThrow(ReviewInputError);
  });
});

describe('the real catalogues', () => {
  const frontendDir = path.resolve(__dirname, '..', '..');
  const messagesDir = path.join(frontendDir, 'messages');
  const keyUsage = buildKeyUsage({ srcDir: path.join(frontendDir, 'src'), messagesDir });

  /** Every key literal of a file, checked against the catalogue. */
  function literalKeys(file: string, catalogueKeys: ReadonlySet<string>): Array<string> {
    const content = readFileSync(file, 'utf8');
    return [...content.matchAll(/t\(\s*'([A-Za-z][\w.]*)'/g)]
      .map((match) => match[1])
      .filter((key) => catalogueKeys.has(key));
  }

  for (const locale of REVIEW_LOCALES) {
    it(`exports every in-scope ${locale} string once`, () => {
      const draftKeys = readDraftKeys(locale, messagesDir, 'HEAD');
      const sheet = buildReviewRows({ locale, messagesDir, mailTemplates: MAIL_TEMPLATES, keyUsage, draftKeys });
      const ids = sheet.map((row) => row.id);
      expect(new Set(ids).size, 'no id twice').toBe(ids.length);

      const expected = new Set<string>();
      const catalogueKeys = new Set<string>();
      const localeDir = path.join(messagesDir, locale);
      for (const file of readdirSync(localeDir)) {
        const strings: Array<[string, string]> = [];
        collectStrings(JSON.parse(readFileSync(path.join(localeDir, file), 'utf8')), '', strings);
        for (const [key] of strings) {
          const base = key.split('#')[0];
          catalogueKeys.add(base);
          const inScope =
            file.startsWith(CONTESTANT_FILE_PREFIX) ||
            (SHARED_FILES as ReadonlyArray<string>).includes(file) ||
            keyUsage.usageOf(base).contestantApp ||
            (file.startsWith(ADMIN_FILE_PREFIX) && draftKeys.has(key)) ||
            (locale === 'sv' && (VOTER_SV_KEYS as ReadonlyArray<string>).includes(base));
          if (inScope) expected.add(`catalogue:${locale}/${file}#${key}`);
        }
      }
      for (const [constant, templates] of Object.entries(MAIL_TEMPLATES))
        for (const part of Object.keys(templates[locale] ?? {})) expected.add(`mail:${constant}.${locale}.${part}`);
      expect(new Set(ids)).toEqual(expected);

      const keys = new Set(sheet.map((row) => row.key));
      for (const key of [
        'error.wrongEmailOrPassword',
        'error.default',
        'error.general',
        'privacy.trackingOptOut.label'
      ])
        expect(keys.has(key), key).toBe(true);
      expect([...keys].some((key) => key.startsWith('privacy.usageData.'))).toBe(true);
      expect([...keys].some((key) => key.startsWith('entityDetails.'))).toBe(true);
      const ancestors = [
        path.join(frontendDir, 'src/routes/+layout.svelte'),
        path.join(frontendDir, 'src/routes/+error.svelte'),
        ...readdirSync(path.join(frontendDir, 'src/lib/layouts/main'))
          .filter((name) => /\.(svelte|ts)$/.test(name) && !name.includes('.test.'))
          .map((name) => path.join(frontendDir, 'src/lib/layouts/main', name))
      ];
      for (const file of ancestors)
        for (const key of literalKeys(file, catalogueKeys)) expect(keys.has(key), `${key} of ${file}`).toBe(true);
    });
  }
});
