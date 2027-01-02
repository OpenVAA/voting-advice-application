/**
 * `EntityProfileFields`, mounted for real with the real `Input` below it, against a fake app context and component context. No contestant context is provided: the component reads none.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ENTITY_IMAGE_MAX_BYTES } from './entityImageLimit';
import type { Snippet } from 'svelte';
import type { EntityProfileFieldsProps } from './EntityProfileFields.type';

const { track } = vi.hoisted(() => ({ track: vi.fn() }));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t: (key: string) => key, track })
}));

// jsdom draws no canvas: a turn gets a drawn file, and the rest of the image module is its own.
vi.mock('#lib/components/input/imageEditor/imageEdits.ts', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadImage: async () => new Image(),
  renderImage: async () => ({ blob: new Blob(['drawn'], { type: 'image/png' }), type: 'image/png' })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en', 'fi', 'sv'],
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

vi.mock('#lib/contexts/contestant/index.ts', () => ({
  getContestantContext: () => {
    throw new Error('The component must not read the contestant context.');
  }
}));

const { EntityProfileFields } = await import('.');
const { default: FramedFieldsHarness } = await import('./__tests__/FramedFieldsHarness.svelte');

const FIRST_NAME = '[data-testid="profile-first-name"]';
const LAST_NAME = '[data-testid="profile-last-name"]';
const NAME = '[data-testid="profile-name"]';
const SHORT_NAME = '[data-testid="profile-short-name"]';
const COLOR = '[data-testid="profile-color"]';
const COLOR_HEX = '[data-testid="profile-color-hex"]';
const IMAGE = '[data-testid="profile-image-upload"]';

const NOTE_ID = 'name-note';

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** A snippet rendering one element with a test id. */
function element(testId: string): Snippet {
  return createRawSnippet(() => ({ render: () => `<div data-testid="${testId}"></div>` }));
}

function render(props: Partial<EntityProfileFieldsProps> & Pick<EntityProfileFieldsProps, 'type'>): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(EntityProfileFields, {
    target,
    props: {
      values: { text: {}, byLocale: {} },
      nameEditable: true,
      onNameChange: () => undefined,
      ...props
    }
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function inputOf(root: ParentNode, selector: string): HTMLInputElement {
  const element = root.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`No element matches ${selector}`);
  const input = element instanceof HTMLInputElement ? element : element.querySelector('input');
  if (!input) throw new Error(`No input in ${selector}`);
  return input;
}

function commit(field: HTMLInputElement, value: string): void {
  field.value = value;
  field.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

describe('EntityProfileFields — name fields by type', () => {
  it('renders a candidate’s first and last name with their values', () => {
    const target = render({
      type: 'candidate',
      values: { text: { firstName: 'Ada', lastName: 'Alpha' }, byLocale: {} }
    });

    const firstName = inputOf(target, FIRST_NAME);
    const lastName = inputOf(target, LAST_NAME);
    expect(firstName.value).toBe('Ada');
    expect(lastName.value).toBe('Alpha');
    expect(firstName.getAttribute('autocomplete')).toBe('given-name');
    expect(target.querySelector(NAME)).toBeNull();
    expect(target.querySelector(SHORT_NAME)).toBeNull();
  });

  it('renders an organization’s name and short name by locale', () => {
    const target = render({
      type: 'organization',
      values: { text: {}, byLocale: { name: { en: 'Green Party' }, shortName: { en: 'GP' } } }
    });

    expect(inputOf(target, NAME).value).toBe('Green Party');
    expect(inputOf(target, SHORT_NAME).value).toBe('GP');
    expect(target.querySelector(FIRST_NAME)).toBeNull();
  });
});

describe('EntityProfileFields — editability', () => {
  it('locks the name fields and points them at the note while the names are not editable', () => {
    const target = render({ type: 'candidate', nameEditable: false, nameNoteId: NOTE_ID });

    for (const selector of [FIRST_NAME, LAST_NAME]) {
      const input = inputOf(target, selector);
      expect(input.disabled).toBe(true);
      expect(input.getAttribute('aria-describedby')).toContain(NOTE_ID);
      expect(input.hasAttribute('aria-required')).toBe(false);
    }
  });

  it('enables and requires the name fields while the names are editable', () => {
    const target = render({ type: 'candidate', nameEditable: true });

    for (const selector of [FIRST_NAME, LAST_NAME]) {
      const input = inputOf(target, selector);
      expect(input.disabled).toBe(false);
      expect(input.getAttribute('aria-required')).toBe('true');
    }
  });

  it('hands a changed field’s property and value to the callback', () => {
    const onNameChange = vi.fn();
    const target = render({ type: 'candidate', onNameChange });

    commit(inputOf(target, LAST_NAME), 'Beta');

    expect(onNameChange).toHaveBeenCalledWith('lastName', 'Beta');
  });
});

describe('EntityProfileFields — colour and image', () => {
  it('renders neither without the props', () => {
    const target = render({ type: 'organization' });

    expect(target.querySelector(COLOR)).toBeNull();
    expect(target.querySelector(IMAGE)).toBeNull();
  });

  it('renders the colour of an organization when it is passed, and hands an edit to its callback', () => {
    const onChange = vi.fn();
    const target = render({ type: 'organization', color: { value: '#2546a8', onChange } });

    expect(target.querySelector(COLOR)).not.toBeNull();
    commit(inputOf(target, COLOR_HEX), '#112233');
    expect(onChange).toHaveBeenCalledWith('#112233');
  });

  it('renders no colour for a candidate, whose type is not offered one', () => {
    const target = render({ type: 'candidate', color: { value: null, onChange: () => undefined } });

    expect(target.querySelector(COLOR)).toBeNull();
  });

  it('renders the image when it is passed, with the caller’s control', () => {
    const target = render({
      type: 'organization',
      image: { value: undefined, onChange: () => undefined, action: element('image-action') }
    });

    expect(target.querySelector(IMAGE)).not.toBeNull();
    expect(target.querySelector(`${IMAGE} input[type="file"]`)).not.toBeNull();
  });

  it('reports what the image tools did, and nothing when it is taken back', async () => {
    const onChange = vi.fn();
    const target = render({ type: 'candidate', image: { value: { url: 'https://example.test/p.png' }, onChange } });
    for (let turns = 1; turns <= 4; turns++) {
      target.querySelector<HTMLButtonElement>(`${IMAGE} [data-testid="input-image-turn"]`)!.click();
      await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(turns));
      flushSync();
    }
    expect(track).toHaveBeenCalledTimes(3);
    expect(track).toHaveBeenLastCalledWith('picture_edited', {
      turned: true,
      cropped: false,
      backgroundRemoved: false
    });
  });

  it('refuses an image over the limit of what a save can send', async () => {
    const onChange = vi.fn();
    const target = render({ type: 'candidate', image: { value: undefined, onChange } });
    const input = inputOf(target, `${IMAGE} input[type="file"]`);
    const file = new File(['x'], 'p.png', { type: 'image/png' });
    Object.defineProperty(file, 'size', { value: ENTITY_IMAGE_MAX_BYTES + 1 });
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });

    input.dispatchEvent(new Event('change', { bubbles: true }));

    await vi.waitFor(() => expect(target.textContent).toContain('components.input.error.oversizeFile'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('EntityProfileFields — the caller’s rows and frames', () => {
  it('renders the locked rows after the single-line name fields, in one list', () => {
    const target = render({ type: 'candidate', lockedRows: element('locked-row') });

    const row = target.querySelector('[data-testid="locked-row"]');
    const lastName = target.querySelector(LAST_NAME);
    expect(row).not.toBeNull();
    expect(lastName!.compareDocumentPosition(row!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(row!.parentElement!.contains(lastName)).toBe(true);
  });

  it('renders the locked rows for an organization, which has no single-line name field', () => {
    const target = render({ type: 'organization', lockedRows: element('locked-row') });

    expect(target.querySelector('[data-testid="locked-row"]')).not.toBeNull();
  });

  it('renders the name fields in the identity frame and the image and colour in the other', () => {
    const target = document.body.appendChild(document.createElement('div'));
    const component = mount(FramedFieldsHarness, {
      target,
      props: {
        props: {
          type: 'organization',
          values: { text: {}, byLocale: {} },
          nameEditable: true,
          onNameChange: () => undefined,
          color: { value: null, onChange: () => undefined },
          image: { value: undefined, onChange: () => undefined }
        }
      }
    });
    flushSync();
    teardown.push(() => {
      unmount(component);
      target.remove();
    });

    const identity = target.querySelector('[data-testid="identity-frame"]')!;
    const editable = target.querySelector('[data-testid="editable-frame"]')!;
    expect(identity.querySelector(NAME)).not.toBeNull();
    expect(identity.querySelector(SHORT_NAME)).not.toBeNull();
    expect(identity.querySelector(COLOR)).toBeNull();
    expect(editable.querySelector(IMAGE)).not.toBeNull();
    expect(editable.querySelector(COLOR)).not.toBeNull();
    expect(editable.querySelector(NAME)).toBeNull();
    // The frames replace the component's own element: both are children of the target.
    expect(identity.parentElement).toBe(target);
    expect(editable.parentElement).toBe(target);
  });
});

describe('EntityProfileFields — two instances on one page', () => {
  it('prefixes every test id with `testIdPrefix`', () => {
    const target = render({
      type: 'organization',
      color: { value: null, onChange: () => undefined },
      image: { value: undefined, onChange: () => undefined },
      testIdPrefix: 'x-'
    });

    const ids = [...target.querySelectorAll<HTMLElement>('[data-testid^="profile-"]')].map((el) => el.dataset.testid);
    expect(ids).toEqual([]);
    for (const id of [
      'profile-name',
      'profile-short-name',
      'profile-image-upload',
      'profile-color',
      'profile-color-hex'
    ]) {
      expect(target.querySelector(`[data-testid="x-${id}"]`)).not.toBeNull();
    }
  });

  it('gives two instances distinct element ids', () => {
    const target = document.body.appendChild(document.createElement('div'));
    const props = {
      type: 'organization' as const,
      values: { text: {}, byLocale: {} },
      nameEditable: true,
      onNameChange: () => undefined,
      color: { value: null, onChange: () => undefined }
    };
    const first = mount(EntityProfileFields, { target, props });
    const second = mount(EntityProfileFields, { target, props: { ...props, testIdPrefix: 'x-' } });
    flushSync();
    teardown.push(() => {
      unmount(first);
      unmount(second);
      target.remove();
    });

    const ids = [...target.querySelectorAll('[id]')].map((el) => el.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
