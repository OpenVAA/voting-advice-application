/**
 * `ExportDialog.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters and fake Commands: the export posted when the dialog opens, the scope sentence, the format radios with Excel (XLSX) first and chosen, the Columns select shown for XLSX and CSV, the dialog held open with Download loading while the file is built, the notices of the images and the languages left out, the download under its file name with the dialog closed, the outcome reported and the `adminQuestions_exported` event sent, the refusal and failure banners with nothing downloaded, and no axe violation in any state.
 */

import { flattenTable, QUESTION_FORMAT } from '@openvaa/app-shared';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { exportFileName } from '#lib/admin/collections/import/writeExportFile.ts';
import { readXlsxRows, XLSX_MIME_TYPE } from '#lib/admin/collections/import/xlsx.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands, UNANSWERED } from '#lib/testing/fakeCommands.testUtils.ts';
import { failureReply, IMPORT_LOCALES, importFixture } from '../fixtures/importFiles';
import type * as WriteExportFile from '#lib/admin/collections/import/writeExportFile.ts';
import type { CommandResult } from '#lib/commands/index.ts';
import type { FakeCommandRun } from '#lib/testing/fakeCommands.testUtils.ts';
import type { ExportDialogProps } from './ExportDialog.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const mocks = vi.hoisted(() => ({
  downloadBlob: vi.fn(),
  track: vi.fn(),
  exportBlob: { hold: null as Promise<void> | null }
}));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    track: mocks.track,
    get locale() {
      return 'en';
    }
  })
}));

const runCommand = vi.fn<FakeCommandRun>();
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({ t, locale: 'en', commands: fakeAdminCommands(runCommand) })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false })
}));

vi.mock('#lib/admin/collections/import/writeExportFile.ts', async (importOriginal) => {
  const original = await importOriginal<typeof WriteExportFile>();
  return {
    ...original,
    downloadBlob: mocks.downloadBlob,
    exportBlob: async (...args: Parameters<typeof original.exportBlob>) => {
      if (mocks.exportBlob.hold) await mocks.exportBlob.hold;
      return original.exportBlob(...args);
    }
  };
});

const { default: ExportDialog } = await import('./ExportDialog.svelte');

const X = 'adminApp.import.export';
const NOW = new Date('2026-12-15T12:00:00Z');
const PROJECT = 'Kuntavaalit 2027';

let restoreDialogs: () => void;
let teardown: Array<() => void> = [];

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  mocks.downloadBlob.mockReset();
  mocks.track.mockReset();
  mocks.exportBlob.hold = null;
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  vi.useRealTimers();
});

function exportedReply(imageCount = 2, unservedLocales?: Array<string>): CommandResult {
  const { exported } = importFixture();
  return {
    type: 'success',
    status: 200,
    data: {
      type: 'exported',
      document: exported,
      imageCount,
      projectName: PROJECT,
      categories: 3,
      questions: 10,
      ...(unservedLocales ? { unservedLocales } : {})
    }
  };
}

type Rendered = {
  target: HTMLElement;
  opener: HTMLButtonElement;
  post: ReturnType<typeof vi.fn<FakeCommandRun>>;
  onExported: ReturnType<typeof vi.fn>;
};

async function settle(): Promise<void> {
  for (let i = 0; i < 10; i += 1) await tick();
  flushSync();
}

/** Mount the dialog beside its opener and open it. */
async function open(reply: CommandResult = exportedReply()): Promise<Rendered> {
  const target = document.body.appendChild(document.createElement('div'));
  const opener = target.appendChild(document.createElement('button'));
  opener.textContent = 'Export';
  runCommand.mockReset().mockResolvedValue(reply);
  const onExported = vi.fn();
  const props: ExportDialogProps = {
    locales: IMPORT_LOCALES,
    counts: { categories: 3, questions: 10 },
    onExported,
    'data-testid': 'admin-export-dialog'
  };
  const component = mount(ExportDialog, { target, props }) as unknown as { openModal: () => void };
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  opener.focus();
  component.openModal();
  flushSync();
  vi.advanceTimersByTime(1000);
  await settle();
  return { target, opener, post: runCommand, onExported };
}

function byTestId<TElement extends HTMLElement = HTMLElement>(target: HTMLElement, testId: string): TElement | null {
  return target.querySelector<TElement>(`[data-testid="${testId}"]`);
}

function dialogOf(target: HTMLElement): HTMLDialogElement {
  return byTestId<HTMLDialogElement>(target, 'admin-export-dialog')!;
}

function radio(target: HTMLElement, value: string): HTMLInputElement {
  return target.querySelector<HTMLInputElement>(`input[type="radio"][value="${value}"]`)!;
}

async function choose(target: HTMLElement, value: string): Promise<void> {
  radio(target, value).click();
  await settle();
}

async function download(target: HTMLElement): Promise<void> {
  byTestId(target, 'admin-export-download')!.click();
  await settle();
}

async function expectAccessible(target: HTMLElement): Promise<void> {
  vi.useRealTimers();
  await expectNoAxeViolations(target);
}

describe('ExportDialog', () => {
  it('posts the export on open and shows the scope, the format with XLSX first and chosen and the Columns select', async () => {
    const { target, post } = await open();
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith('exportRows', { transfer: 'questions', options: [] });
    const dialog = dialogOf(target);
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector('h2')?.textContent).toBe(`${X}.title`);
    expect(dialog.textContent).toContain(`${X}.scope${JSON.stringify({ categories: 3, questions: 10 })}`);
    const format = byTestId(target, 'admin-export-format')!;
    expect(format.querySelector('legend')?.textContent).toContain(`${X}.format.legend`);
    const radios = [...format.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(radios.map(({ value }) => value)).toEqual(['xlsx', 'csv', 'json']);
    expect(radio(target, 'xlsx').checked).toBe(true);
    expect(radio(target, 'csv').checked).toBe(false);
    expect(radio(target, 'json').checked).toBe(false);
    expect(document.activeElement).toBe(radio(target, 'xlsx'));
    expect(format.textContent).toContain(`${X}.format.xlsxHint`);
    const select = byTestId<HTMLSelectElement>(target, 'admin-export-expansion')!;
    expect([...select.options].map(({ value }) => value)).toEqual(['default', 'all', 'none']);
    expect(select.value).toBe('default');
    expect(dialog.textContent).toContain(`${X}.expansion.hint`);
    await expectAccessible(target);
  });

  it('keeps the Columns select for CSV', async () => {
    const { target } = await open();
    await choose(target, 'csv');
    expect(radio(target, 'csv').checked).toBe(true);
    expect(byTestId(target, 'admin-export-expansion')).not.toBeNull();
    await expectAccessible(target);
  });

  it('removes the Columns select when JSON is chosen', async () => {
    const { target } = await open();
    await choose(target, 'json');
    expect(radio(target, 'json').checked).toBe(true);
    expect(byTestId(target, 'admin-export-expansion')).toBeNull();
    expect(byTestId(target, 'admin-export-format')!.textContent).toContain(`${X}.format.jsonHint`);
    await expectAccessible(target);
  });

  it('counts the images the file leaves out in a static notice, and shows none without images', async () => {
    const { target } = await open();
    const notice = byTestId(target, 'admin-export-images-omitted')!;
    expect(notice.textContent).toContain(`${X}.imagesOmitted${JSON.stringify({ count: 2 })}`);
    expect(notice.getAttribute('role')).toBeNull();
    await expectAccessible(target);
  });

  it('names the languages the file leaves out in a static notice before the download', async () => {
    const { target } = await open(exportedReply(2, ['da']));
    const notice = byTestId(target, 'admin-export-unserved-locales')!;
    expect(notice.textContent).toContain(`${X}.unservedLocales${JSON.stringify({ languages: 'Danish' })}`);
    expect(notice.getAttribute('role')).toBeNull();
    expect(byTestId(target, 'admin-export-images-omitted')).not.toBeNull();
    await expectAccessible(target);
  });

  it.each([[[]], [undefined]])('shows no language notice for %j', async (unservedLocales) => {
    const { target } = await open(exportedReply(0, unservedLocales));
    expect(byTestId(target, 'admin-export-unserved-locales')).toBeNull();
  });

  it('shows no image notice when no image is left out', async () => {
    const { target } = await open(exportedReply(0));
    expect(byTestId(target, 'admin-export-images-omitted')).toBeNull();
  });

  it('downloads the XLSX file under its name with the Columns setting, closes and reports the outcome', async () => {
    const { target, onExported, opener } = await open();
    const select = byTestId<HTMLSelectElement>(target, 'admin-export-expansion')!;
    select.value = 'all';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    await download(target);
    await vi.waitFor(() => expect(mocks.downloadBlob).toHaveBeenCalledTimes(1));
    await settle();
    const fileName = exportFileName(PROJECT, 'questions', 'xlsx', NOW);
    const [blob, name] = mocks.downloadBlob.mock.calls[0] as [Blob, string];
    expect(name).toBe(fileName);
    expect(blob.type).toBe(XLSX_MIME_TYPE);
    const read = await readXlsxRows(blob);
    if (!read.success) throw new Error(read.issues[0].code);
    const all = flattenTable(QUESTION_FORMAT, importFixture().exported, { locales: IMPORT_LOCALES, expansion: 'all' });
    expect(read.header).toEqual(all[0]);
    expect(onExported).toHaveBeenCalledWith({ fileName, categories: 3, questions: 10, imageCount: 2 });
    expect(mocks.track.mock.calls).toEqual([['adminQuestions_exported', { format: 'xlsx' }]]);
    expect(dialogOf(target).open).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it('holds the dialog open with Download loading while the file is built', async () => {
    const { promise, resolve: release } = Promise.withResolvers<void>();
    mocks.exportBlob.hold = promise;
    const { target, onExported } = await open();
    await download(target);
    expect(dialogOf(target).open).toBe(true);
    expect(byTestId(target, 'admin-export-download')!.textContent).toContain('common.loading');
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
    await expectAccessible(target);
    release();
    await vi.waitFor(() => expect(onExported).toHaveBeenCalledTimes(1));
    await settle();
    expect(dialogOf(target).open).toBe(false);
  });

  it('downloads the CSV file under its name, closes and reports the outcome', async () => {
    const { target, onExported, opener } = await open();
    await choose(target, 'csv');
    await download(target);
    const fileName = exportFileName(PROJECT, 'questions', 'csv', NOW);
    expect(mocks.downloadBlob).toHaveBeenCalledTimes(1);
    const [blob, name] = mocks.downloadBlob.mock.calls[0] as [Blob, string];
    expect(name).toBe(fileName);
    expect(blob.type).toBe('text/csv;charset=utf-8');
    expect(mocks.track.mock.calls).toEqual([['adminQuestions_exported', { format: 'csv' }]]);
    expect(onExported).toHaveBeenCalledWith({ fileName, categories: 3, questions: 10, imageCount: 2 });
    expect(dialogOf(target).open).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it('downloads the JSON file when JSON is chosen', async () => {
    const { target } = await open();
    await choose(target, 'json');
    await download(target);
    const [blob, name] = mocks.downloadBlob.mock.calls[0] as [Blob, string];
    expect(name).toBe(exportFileName(PROJECT, 'questions', 'json', NOW));
    expect(blob.type).toBe('application/json');
    expect(mocks.track.mock.calls).toEqual([['adminQuestions_exported', { format: 'json' }]]);
  });

  it('shows the refusal of rows the format cannot carry, downloading nothing', async () => {
    const reply = failureReply(422, {
      type: 'refusedRows',
      items: [{ kind: 'question', id: '20000000-0000-4000-8000-000000000001', code: 'missing_external_id' }]
    });
    const { target, onExported } = await open(reply);
    await download(target);
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
    expect(onExported).not.toHaveBeenCalled();
    expect(mocks.track).not.toHaveBeenCalled();
    expect(dialogOf(target).open).toBe(true);
    const banner = dialogOf(target).querySelector('[role="alert"]')!;
    expect(banner.textContent).toContain(`${X}.refusedRows`);
    expect(banner.textContent).toContain(`${X}.refusedQuestions`);
    expect(banner.textContent).toContain('adminApp.import.issues.empty_external_id');
    await expectAccessible(target);
  });

  it.each([[UNANSWERED], [failureReply(500, { type: 'failed' })]])(
    'shows the failure when the export cannot be read (%#), downloading nothing',
    async (reply) => {
      const { target, post } = await open(reply);
      await download(target);
      expect(post).toHaveBeenCalledTimes(2);
      expect(mocks.downloadBlob).not.toHaveBeenCalled();
      expect(dialogOf(target).open).toBe(true);
      expect(dialogOf(target).querySelector('[role="alert"]')?.textContent).toContain(`${X}.failed`);
      await expectAccessible(target);
    }
  );
});
