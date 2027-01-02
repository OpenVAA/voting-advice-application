/**
 * `CollectionTransferActions.svelte` over stubbed dialogs: an export and an import that land each send their usage event, with the transfer's name and a format or two counts, and say what was done, and each button opens its dialog.
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STRUCTURE_TRANSFER } from '#lib/admin/structure/structure.ts';
import type { ExportDialogProps, ImportDialogProps } from '../import/components';

const mocks = vi.hoisted(() => ({
  track: vi.fn(),
  openImport: vi.fn(),
  openExport: vi.fn(),
  onImported: undefined as ImportDialogProps['onImported'],
  onExported: undefined as ExportDialogProps['onExported']
}));
vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t: (key: string) => key, track: mocks.track })
}));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({ t: (key: string) => key, track: mocks.track })
}));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t: (key: string) => key }) }));
vi.mock('$app/navigation', () => ({ refreshAll: vi.fn(async () => undefined) }));
vi.mock('../import/components', () => ({
  ImportDialog: (_anchor: unknown, { onImported }: ImportDialogProps) => {
    mocks.onImported = onImported;
    return { openModal: mocks.openImport };
  },
  ExportDialog: (_anchor: unknown, { onExported }: ExportDialogProps) => {
    mocks.onExported = onExported;
    return { openModal: mocks.openExport };
  }
}));

const { default: CollectionTransferActions } = await import('./CollectionTransferActions.svelte');

let component: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (component) unmount(component);
  document.body.replaceChildren();
  vi.clearAllMocks();
});

function render() {
  const onDone = vi.fn();
  component = mount(CollectionTransferActions, {
    target: document.body,
    props: { transfer: STRUCTURE_TRANSFER, testId: 'test', onDone }
  });
  flushSync();
  return onDone;
}

describe('CollectionTransferActions', () => {
  it('opens the dialog of the button pressed', () => {
    render();
    document.querySelector<HTMLButtonElement>('[data-testid="test-import"]')!.click();
    expect([mocks.openImport.mock.calls.length, mocks.openExport.mock.calls.length]).toEqual([1, 0]);
    document.querySelector<HTMLButtonElement>('[data-testid="test-export"]')!.click();
    expect([mocks.openImport.mock.calls.length, mocks.openExport.mock.calls.length]).toEqual([1, 1]);
  });

  it('sends the format of an export and nothing of the file', () => {
    const onDone = render();
    const reply = {} as Parameters<NonNullable<ExportDialogProps['onExported']>>[0]['reply'];
    mocks.onExported!({ fileName: 'demo-structure.csv', fileFormat: 'csv', reply });
    expect(mocks.track.mock.calls).toEqual([['adminRows_exported', { transfer: 'structure', format: 'csv' }]]);
    expect(onDone).toHaveBeenCalledWith('adminApp.collections.list.exported');
  });

  it('sends the counts of an import', async () => {
    const onDone = render();
    mocks.onImported!({ created: 3, updated: 2 } as Parameters<NonNullable<ImportDialogProps['onImported']>>[0]);
    expect(mocks.track.mock.calls).toEqual([['adminRows_imported', { transfer: 'structure', created: 3, updated: 2 }]]);
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledWith('adminApp.collections.list.imported'));
  });
});
