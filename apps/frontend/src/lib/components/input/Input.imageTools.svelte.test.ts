/**
 * The `image` kind offers the picture's tools the caller names, beside the upload button, and none for a drawing made of shapes, an empty field or a locked one. The dialog's buttons do not submit a form around the input.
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

// jsdom draws no canvas: a turn gets a drawn file, and the rest of the picture module is its own.
vi.mock('./picture/picture', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadPicture: async () => new Image(),
  renderPicture: async () => ({ blob: new Blob(['drawn'], { type: 'image/png' }), type: 'image/png' })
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
  it('offers the tools named', () => {
    render({ type: 'image', label: 'Portrait', value: IMAGE, imageTools: ['rotate', 'crop'] });
    expect(toolIds()).toEqual(['input-image-turn', 'input-image-edit']);
  });

  it('offers the dialog alone for the background tool', () => {
    render({ type: 'image', label: 'Logo', value: IMAGE, imageTools: ['background'] });
    expect(toolIds()).toEqual(['input-image-edit']);
  });

  it.each([
    ['without tools', { value: IMAGE }],
    ['for an empty field', { value: null, imageTools: ['rotate', 'crop'] }],
    [
      'for a drawing made of shapes',
      { value: { url: 'https://example.test/logo.svg' }, imageTools: ['rotate', 'crop'] }
    ],
    ['for a locked field', { value: IMAGE, imageTools: ['rotate', 'crop'], locked: true }]
  ] as const)('offers none %s', (_case, props) => {
    render({ type: 'image', label: 'Portrait', ...props } as InputProps);
    expect(toolIds()).toEqual([]);
  });

  it('has no button that submits the form around it', () => {
    render({ type: 'image', label: 'Logo', value: IMAGE, imageTools: ['rotate', 'crop', 'background'] });
    const buttons = [...target.querySelectorAll('button')];
    expect(buttons.length).toBeGreaterThan(3);
    expect(buttons.filter((button) => button.type !== 'button')).toEqual([]);
  });

  it('reports a stored picture turned all the way round as the stored picture, without a file', async () => {
    const onChange = vi.fn();
    render({ type: 'image', label: 'Portrait', value: IMAGE, imageTools: ['rotate'], onChange });
    for (let turns = 1; turns <= 4; turns++) {
      target.querySelector<HTMLButtonElement>('[data-testid="input-image-turn"]')!.click();
      await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(turns));
      flushSync();
    }
    expect(onChange.mock.calls[2][0].file).toBeInstanceOf(File);
    expect(onChange.mock.calls[3][0]).toEqual(IMAGE);
    expect(onChange.mock.calls[3][0].file).toBeUndefined();
  });
});
