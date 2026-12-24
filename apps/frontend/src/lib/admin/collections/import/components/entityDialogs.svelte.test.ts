/**
 * What an import and an export of entities add to the shared dialogs: the choice of what the export holds, read again on every change, and the registration codes an import made, downloaded at once and again on request.
 */
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ENTITY_TRANSFER } from '#lib/admin/entities/entityTransfer.ts';
import { PROJECT_TRANSFER } from '#lib/admin/project/projectTransfer.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { readXlsxRows } from '../xlsx';
import type { TransferDescription } from '../importDescription.type';
import type { ImportPlan } from '../importPlan.type';
import type { ImportPostAction } from '../importSession.svelte';
import type * as WriteExportFile from '../writeExportFile';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const downloadBlob = vi.hoisted(() => vi.fn());
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en', track: vi.fn() }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, darkMode: false }) }));
vi.mock('../writeExportFile', async (importOriginal) => ({
  ...(await importOriginal<typeof WriteExportFile>()),
  downloadBlob
}));

const { ExportDialog, ImportCodes } = await import('./index');

let restoreDialogs: () => void;
let component: ReturnType<typeof mount> | undefined;
beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});
afterAll(() => restoreDialogs());
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
  downloadBlob.mockReset();
});

async function openExport(description: TransferDescription, pendingParents = 0) {
  const post = vi.fn<ImportPostAction>(async () => ({
    type: 'success',
    status: 200,
    data: { type: 'exported', document: { candidates: [] }, projectName: 'P', pendingParents },
    location: ''
  }));
  const dialog = mount(ExportDialog, {
    target: document.body,
    props: { description, postAction: post, locales: ['en'], counts: {} }
  });
  component = dialog;
  dialog.openModal();
  await vi.waitFor(() => expect(post).toHaveBeenCalled());
  await tick();
  flushSync();
  return post;
}

function checkbox(label: string): HTMLInputElement {
  const found = [...document.querySelectorAll('label')].find((each) => each.textContent?.trim().startsWith(label));
  return document.getElementById(found!.htmlFor) as HTMLInputElement;
}

function optionsOf(post: Awaited<ReturnType<typeof openExport>>): Array<string> {
  return JSON.parse(post.mock.calls.at(-1)![1].options);
}

const O = 'adminApp.entities.transfer.options';

describe('the choice of what an export holds', () => {
  it('starts with every kind and neither answers nor addresses, and reads again on a change', async () => {
    const post = await openExport(ENTITY_TRANSFER);
    expect(optionsOf(post)).toEqual(['organizations', 'candidates', 'factions', 'alliances']);
    expect(checkbox(`${O}.addresses`).checked).toBe(false);
    checkbox(`${O}.addresses`).click();
    await vi.waitFor(() => expect(optionsOf(post)).toContain('addresses'));
    await expectNoAxeViolations(document.body);
  });

  it('cannot be downloaded with no kind chosen', async () => {
    await openExport(ENTITY_TRANSFER);
    for (const { texts } of [0, 1, 2, 3].map((i) => ({ texts: ENTITY_TRANSFER.exportOptions![i] })))
      checkbox(texts.label).click();
    await tick();
    const button = document.querySelector<HTMLButtonElement>('[data-testid="admin-export-download"]')!;
    expect(button.disabled || button.getAttribute('aria-disabled') === 'true').toBe(true);
  });

  it('offers no other format of a whole project, whose answers are chosen', async () => {
    const post = await openExport(PROJECT_TRANSFER);
    expect(optionsOf(post)).toEqual(['answers']);
    expect(document.querySelector('input[type="radio"]')).toBeNull();
    await expectNoAxeViolations(document.body);
  });
});

describe('ImportCodes', () => {
  it('downloads the codes with the names at once, and again on request', async () => {
    component = mount(ImportCodes, {
      target: document.body,
      props: {
        codes: [{ type: 'candidate', external_id: 'aino', code: 'ABCD-EFGH' }],
        plan: {
          rows: [{ kind: 'candidate', externalId: 'aino', names: { file: { en: 'Aino Virtanen' } } }]
        } as unknown as ImportPlan,
        projectName: 'Council'
      }
    });
    await vi.waitFor(() => expect(downloadBlob).toHaveBeenCalledTimes(1));
    const [blob, fileName] = downloadBlob.mock.calls[0] as [Blob, string];
    expect(fileName).toMatch(/registration-codes.*\.xlsx$/);
    const read = await readXlsxRows(blob);
    expect(JSON.stringify(read)).toContain('["Aino Virtanen","aino","ABCD-EFGH"]');
    document.querySelector<HTMLButtonElement>('[data-testid="admin-import-codes-download"]')!.click();
    await vi.waitFor(() => expect(downloadBlob).toHaveBeenCalledTimes(2));
    await expectNoAxeViolations(document.body);
  });
});
