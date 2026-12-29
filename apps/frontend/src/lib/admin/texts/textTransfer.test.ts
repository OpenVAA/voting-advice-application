/**
 * The translator's sheet from a file to its commit: what a sheet changes, what refuses it, and what of it is left out.
 */
import { describe, expect, it } from 'vitest';
import { createImportSession } from '#lib/admin/collections/import/importSession.svelte.ts';
import { TEXT_CATALOG } from '#lib/testing/__mocks__/text-catalog.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import { TEXT_TRANSFER } from './textTransfer';
import type { CheckedReply } from '#lib/admin/collections/import/importPlan.type.ts';

const KEYS = ['common.greeting', 'common.next'];
const HEADER = 'format_version,kind,external_id,text.en,text.fi';

const CHECKED: CheckedReply = {
  type: 'checked',
  stored: {
    items: {
      texts: KEYS.map((key) => ({
        item: { external_id: key, text: { en: TEXT_CATALOG[key].shipped.en, fi: TEXT_CATALOG[key].shipped.fi } },
        updated_at: '{"en":null,"fi":null}'
      }))
    },
    references: {},
    context: { texts: Object.fromEntries(KEYS.map((key) => [key, TEXT_CATALOG[key]])), total: 6 }
  }
} as unknown as CheckedReply;

async function sessionOf(...rows: Array<string>) {
  const session = createImportSession({
    description: TEXT_TRANSFER,
    commands: fakeAdminCommands(() => ({ type: 'success', status: 200, data: CHECKED })),
    locales: ['en', 'fi'],
    defaultLocale: 'en'
  });
  await session.choose(new File([[HEADER, ...rows].join('\n')], 'texts.csv'));
  return session;
}

describe('TEXT_TRANSFER', () => {
  it('offers the Voter and the Contestant App for export at first', () => {
    const initial = TEXT_TRANSFER.exportOptions?.filter((option) => option.initial).map(({ key }) => key);
    expect(initial).toEqual(['voter', 'contestant']);
  });

  it('commits only the texts that the sheet changes, over the versions read', async () => {
    const { plan } = await sessionOf(
      '1,text,common.next,Next,Eteenpäin',
      '1,text,common.greeting,"It\'\'s {name}, <b>hello</b>",Hei {name}'
    );
    expect(plan!.commit!.items.texts).toEqual([
      expect.objectContaining({ external_id: 'common.next', text: { en: 'Next', fi: 'Eteenpäin' } })
    ]);
    expect(plan!.commit!.versions).toEqual([
      { kind: 'text', external_id: 'common.next', updated_at: '{"en":null,"fi":null}' }
    ]);
    expect(plan!.absentCount).toBe(4);
  });

  it('names the cell of a text that breaks a rule and leaves nothing to commit', async () => {
    const { plan } = await sessionOf('1,text,common.greeting,Hello,Hei {name}');
    expect(plan!.commit).toBeFalsy();
    expect(plan!.rows[0].issues).toEqual([
      expect.objectContaining({
        code: 'missingParameters',
        path: ['texts', 0, 'text', 'en'],
        params: { names: '{name}' }
      })
    ]);
  });

  it('leaves out a text the apps no longer have, and says so', async () => {
    const { plan, commitReason } = await sessionOf('1,text,gone.key,Bye,Hei');
    expect(plan!.rows).toEqual([]);
    expect(plan!.fileNotices).toContainEqual({ code: 'unknownTexts', params: { count: 1, keys: 'gone.key' } });
    expect(commitReason).toEqual({ kind: 'nothing' });
  });
});
