import { describe, expect, it } from 'vitest';
import writeExcelFile from 'write-excel-file/browser';
import { readListFile } from './readListFile';

describe('readListFile', () => {
  const ROWS = { header: ['Nimi', 'Synt.'], rows: [['Äijälä', '1.2.1990']] };

  it.each([
    ['UTF-8', new TextEncoder().encode('Nimi;Synt.\r\n;\r\nÄijälä;1.2.1990\r\n')],
    ['Windows-1252', Uint8Array.from('Nimi;Synt.\nÄijälä;1.2.1990\n', (letter) => letter.charCodeAt(0))]
  ])('reads a CSV file in %s, without its blank rows', async (_, bytes) => {
    expect(await readListFile(new File([bytes], 'list.CSV'))).toEqual({ type: 'read', table: ROWS });
  });

  it('reads the dates of a workbook', async () => {
    const sheet = [
      [{ value: 'Date' }, { value: 'Number' }],
      [
        { value: new Date(Date.UTC(1990, 0, 15)), type: Date, format: 'dd.mm.yyyy' },
        { value: 7, type: Number }
      ]
    ];
    const workbook = await writeExcelFile(sheet as never, {}, { worker: false } as never).toBlob();
    expect(await readListFile(new File([workbook], 'list.xlsx'))).toEqual({
      type: 'read',
      table: { header: ['Date', 'Number'], rows: [['1990-01-15', '7']] }
    });
  });

  it('refuses another type, a broken file and one without rows', async () => {
    expect(await readListFile(new File(['x'], 'list.pdf'))).toMatchObject({
      key: 'adminApp.officialList.file.wrongType'
    });
    expect(await readListFile(new File(['x'], 'list.xlsx'))).toMatchObject({
      key: 'adminApp.officialList.file.unreadable'
    });
    expect(await readListFile(new File(['Nimi;Synt.'], 'list.csv'))).toMatchObject({
      key: 'adminApp.officialList.file.empty'
    });
  });
});
