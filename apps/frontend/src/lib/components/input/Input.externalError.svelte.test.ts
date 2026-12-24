/**
 * An error `Input`'s caller sets, and the two functions `Input` exports.
 *
 * `value` and `error` are handed over as accessor pairs, which is what a `bind:` at a call site compiles to, so that a write the input makes reaches the parent. Assertions are on the DOM rather than on component state.
 *
 * What this file holds:
 *
 * 1. **A caller's error** — shown as the input's inline error, with the caller's test id and reason, marking the control invalid, and cleared by an edit.
 * 2. **The input's own error** — an entry the input refuses itself still shows in the same message and reaches the caller, unless the caller judges the entry itself.
 * 3. **A caller's error on a kind of several controls** — every field or combobox the multilingual, multi-text and select-multiple parts render is marked invalid.
 * 4. **Keystroke updates** — `commitOn: 'input'` hands the caller every keystroke of a single-line text kind, unjudged.
 * 5. **The exports** — `focus()` and `checkValidity()` of a kind that renders one control.
 * 6. **An error that appears as focus leaves** — repeated with the field's label in a polite region once focus has settled elsewhere, so that a screen reader reads it after the control it moved to.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANNOUNCEMENT_DELAY_MS } from './liveAnnouncer.svelte';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: (key: string, values?: Record<string, unknown>) =>
      values && key === 'components.input.errorWithLabel' ? `${key}(${values.label}|${values.error})` : key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const Input = (await import('./Input.svelte')).default;

/** The id every subject is mounted with, so that derived ids are literals. */
const ID = 'subject';
const ERROR = 'common.account.emailRequired';
/** The shared test id of an `Input`'s inline error. */
const DEFAULT_ERROR_TEST_ID = 'input-error';

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

type Harness = {
  /** The element the input was mounted into. */
  target: HTMLElement;
  /** The two values a parent binds, as the parent sees them. */
  parent: { value: string | undefined; error: string | undefined };
  /** The mounted input's exports. */
  exports: { focus?: unknown; checkValidity?: unknown };
};

/** Mount an `Input` with `value` and `error` bound to a parent and return what a parent can reach. */
function render(props: Record<string, unknown> = {}): Harness {
  const parent = $state({
    value: props.value as string | undefined,
    error: props.error as string | undefined
  });
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(Input, {
    target,
    props: {
      type: 'text',
      label: 'Label',
      id: ID,
      ...props,
      get value() {
        return parent.value;
      },
      set value(next: string | undefined) {
        parent.value = next;
      },
      get error() {
        return parent.error;
      },
      set error(next: string | undefined) {
        parent.error = next;
      }
    } as never
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return { target, parent, exports: component as unknown as Harness['exports'] };
}

/** The input's one control. */
function controlOf(target: HTMLElement): HTMLInputElement {
  const inputs = target.querySelectorAll<HTMLInputElement>('input');
  expect(inputs).toHaveLength(1);
  return inputs[0];
}

/** The error messages in the input's live region. */
function alertsOf(target: HTMLElement): Array<HTMLElement> {
  return [...target.querySelectorAll<HTMLElement>('[aria-live="assertive"] > *')];
}

/** Dispatch `name` on the control after setting its text. */
function edit(input: HTMLInputElement, text: string, name: 'input' | 'change'): void {
  input.value = text;
  input.dispatchEvent(new Event(name, { bubbles: true }));
  flushSync();
}

describe('an error its caller sets', () => {
  it.each(['text', 'email', 'password'] as const)(
    'is shown as the inline error of a %s input and marks its control invalid',
    (type) => {
      const { target } = render({ type, error: ERROR });

      const input = controlOf(target);
      const alerts = alertsOf(target);
      expect(alerts).toHaveLength(1);
      expect(alerts[0].id).toBe(`${ID}-error`);
      expect(alerts[0].textContent).toContain(ERROR);
      expect(input.getAttribute('aria-invalid')).toBe('true');
      expect(input.getAttribute('aria-describedby')).toBe(`${ID}-error`);
      expect(input.hasAttribute('error')).toBe(false);
    }
  );

  it('carries the test id and the reason it was given, and the shared test id and no reason without them', () => {
    const given = render({ id: 'given', error: ERROR, errorTestId: 'login-email-error', errorReason: 'in-use' });
    const without = render({ id: 'without', error: ERROR });

    const [givenAlert] = alertsOf(given.target);
    expect(givenAlert?.getAttribute('data-testid')).toBe('login-email-error');
    expect(givenAlert?.getAttribute('data-reason')).toBe('in-use');
    const [withoutAlert] = alertsOf(without.target);
    expect(withoutAlert?.getAttribute('data-testid')).toBe(DEFAULT_ERROR_TEST_ID);
    expect(withoutAlert?.hasAttribute('data-reason')).toBe(false);
    expect(controlOf(given.target).hasAttribute('errorTestId')).toBe(false);
  });

  it('is shown when the caller sets it after mount', () => {
    const { target, parent } = render();

    expect(alertsOf(target)).toHaveLength(0);
    parent.error = ERROR;
    flushSync();

    expect(alertsOf(target)).toHaveLength(1);
    expect(controlOf(target).getAttribute('aria-invalid')).toBe('true');
  });

  it('is cleared, for the caller too, when the user types', () => {
    const { target, parent } = render({ error: ERROR });

    const input = controlOf(target);
    expect(alertsOf(target)).toHaveLength(1);

    edit(input, 'a', 'input');

    expect(parent.error).toBeUndefined();
    expect(alertsOf(target)).toHaveLength(0);
    expect(input.hasAttribute('aria-invalid')).toBe(false);
    expect(input.hasAttribute('aria-describedby')).toBe(false);
  });

  it('calls an `oninput` its caller gave, as well as clearing the error', () => {
    const oninput = vi.fn();
    const { target, parent } = render({ error: ERROR, oninput });

    edit(controlOf(target), 'a', 'input');

    expect(oninput).toHaveBeenCalledTimes(1);
    expect(parent.error).toBeUndefined();
  });
});

describe('an error the input sets itself', () => {
  it('is written to the bound error and shown in the same message', () => {
    const { target, parent } = render({ type: 'email', value: '', errorTestId: 'given' });

    edit(controlOf(target), 'not an address', 'change');

    expect(parent.error).toBe('components.input.error.invalidEmail');
    const alerts = alertsOf(target);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].getAttribute('data-testid')).toBe('given');
  });
});

describe('an input whose caller judges the entry', () => {
  it.each(['email', 'url'] as const)(
    'shows no error of its own for a committed %s entry it would refuse, and takes the entry in as typed',
    (type) => {
      const { target, parent } = render({ type, value: '', validate: false });

      edit(controlOf(target), 'not one', 'change');

      expect(alertsOf(target)).toHaveLength(0);
      expect(parent.error).toBeUndefined();
      expect(parent.value).toBe('not one');
      expect(controlOf(target).hasAttribute('validate')).toBe(false);
    }
  );

  it('still shows an error its caller sets', () => {
    const { target } = render({ type: 'email', value: '', validate: false, error: ERROR });

    expect(alertsOf(target)).toHaveLength(1);
  });
});

describe('an error its caller sets on a kind of several controls', () => {
  /** Mount an `Input` with `error` bound to a parent and an object `value` passed as is, since a value of these kinds is cloned at mount and a `$state` proxy cannot be. */
  function renderWithValue(
    props: Record<string, unknown>
  ): Pick<Harness, 'target'> & { parent: { error: string | undefined } } {
    const parent = $state({ error: ERROR as string | undefined });
    const target = document.createElement('div');
    document.body.appendChild(target);
    const component = mount(Input, {
      target,
      props: {
        label: 'Label',
        id: ID,
        ...props,
        get error() {
          return parent.error;
        },
        set error(next: string | undefined) {
          parent.error = next;
        }
      } as never
    });
    flushSync();
    teardown.push(() => {
      unmount(component);
      target.remove();
    });
    return { target, parent };
  }

  const OPTIONS = [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' }
  ];

  it.each([
    { type: 'text-multilingual', value: { en: 'text' }, selector: 'input' },
    { type: 'textarea-multilingual', value: { en: 'text' }, selector: 'textarea' },
    { type: 'multiple-text', value: ['one', 'two'], selector: 'input[type="text"]' },
    { type: 'multiple-text-multilingual', value: [{ en: 'one' }], selector: 'input[type="text"]' },
    { type: 'select-multiple', value: ['a'], options: OPTIONS, selector: '[role="combobox"]' }
  ] as const)('marks every field of a $type input invalid while shown, and none once cleared', (subject) => {
    const { selector, ...props } = subject;
    const { target, parent } = renderWithValue({ ...props, value: structuredClone(props.value) });

    const fields = [...target.querySelectorAll<HTMLElement>(selector)];
    expect(fields.length).toBeGreaterThan(0);
    for (const field of fields) expect(field.getAttribute('aria-invalid')).toBe('true');

    parent.error = undefined;
    flushSync();

    for (const field of target.querySelectorAll<HTMLElement>(selector))
      expect(field.hasAttribute('aria-invalid')).toBe(false);
  });
});

describe('an input that commits on every keystroke', () => {
  it.each(['text', 'email', 'url'] as const)('hands the caller each keystroke of a %s input, as typed', (type) => {
    const onChange = vi.fn();
    const { target, parent } = render({ type, value: '', commitOn: 'input', onChange });

    edit(controlOf(target), 'not one', 'input');

    expect(parent.value).toBe('not one');
    expect(onChange).toHaveBeenCalledWith('not one');
    expect(alertsOf(target)).toHaveLength(0);
    expect(controlOf(target).hasAttribute('commitOn')).toBe(false);
  });

  it('takes nothing in on a keystroke by default', () => {
    const onChange = vi.fn();
    const { target, parent } = render({ value: '', onChange });

    edit(controlOf(target), 'typed', 'input');

    expect(parent.value).toBe('');
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('the exports', () => {
  it('focuses the control on `focus()`', () => {
    const { target, exports } = render();

    const input = controlOf(target);
    expect(typeof exports.focus).toBe('function');
    expect(document.activeElement).not.toBe(input);
    (exports.focus as () => void)();
    expect(document.activeElement).toBe(input);
  });

  it('answers `checkValidity()` with the control’s own verdict', () => {
    const { target, exports } = render({ type: 'email', value: '' });

    const input = controlOf(target);
    expect(typeof exports.checkValidity).toBe('function');
    const checkValidity = exports.checkValidity as () => boolean;

    edit(input, 'not an address', 'input');
    expect(input.checkValidity()).toBe(false);
    expect(checkValidity()).toBe(false);

    edit(input, 'someone@example.org', 'input');
    expect(input.checkValidity()).toBe(true);
    expect(checkValidity()).toBe(true);
  });
});

describe('an error that appears as focus leaves the control', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Commit `text` in a url input the way a Tab does: `change` while the control has focus, whose effects run before focus moves on. */
  function commitAndLeave(input: HTMLInputElement, next: HTMLElement, text: string): void {
    input.focus();
    input.value = text;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    next.focus();
  }

  it('is shown at once and repeated with the field’s label in the polite region once focus has settled on the next control', async () => {
    vi.useFakeTimers();
    const { target } = render({ type: 'url' });
    const next = document.createElement('button');
    target.appendChild(next);
    const input = controlOf(target);

    commitAndLeave(input, next, 'not a url');
    await Promise.resolve();
    flushSync();

    const first = alertsOf(target);
    expect(first).toHaveLength(1);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(`${ID}-error`);

    vi.advanceTimersByTime(ANNOUNCEMENT_DELAY_MS);
    flushSync();

    expect(alertsOf(target)).toEqual(first);
    const followUp = target.querySelector('[data-testid="input-error-follow-up"]');
    expect(followUp?.getAttribute('aria-live')).toBe('polite');
    expect(followUp?.textContent).toBe('components.input.errorWithLabel(Label|components.input.error.invalidUrl)');
  });

  it('is rendered once when focus stays on the control', async () => {
    vi.useFakeTimers();
    const { target } = render({ type: 'url' });
    const input = controlOf(target);
    input.focus();

    edit(input, 'not a url', 'change');
    await Promise.resolve();
    flushSync();
    const first = alertsOf(target)[0];
    vi.advanceTimersByTime(ANNOUNCEMENT_DELAY_MS);
    flushSync();

    expect(alertsOf(target)).toEqual([first]);
    expect(target.querySelector('[data-testid="input-error-follow-up"]')?.textContent).toBe('');
  });
});
