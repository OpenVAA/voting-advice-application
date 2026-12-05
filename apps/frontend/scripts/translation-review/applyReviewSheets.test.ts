// @vitest-environment node
/**
 * Applying a returned review sheet: a correction changes the text of one string and nothing else, in a catalogue file or in the mail templates, and any row that is unknown, stale, edited outside its `corrected` column, changes a placeholder or a tag, or equals English unconfirmed cancels the whole write. Every case runs in a sandbox copy; the real catalogues are never touched.
 */

import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyReviewSheets } from './applyReviewSheets.ts';
import { CannotDecideError, readCsv, writeCsv } from './csv.ts';
import { exportReviewSheets } from './exportReviewSheets.ts';

let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'review-apply-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const MAIL_SOURCE = `export const DEFAULT_APP_NAMES = Object.freeze({
  en: 'Election Compass',
  fi: 'Vaalikone',
  sv: 'Valkompassen'
});

function sentences(subject: string, intro: string) {
  return Object.freeze({ subject, intro });
}

export const SIGN_IN_MAIL_TEMPLATES = Object.freeze({
  en: sentences('{appName}: Sign-in link', 'Open this link:'),
  fi: sentences('{appName}: Kirjautumislinkki', 'Avaa tämä linkki:'),
  sv: sentences('{appName}: Inloggningslänk', 'Öppna länken:')
});

export const RECOVERY_MAIL_TEMPLATES = Object.freeze({
  en: Object.freeze({ subject: '{appName}: Password reset', intro: 'Open this link:' }),
  fi: Object.freeze({ subject: '{appName}: Salasanan vaihto', intro: 'Avaa tämä linkki:' }),
  sv: Object.freeze({ subject: '{appName}: Byt lösenord', intro: 'Öppna länken:' })
});
`;

const MAILS = {
  SIGN_IN_MAIL_TEMPLATES: {
    en: { subject: '{appName}: Sign-in link', intro: 'Open this link:' },
    fi: { subject: '{appName}: Kirjautumislinkki', intro: 'Avaa tämä linkki:' }
  },
  RECOVERY_MAIL_TEMPLATES: {
    en: { subject: '{appName}: Password reset', intro: 'Open this link:' },
    fi: { subject: '{appName}: Salasanan vaihto', intro: 'Avaa tämä linkki:' }
  }
};

const CATALOGUE = {
  en: {
    'common.json': {
      common: {
        greeting: 'Hello {name}',
        sent: 'Sent to <strong>{email}</strong>',
        save: 'Save',
        count: [
          {
            declarations: ['input count', 'local countPlural = count: plural'],
            selectors: ['countPlural'],
            match: { 'countPlural=one': 'One answer', 'countPlural=*': '{count} answers' }
          }
        ]
      }
    },
    'dynamic.json': { dynamic: { appName: 'Election Compass' } }
  },
  fi: {
    'common.json': {
      common: {
        greeting: 'Hei {name}',
        sent: 'Lähetetty osoitteeseen <strong>{email}</strong>',
        save: 'Tallenna',
        count: [
          {
            declarations: ['input count', 'local countPlural = count: plural'],
            selectors: ['countPlural'],
            match: { 'countPlural=one': 'Yksi vastaus', 'countPlural=*': '{count} vastausta' }
          }
        ]
      }
    },
    'dynamic.json': { dynamic: { appName: 'Vaalikone' } }
  }
};

/** Paths of the sandbox. */
function paths() {
  return {
    messagesDir: path.join(root, 'messages'),
    mailTemplatesPath: path.join(root, 'mailTemplates.ts'),
    sheetPath: path.join(root, 'out', 'fi.csv'),
    twinPath: path.join(root, 'out', 'fi.json')
  };
}

/** Write the sandbox catalogue and mail templates, export the fi sheet and return the bytes of every file before any apply. */
async function sandbox(): Promise<Map<string, string>> {
  const { messagesDir, mailTemplatesPath } = paths();
  for (const [locale, files] of Object.entries(CATALOGUE))
    for (const [file, content] of Object.entries(files)) {
      await mkdir(path.join(messagesDir, locale), { recursive: true });
      await writeFile(path.join(messagesDir, locale, file), JSON.stringify(content, null, 2) + '\n');
    }
  await writeFile(mailTemplatesPath, MAIL_SOURCE);
  await mkdir(path.join(root, 'src'), { recursive: true });
  await exportReviewSheets({
    locale: 'fi',
    outDir: path.join(root, 'out'),
    messagesDir,
    srcDir: path.join(root, 'src'),
    mailTemplates: MAILS,
    draftKeys: new Set()
  });
  return snapshot();
}

/** The text of every catalogue file and of the mail templates. */
async function snapshot(): Promise<Map<string, string>> {
  const { messagesDir, mailTemplatesPath } = paths();
  const files = new Map<string, string>();
  for (const [locale, entries] of Object.entries(CATALOGUE))
    for (const file of Object.keys(entries)) {
      const full = path.join(messagesDir, locale, file);
      files.set(full, await readFile(full, 'utf8'));
    }
  files.set(mailTemplatesPath, await readFile(mailTemplatesPath, 'utf8'));
  return files;
}

/**
 * Fill the returned sheet: set columns of rows by id, or add a row.
 * @param edits - Per row id, the columns to set.
 * @param delimiter - `;` writes the sheet as a spreadsheet in a Finnish locale saves it.
 */
async function returnSheet(edits: Record<string, Record<string, string>>, delimiter = ','): Promise<void> {
  const { sheetPath } = paths();
  const [header, ...rows] = readCsv(new Uint8Array(await readFile(sheetPath)));
  for (const [id, values] of Object.entries(edits)) {
    let row = rows.find((cells) => cells[header.indexOf('id')] === id);
    if (!row) {
      row = header.map(() => '');
      row[header.indexOf('id')] = id;
      rows.push(row);
    }
    for (const [name, value] of Object.entries(values)) row[header.indexOf(name)] = value;
  }
  let bytes = writeCsv([header, ...rows]);
  if (delimiter === ';')
    bytes = new TextEncoder().encode(new TextDecoder().decode(bytes).replace(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/gm, ';'));
  await writeFile(sheetPath, bytes);
}

/** Apply the returned sheet in the sandbox. */
function apply(sameAsEnConfirmed: Array<string> = []) {
  return applyReviewSheets({ ...paths(), sameAsEnConfirmed });
}

const FI_COMMON = path.join('messages', 'fi', 'common.json');

describe('applyReviewSheets', () => {
  it('writes exactly the corrected leaf and keeps every other byte and the key set', async () => {
    const before = await sandbox();
    await returnSheet({ 'catalogue:fi/common.json#common.save': { corrected: 'Tallenna muutokset' } }, ';');
    const result = await apply();
    expect(result.refusals).toEqual([]);
    expect(result.applied).toEqual(['catalogue:fi/common.json#common.save']);
    expect(result.touchedFiles).toEqual([path.join(root, FI_COMMON)]);
    const expected = structuredClone(CATALOGUE.fi['common.json']);
    expected.common.save = 'Tallenna muutokset';
    const after = await snapshot();
    expect(after.get(path.join(root, FI_COMMON))).toBe(JSON.stringify(expected, null, 2) + '\n');
    for (const [file, text] of before)
      if (file !== path.join(root, FI_COMMON)) expect(after.get(file), file).toBe(text);
  });

  it('writes a corrected plural variant alone', async () => {
    await sandbox();
    await returnSheet({
      'catalogue:fi/common.json#common.count#0/countPlural=one': { corrected: 'Yksi ainoa vastaus' }
    });
    expect((await apply()).refusals).toEqual([]);
    const tree = JSON.parse(await readFile(path.join(root, FI_COMMON), 'utf8'));
    expect(tree.common.count[0].match).toEqual({
      'countPlural=one': 'Yksi ainoa vastaus',
      'countPlural=*': '{count} vastausta'
    });
  });

  it('replaces a mail sentence where it occurs once, and refuses one that occurs twice', async () => {
    await sandbox();
    await returnSheet({
      'mail:SIGN_IN_MAIL_TEMPLATES.fi.subject': { corrected: "{appName}: Kirjautumislinkki, joka on 'uusi'" }
    });
    const result = await apply();
    expect(result.refusals).toEqual([]);
    const source = await readFile(paths().mailTemplatesPath, 'utf8');
    expect(source).toContain('"{appName}: Kirjautumislinkki, joka on \'uusi\'"');
    expect(source).not.toContain("'{appName}: Kirjautumislinkki'");

    await returnSheet({ 'mail:SIGN_IN_MAIL_TEMPLATES.fi.intro': { corrected: 'Avaa linkki:' } });
    const before = await snapshot();
    const refused = await apply();
    expect(refused.refusals.map((refusal) => refusal.id)).toContain('mail:SIGN_IN_MAIL_TEMPLATES.fi.intro');
    expect(refused.refusals.find((refusal) => refusal.id === 'mail:SIGN_IN_MAIL_TEMPLATES.fi.intro')?.reason).toMatch(
      /occurs 2 times/
    );
    expect(await snapshot()).toEqual(before);
  });

  it('mirrors a corrected app name into the default app names of the mails', async () => {
    await sandbox();
    await returnSheet({ 'catalogue:fi/dynamic.json#dynamic.appName': { corrected: 'Vaalikone 2027' } });
    const result = await apply();
    expect(result.refusals).toEqual([]);
    expect(result.touchedFiles).toContain(paths().mailTemplatesPath);
    const source = await readFile(paths().mailTemplatesPath, 'utf8');
    expect(source).toContain("  fi: 'Vaalikone 2027',");
    expect(source).toContain("  sv: 'Valkompassen'");
  });

  it('treats an empty correction and one equal to the current text as no change', async () => {
    const before = await sandbox();
    await returnSheet({
      'catalogue:fi/common.json#common.save': { corrected: '' },
      'catalogue:fi/common.json#common.greeting': { corrected: 'Hei {name}' }
    });
    const result = await apply();
    expect(result).toMatchObject({ applied: [], touchedFiles: [], refusals: [] });
    expect(await snapshot()).toEqual(before);
  });

  const REFUSALS: Array<[string, Record<string, Record<string, string>>, RegExp, (() => Promise<void>)?]> = [
    [
      'an unknown id',
      { 'catalogue:fi/common.json#common.renamed': { corrected: 'Uusi', current: 'Vanha' } },
      /unknown/
    ],
    [
      'a row whose current text the tree no longer holds',
      { 'catalogue:fi/common.json#common.save': { corrected: 'Tallenna nyt' } },
      /stale/,
      async () => {
        const file = path.join(root, FI_COMMON);
        await writeFile(file, (await readFile(file, 'utf8')).replace('"Tallenna"', '"Talleta"'));
      }
    ],
    [
      'a row whose current text the reviewer edited',
      { 'catalogue:fi/common.json#common.save': { current: 'Talleta', corrected: 'Tallenna nyt' } },
      /current/
    ],
    [
      'a changed placeholder',
      { 'catalogue:fi/common.json#common.greeting': { corrected: 'Hei {nimi}' } },
      /placeholder/
    ],
    [
      'a changed tag',
      { 'catalogue:fi/common.json#common.sent': { corrected: 'Lähetetty osoitteeseen <em>{email}</em>' } },
      /tag/
    ],
    [
      'a correction equal to English, unconfirmed',
      { 'catalogue:fi/common.json#common.save': { corrected: 'Save' } },
      /English/
    ],
    [
      'a stale mail sentence',
      { 'mail:RECOVERY_MAIL_TEMPLATES.fi.subject': { corrected: '{appName}: Uusi salasana' } },
      /stale/,
      async () => {
        const file = paths().mailTemplatesPath;
        await writeFile(file, (await readFile(file, 'utf8')).replace('Salasanan vaihto', 'Salasanan palautus'));
      }
    ]
  ];

  for (const [name, edits, reason, change] of REFUSALS) {
    it(`refuses ${name} and writes nothing, not even the valid rows`, async () => {
      await sandbox();
      await change?.();
      await returnSheet({
        ...edits,
        'catalogue:fi/common.json#common.count#0/countPlural=*': { corrected: '{count} vastausta yhteensä' }
      });
      const before = await snapshot();
      const result = await apply();
      const [id] = Object.keys(edits);
      expect(result.refusals.map((refusal) => refusal.id)).toEqual([id]);
      expect(result.refusals[0].reason).toMatch(reason);
      expect(result.applied).toEqual([]);
      expect(await snapshot()).toEqual(before);
    });
  }

  it('applies a correction equal to English once its id is confirmed', async () => {
    await sandbox();
    await returnSheet({ 'catalogue:fi/common.json#common.save': { corrected: 'Save' } });
    expect((await apply(['catalogue:fi/common.json#common.save'])).applied).toEqual([
      'catalogue:fi/common.json#common.save'
    ]);
  });

  it('cannot decide on a sheet without its id or corrected column, or one that is not UTF-8', async () => {
    await sandbox();
    const { sheetPath } = paths();
    await writeFile(
      sheetPath,
      writeCsv([
        ['key', 'corrected'],
        ['common.save', 'Tallenna nyt']
      ])
    );
    await expect(apply()).rejects.toThrow(CannotDecideError);
    await writeFile(
      sheetPath,
      writeCsv([
        ['id', 'current'],
        ['catalogue:fi/common.json#common.save', 'Tallenna']
      ])
    );
    await expect(apply()).rejects.toThrow(/corrected/);
    await writeFile(sheetPath, new Uint8Array([0x69, 0x64, 0x2c, 0xe4, 0x0a]));
    await expect(apply()).rejects.toThrow(/CSV UTF-8/);
  });
});
