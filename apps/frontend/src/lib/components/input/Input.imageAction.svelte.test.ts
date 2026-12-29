/**
 * The `image` kind takes a caller's control into the thumbnail's row, through the `imageAction` snippet.
 *
 * The control is rendered after the button that opens the file dialog, as that button's sibling, and that button carries a test id of its own, so nothing has to take the first button of the row to reach it. Other kinds do not take the control.
 *
 * Without an image the row says so, or offers to add one. The preview opens the image large in a modal.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

const Input = (await import('./Input.svelte')).default;

const UPLOAD = '[data-testid="input-image-upload"]';
const OPEN = '[data-testid="input-image-open"]';
const ACTION = '[data-testid="the-action"]';

const IMAGE = { url: 'https://example.test/portrait.png' };

/** A control as a caller hands one to the `image` kind. */
const imageAction = createRawSnippet(() => ({
  render: () => '<button type="button" data-testid="the-action">Act</button>'
}));

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

function render(props: InputProps): void {
  target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(Input, { target, props });
  flushSync();
}

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target.remove();
});

describe('the image kind’s action', () => {
  it('is rendered after the upload button, as its sibling', () => {
    render({ type: 'image', label: 'Portrait', value: IMAGE, imageAction });

    const action = target.querySelector(ACTION);
    const upload = target.querySelector(UPLOAD);
    expect(action, 'the action').not.toBeNull();
    expect(upload, 'the upload button').not.toBeNull();
    expect(action!.parentElement).toBe(upload!.parentElement);
    expect(action!.compareDocumentPosition(upload!) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  });

  it('leaves only the preview and the upload button when none is given', () => {
    render({ type: 'image', label: 'Portrait', value: IMAGE });

    const buttons = [...target.querySelectorAll('button')].filter((button) => !button.closest('dialog'));
    expect(buttons.map((button) => button.dataset.testid)).toEqual(['input-image-open', 'input-image-upload']);
  });

  it('is not taken by another kind', () => {
    render({ type: 'text', label: 'Name', value: 'Ada', imageAction } as unknown as InputProps);

    expect(target.querySelector('input')).not.toBeNull();
    expect(target.querySelector(ACTION)).toBeNull();
  });
});

describe('the row’s texts', () => {
  it.each([
    { what: 'a button to add an image', disabled: false, text: 'components.input.addImage' },
    { what: 'a sentence in a disabled input', disabled: true, text: 'components.input.noImage' }
  ])('show $what while there is none', ({ disabled, text }) => {
    render({ type: 'image', label: 'Image for the dark scheme', value: null, disabled });

    expect(target.querySelector(UPLOAD) === null).toBe(disabled);
    expect(target.textContent).toContain(text);
    expect(target.querySelector(OPEN)).toBeNull();
  });
});

describe('the preview', () => {
  let restoreDialogs: () => void;
  beforeEach(() => {
    restoreDialogs = polyfillDialogs();
  });
  afterEach(() => restoreDialogs());

  it('opens the image large in a modal, also in a locked input', () => {
    render({ type: 'image', label: 'Portrait', value: IMAGE, locked: true });

    target.querySelector<HTMLButtonElement>(OPEN)?.click();
    flushSync();

    expect(target.querySelector('dialog')?.hasAttribute('open')).toBe(true);
    expect(target.querySelector('dialog img')?.getAttribute('src')).toBe(IMAGE.url);
  });
});

describe('the upload button’s test id', () => {
  it.each([
    { what: 'with an image', value: IMAGE },
    { what: 'with no image', value: null }
  ])('is on the button that opens the file dialog, $what', ({ value }) => {
    render({ type: 'image', label: 'Portrait', value });

    const upload = target.querySelector<HTMLButtonElement>(UPLOAD);
    expect(upload?.tagName).toBe('BUTTON');
    const fileInput = target.querySelector<HTMLInputElement>('input[type="file"]');
    expect(fileInput).not.toBeNull();
    const click = vi.spyOn(fileInput!, 'click').mockImplementation(() => undefined);
    upload?.click();
    expect(click).toHaveBeenCalledTimes(1);
  });
});
