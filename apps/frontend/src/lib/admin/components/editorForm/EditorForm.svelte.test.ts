/**
 * `EditorForm.svelte`: when a save is offered, what it posts, the editor's own check, what a refused save shows and how unsaved changes are held.
 */

import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { EditorFormProps } from './EditorForm.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

type Submit = (input: { cancel: () => void }) => ((answer: object) => Promise<void>) | undefined;
type Hold = (navigation: { type: string; to: { url: URL }; cancel: () => void }) => void;

const mocks = vi.hoisted(() => ({
  submit: undefined as unknown,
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
vi.mock('$app/forms', () => ({
  enhance: (_form: HTMLFormElement, submit: unknown) => {
    mocks.submit = submit;
    return {};
  }
}));

const { EditorForm } = await import('./index');

const children = createRawSnippet(() => ({
  render: () => '<label>Name <input name="name" value="a" data-testid="name" /></label>'
}));

type Exports = { submitConfirmed: () => Promise<void>; focusSave: () => void; refresh: () => Promise<void> };
let component: Exports | undefined;

beforeAll(() => polyfillDialogs());

beforeEach(() => {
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

async function render(props: Partial<EditorFormProps> = {}): Promise<void> {
  component = mount(EditorForm, {
    target: document.body,
    props: { testIdPrefix: 'x', submitLabel: 'Save it', cancelHref: '/admin/list', children, ...props }
  }) as Exports;
  await settle();
}

function part(name: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-testid="${name}"]`);
}

function isIdle(): boolean {
  return part('x-save')!.getAttribute('aria-disabled') === 'true';
}

async function type(value: string): Promise<void> {
  const input = part('name') as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
}

/** Submit through the enhance callback. Answers whether the form stopped it, and how to answer it. */
function submit(): { stopped: boolean; answer: (type: string) => Promise<void> } {
  let stopped = false;
  const after = (mocks.submit as Submit)({ cancel: () => (stopped = true) });
  flushSync();
  return {
    stopped,
    async answer(type) {
      await after?.({ result: { type }, update: async () => undefined });
      await settle();
    }
  };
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
    await submit().answer('failure');
    expect(isIdle()).toBe(false);
    await submit().answer('success');
    expect(isIdle()).toBe(true);
    await expectNoAxeViolations(document.body);
  });

  it('posts the version of a stored row and none for a new one', async () => {
    await render({ version: 'v1' });
    expect(document.querySelector<HTMLInputElement>('input[name="expectedVersion"]')?.value).toBe('v1');
    unmount(component!);
    await render();
    expect(document.querySelector('input[name="expectedVersion"]')).toBeNull();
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
    await submit().answer('failure');
    expect(part('x-errors')).not.toBe(summary);
    expect(document.activeElement).toBe(part('x-errors'));
  });

  it('shows any other refusal as an alert', async () => {
    await render({ refusal: 'Not allowed' });
    expect(part('x-refused')?.getAttribute('role')).toBe('alert');
    expect(part('x-refused')?.textContent).toContain('Not allowed');
  });

  it('asks the check before a save, and posts the confirmation with the one that follows it', async () => {
    const check = vi.fn(({ confirmed }: { confirmed: boolean }) => (confirmed ? undefined : ('ask' as const)));
    await render({ check });
    await type('b');
    expect(submit().stopped).toBe(true);
    const posted: Array<boolean> = [];
    const form = part('x-form') as HTMLFormElement;
    form.requestSubmit = () => {
      posted.push(new FormData(form).has('saveConfirmed'));
      expect(submit().stopped).toBe(false);
    };
    await component!.submitConfirmed();
    await settle();
    expect(posted).toEqual([true]);
    expect(new FormData(form).has('saveConfirmed')).toBe(false);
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

  it('focuses the save button when it is mounted after a save', async () => {
    await render({ saved: true });
    expect(document.activeElement).toBe(part('x-save'));
  });
});
