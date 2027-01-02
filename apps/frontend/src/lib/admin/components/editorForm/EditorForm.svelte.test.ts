/**
 * `EditorForm.svelte`: when a save is offered, what it posts, the editor's own check, what a refused save shows and how unsaved changes are held.
 */

import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { isActionsRowShown } from '#lib/admin/components/formActions/formActions.testUtils.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { EditorFormProps } from './EditorForm.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

type Hold = (navigation: { type: string; to: { url: URL }; cancel: () => void }) => void;

const mocks = vi.hoisted(() => ({
  hold: undefined as unknown,
  goto: vi.fn(async () => undefined),
  refreshAll: vi.fn(async () => undefined)
}));

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t }) }));
vi.mock('$app/navigation', () => ({
  beforeNavigate: (hold: unknown) => (mocks.hold = hold),
  goto: mocks.goto,
  refreshAll: mocks.refreshAll
}));

const { EditorForm } = await import('./index');

const children = createRawSnippet(() => ({
  render: () => '<label>Name <input name="name" value="a" data-testid="name" /></label>'
}));

type Exports = { submitConfirmed: () => void; focusSave: () => void; refresh: () => Promise<void> };
let component: Exports | undefined;

/** The save as the editor calls it, held until the test answers it. */
let answerSave: ((type: 'success' | 'failure') => void) | undefined;
const save = vi.fn<EditorFormProps['save']>(
  () =>
    new Promise((resolve) => {
      answerSave = (type) => resolve({ type, status: type === 'success' ? 200 : 422, data: {} });
    })
);

beforeAll(() => polyfillDialogs());

beforeEach(() => {
  answerSave = undefined;
  save.mockClear();
  mocks.goto.mockClear();
  mocks.refreshAll.mockClear();
});

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
});

async function settle(): Promise<void> {
  flushSync();
  await tick();
  await tick();
  flushSync();
}

const REQUIRED = {
  testIdPrefix: 'x',
  submitLabel: 'Save it',
  cancelHref: '/admin/list',
  version: 'v1',
  save,
  children
};

async function mountForm(props: EditorFormProps): Promise<void> {
  component = mount(EditorForm, { target: document.body, props }) as Exports;
  await settle();
}

async function render(props: Partial<EditorFormProps> = {}): Promise<void> {
  await mountForm({ ...REQUIRED, ...props });
}

function part(name: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-testid="${name}"]`);
}

function isIdle(): boolean {
  return !isActionsRowShown(part('x-save')!);
}

async function type(value: string): Promise<void> {
  const input = part('name') as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
}

/** Submit the form, and answer the save when an answer is given. */
async function submit(answer?: 'success' | 'failure'): Promise<void> {
  (part('x-form') as HTMLFormElement).requestSubmit();
  flushSync();
  if (!answer) return;
  answerSave!(answer);
  await vi.waitFor(() => expect(part('x-save')!.textContent).not.toContain('common.loading'));
  await settle();
}

/** Navigate away. Answers whether the form held the navigation. */
function leave(): boolean {
  let held = false;
  const url = new URL('/elsewhere', window.location.href);
  (mocks.hold as Hold)({ type: 'link', to: { url }, cancel: () => (held = true) });
  flushSync();
  return held;
}

describe('EditorForm', () => {
  it('offers a save only while the fields differ from what was mounted or last saved', async () => {
    await render();
    expect(isIdle()).toBe(true);
    await type('b');
    expect(isIdle()).toBe(false);
    await submit('failure');
    expect(isIdle()).toBe(false);
    await submit('success');
    expect(isIdle()).toBe(true);
    await expectNoAxeViolations(document.body);
  });

  it.each([
    ['v1', 'v1'],
    [undefined, '']
  ])('saves the fields over the version read: %s', async (version, sent) => {
    await render({ version });
    await type('b');
    await submit('success');
    expect(save).toHaveBeenCalledExactlyOnceWith(expect.any(FormData), { confirmed: false, version: sent });
    expect(save.mock.calls[0][0].get('name')).toBe('b');
  });

  it('says that a newer version was met, offers a save over it and reads the page again', async () => {
    const onReload = vi.fn();
    await render({ version: 'v2', conflict: true, onReload });
    expect(isIdle()).toBe(false);
    expect(part('x-conflict')?.getAttribute('role')).toBe('alert');
    part('x-reload')!.click();
    await settle();
    expect(mocks.refreshAll).toHaveBeenCalledOnce();
    expect(onReload).toHaveBeenCalledOnce();
    await expectNoAxeViolations(document.body);
  });

  it.each([
    [false, 'adminApp.components.editorForm.conflict'],
    [true, 'adminApp.components.editorForm.conflictEditsOnly']
  ])('says what a save over the newer version does, with editsOnly %s', async (editsOnly, message) => {
    await render({ version: 'v2', conflict: true, editsOnly });
    expect(part('x-conflict')?.querySelector('span')?.textContent).toBe(message);
  });

  it('lists the errors of a refused save and moves focus to them on each refusal', async () => {
    await render({ errors: [{ fieldId: 'f', message: 'Wrong' }], resubmittable: true });
    expect(isIdle()).toBe(false);
    const summary = part('x-errors')!;
    expect(document.activeElement).toBe(summary);
    await submit('failure');
    expect(part('x-errors')).not.toBe(summary);
    expect(document.activeElement).toBe(part('x-errors'));
  });

  it('shows any other refusal as an alert', async () => {
    await render({ refusal: 'Not allowed' });
    expect(part('x-refused')?.getAttribute('role')).toBe('alert');
    expect(part('x-refused')?.textContent).toContain('Not allowed');
  });

  it('asks the check before a save, and gives the confirmation to the one that follows it alone', async () => {
    const check = vi.fn(({ confirmed }: { confirmed: boolean }) => (confirmed ? undefined : ('ask' as const)));
    await render({ check });
    await type('b');
    await submit();
    expect(save).not.toHaveBeenCalled();
    component!.submitConfirmed();
    expect(save).toHaveBeenCalledExactlyOnceWith(expect.any(FormData), { confirmed: true, version: 'v1' });
    answerSave!('failure');
    await settle();
    await submit();
    expect(save).toHaveBeenCalledOnce();
  });

  it('holds a navigation while there are unsaved changes, but not its own Cancel', async () => {
    await render();
    expect(leave()).toBe(false);
    await type('b');
    expect(leave()).toBe(true);
    part('x-leave-confirm')!.click();
    await settle();
    expect(mocks.goto).toHaveBeenCalledExactlyOnceWith(new URL('/elsewhere', window.location.href));
    part('x-cancel')!.click();
    expect(mocks.goto).toHaveBeenLastCalledWith(new URL('/admin/list', window.location.href));
  });

  it('counts a change of what the editor holds outside the fields as unsaved until it is saved', async () => {
    const props = $state({ ...REQUIRED, edits: { en: 'a' } });
    await mountForm(props);
    expect(isIdle()).toBe(true);
    props.edits.en = 'b';
    await settle();
    expect(isIdle()).toBe(false);
    expect(leave()).toBe(true);
    props.edits.en = 'a';
    await settle();
    expect(isIdle()).toBe(true);
    props.edits.en = 'b';
    await submit('failure');
    expect(isIdle()).toBe(false);
    await submit();
    props.edits.en = 'c';
    answerSave!('success');
    await settle();
    expect(isIdle()).toBe(false);
    props.edits.en = 'b';
    await settle();
    expect(isIdle()).toBe(true);
  });

  it('focuses the save button when it is mounted after a save', async () => {
    await render({ saved: true });
    expect(document.activeElement).toBe(part('x-save'));
  });
});
