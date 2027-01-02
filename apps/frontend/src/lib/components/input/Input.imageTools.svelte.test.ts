/**
 * The `image` kind offers the tools the caller asks for, beside the upload button, and none for a drawing made of shapes, an empty field or a locked one. The dialog's buttons do not submit a form around the input.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import type { InputProps } from './Input.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

// jsdom draws no canvas: a turn gets a drawn file, and the rest of the image module is its own.
vi.mock('./imageEditor/imageEdits', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadImage: async () => new Image(),
  renderImage: async () => ({ blob: new Blob(['drawn'], { type: 'image/png' }), type: 'image/png' })
}));

const Input = (await import('./Input.svelte')).default;

const IMAGE = { url: 'https://example.test/portrait.png' };

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

function render(props: InputProps): void {
  polyfillDialogs();
  target = document.createElement('form');
  document.body.appendChild(target);
  component = mount(Input, { target, props });
  flushSync();
}

function toolIds(): Array<string | undefined> {
  return [...target.querySelectorAll<HTMLElement>('[data-testid^="input-image-"]')]
    .map((element) => element.dataset.testid)
    .filter((id) => id === 'input-image-turn' || id === 'input-image-edit');
}

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target.remove();
});

describe('the image kind’s tools', () => {
  it.each(['crop', 'crop-background'] as const)('offers turning and editing with %s', (imageTools) => {
    render({ type: 'image', label: 'Portrait', value: IMAGE, imageTools });
    expect(toolIds()).toEqual(['input-image-turn', 'input-image-edit']);
  });

  it.each([
    ['crop', 'components.input.imageEditor.editButton'],
    ['crop-background', 'components.input.imageEditor.editButtonBackground']
  ] as const)('names what the dialog does with %s', (imageTools, name) => {
    render({ type: 'image', label: 'Logo', value: IMAGE, imageTools });
    expect(target.querySelector('[data-testid="input-image-edit"]')?.getAttribute('title')).toBe(name);
  });

  it.each([
    ['without tools', { value: IMAGE }],
    ['for an empty field', { value: null, imageTools: 'crop' }],
    ['for a drawing made of shapes', { value: { url: 'https://example.test/logo.svg' }, imageTools: 'crop' }],
    ['for a locked field', { value: IMAGE, imageTools: 'crop', locked: true }]
  ] as const)('offers none %s', (_case, props) => {
    render({ type: 'image', label: 'Portrait', ...props } as InputProps);
    expect(toolIds()).toEqual([]);
  });

  it('has no button that submits the form around it', () => {
    render({ type: 'image', label: 'Logo', value: IMAGE, imageTools: 'crop-background' });
    const buttons = [...target.querySelectorAll('button')];
    expect(buttons.length).toBeGreaterThan(3);
    expect(buttons.filter((button) => button.type !== 'button')).toEqual([]);
  });

  it('reports a stored image turned all the way round as the stored image, without a file', async () => {
    const onChange = vi.fn();
    const onImageEdited = vi.fn();
    render({ type: 'image', label: 'Portrait', value: IMAGE, imageTools: 'crop', onChange, onImageEdited });
    for (let turns = 1; turns <= 4; turns++) {
      target.querySelector<HTMLButtonElement>('[data-testid="input-image-turn"]')!.click();
      await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(turns));
      flushSync();
    }
    expect(onChange.mock.calls[2][0].file).toBeInstanceOf(File);
    expect(onChange.mock.calls[3][0]).toEqual(IMAGE);
    expect(onChange.mock.calls[3][0].file).toBeUndefined();
    // Each edit is told, and taking them all back is not.
    expect(onImageEdited.mock.calls.map(([edits]) => edits.turns)).toEqual([1, 2, 3]);
  });
});
