/**
 * Writing an export file in the browser: its name, its content in either format, and the download.
 */

import { QUESTION_FORMAT, readCsv } from '@openvaa/app-shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as exportFile from '#lib/admin/collections/import/writeExportFile.ts';
import { readXlsxRows, XLSX_MIME_TYPE } from '#lib/admin/collections/import/xlsx.ts';
import { allQuestionTypesDocument } from './fixtures/storedSnapshot';
import type { QuestionInterchange } from '@openvaa/app-shared';

const { downloadBlob } = exportFile;
const exportBlob = exportFile.exportBlob.bind(null, QUESTION_FORMAT);

function exportFileName(project: string | null, ext: 'json' | 'csv' | 'xlsx', now: Date, timeZone?: string): string {
  return exportFile.exportFileName(project, 'questions', ext, now, timeZone);
}

const NOW = new Date('2026-12-15T23:30:00Z');

describe('exportFileName', () => {
  it('names the file after the project and the date in the admin time zone', () => {
    expect(exportFileName('Kuntavaalit 2027 — Helsinki', 'csv', NOW, 'Europe/Helsinki')).toBe(
      'kuntavaalit-2027-helsinki-questions-2026-12-16.csv'
    );
    expect(exportFileName('Kuntavaalit 2027 — Helsinki', 'json', NOW, 'UTC')).toBe(
      'kuntavaalit-2027-helsinki-questions-2026-12-15.json'
    );
  });

  it('keeps the letters and digits of every script', () => {
    expect(exportFileName('Ålands val Ünïcode Εκλογές', 'json', NOW, 'UTC')).toBe(
      'ålands-val-ünïcode-εκλογές-questions-2026-12-15.json'
    );
  });

  it('names an empty or symbol-only project "project"', () => {
    expect(exportFileName(null, 'csv', NOW, 'UTC')).toBe('project-questions-2026-12-15.csv');
    expect(exportFileName('', 'csv', NOW, 'UTC')).toBe('project-questions-2026-12-15.csv');
    expect(exportFileName(' — !! — ', 'xlsx', NOW, 'UTC')).toBe('project-questions-2026-12-15.xlsx');
  });

  it('trims a long name to 40 characters without a trailing dash', () => {
    const name = exportFileName('Municipal elections of the year 2027 in Helsinki', 'json', NOW, 'UTC');
    const project = name.replace(/-questions-2026-12-15\.json$/, '');
    expect(project.length).toBeLessThanOrEqual(40);
    expect(project).toBe('municipal-elections-of-the-year-2027-in');
    expect(exportFileName('a'.repeat(39) + ' b', 'json', NOW, 'UTC')).toBe(
      `${'a'.repeat(39)}-questions-2026-12-15.json`
    );
  });
});

describe('exportBlob', () => {
  it('writes JSON as the pretty-printed document with a trailing newline', async () => {
    const doc = allQuestionTypesDocument();
    const blob = await exportBlob(doc, 'json');
    expect(blob.type).toBe('application/json');
    const text = await blob.text();
    expect(text).toBe(JSON.stringify(doc, null, 2) + '\n');
    expect(JSON.parse(text)).toEqual(doc);
  });

  it('writes CSV with the byte order mark, CRLF, a column per locale and neutralised cells', async () => {
    const doc: QuestionInterchange = {
      format: 'openvaa-questions',
      version: 1,
      question_categories: [{ external_id: 'cat', name: { en: '=x' }, category_type: 'opinion' }],
      questions: []
    } as QuestionInterchange;
    const blob = await exportBlob(doc, 'csv', { locales: ['en', 'fi', 'sv'], expansion: 'default' });
    expect(blob.type).toBe('text/csv;charset=utf-8');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = new TextDecoder().decode(bytes.slice(3));
    const lines = text.split('\r\n');
    expect(lines.at(-1)).toBe('');
    expect(text.replace(/\r\n/g, '')).not.toContain('\n');
    const header = lines[0].split(',');
    for (const locale of ['en', 'fi', 'sv']) expect(header).toContain(`name.${locale}`);
    const row = lines[1].split(',');
    expect(row[header.indexOf('name.en')]).toBe("'=x");
  });
});

describe('exportBlob XLSX', () => {
  it('writes a workbook whose rows equal the CSV export rows for the same options', async () => {
    const doc = allQuestionTypesDocument();
    for (const expansion of ['default', 'all'] as const) {
      const options = { locales: ['en', 'fi', 'sv'], expansion };
      const xlsx = await exportBlob(doc, 'xlsx', options);
      expect(xlsx.type).toBe(XLSX_MIME_TYPE);
      const csv = readCsv(new Uint8Array(await (await exportBlob(doc, 'csv', options)).arrayBuffer()));
      if (!csv.success) throw new Error(csv.code);
      const read = await readXlsxRows(xlsx);
      if (!read.success) throw new Error(read.issues[0].code);
      expect([read.header, ...read.rows]).toEqual(csv.rows.filter((row) => row.some((cell) => cell !== '')));
    }
  });
});

describe('downloadBlob', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('clicks a temporary download link and revokes its object URL', () => {
    const createObjectURL = vi.fn(() => 'blob:export');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const clicked: Array<{ href: string; download: string; attached: boolean }> = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push({ href: this.href, download: this.download, attached: document.body.contains(this) });
    });
    const blob = new Blob(['{}'], { type: 'application/json' });

    downloadBlob(blob, 'project-questions-2026-12-15.json');

    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(clicked).toEqual([{ href: 'blob:export', download: 'project-questions-2026-12-15.json', attached: true }]);
    expect(document.querySelectorAll('a[download]')).toHaveLength(0);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:export');
  });
});
