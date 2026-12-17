/**
 * `EmailField`, mounted for real against a fake component context whose `t` returns its key.
 *
 * `value` and `error` are handed over as accessor pairs, which is what a `bind:` at a call site compiles to, so that a write the field makes reaches the parent. Assertions are on the DOM rather than on component state.
 *
 * What this file holds:
 *
 * 0. **The control is the input library's** — the field renders `Input` of the email kind with its props.
 * 1. **The label** — one visible label tied to the control by `for`, and no placeholder.
 * 2. **What the control declares** — its type, name, autocomplete token and the attributes a browser's keyboard and autofill read.
 * 3. **The hint and the error** — their ids, the control's description, its error state and the reason written on the error.
 * 4. **Editing** — typing clears the error and leaves the value as typed; a paste is not prevented.
 * 5. **The exports** — `focus()` and `checkValidity()`.
 * 6. **Ids** — two instances never share one, and a given id is used as given.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ locale: 'en', locales: ['en'], t: (key: string) => key, darkMode: false })
}));

/** The props each `Input` of the input library was rendered with, read when it was rendered. */
const { inputsRendered } = vi.hoisted(() => ({
  inputsRendered: new Array<Record<string, unknown>>()
}));

// The library's `Input` is wrapped so that a case can tell which component rendered the control. The wrapper renders the real one.
vi.mock('#lib/components/input/index.ts', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const render = actual.Input as unknown as (anchor: unknown, props: Record<string, unknown>) => unknown;
  return {
    ...actual,
    Input: (anchor: unknown, props: Record<string, unknown>) => {
      inputsRendered.push(props);
      return render(anchor, props);
    }
  };
});

const { EmailField } = await import('.');

const ERROR = 'common.account.emailRequired';

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  inputsRendered.length = 0;
});

type Harness = {
  /** The element the field was mounted into. */
  target: HTMLElement;
  /** The two values a parent binds, as the parent sees them. */
  parent: { value: string; error: string | undefined };
  /** The mounted field's exports. */
  exports: { focus: () => void; checkValidity: () => boolean };
};

/** Mount the field with `value` and `error` bound to a parent and return what a parent can reach. */
function render(props: Record<string, unknown> = {}): Harness {
  const parent = $state({
    value: (props.value as string | undefined) ?? '',
    error: props.error as string | undefined
  });
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(EmailField, {
    target,
    props: {
      ...props,
      get value() {
        return parent.value;
      },
      set value(next: string) {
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

/** The field's one control. */
function controlOf(target: HTMLElement): HTMLInputElement {
  const inputs = target.querySelectorAll<HTMLInputElement>('input');
  expect(inputs).toHaveLength(1);
  return inputs[0];
}

/** Type into a control the way a browser reports it. */
function type(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

describe('EmailField', () => {
  describe('the control is the input library’s', () => {
    it('renders one `Input` of the email kind with the label, hint, id, test ids and reason it was given', () => {
      const { target } = render({
        id: 'address',
        label: 'common.emailConfirmation',
        info: 'A hint',
        error: ERROR,
        errorTestId: 'login-email-error',
        errorReason: 'in-use',
        name: 'email-confirmation',
        autocomplete: 'username',
        'data-testid': 'login-email'
      });

      expect(inputsRendered).toHaveLength(1);
      const props = inputsRendered[0];
      expect(props.type).toBe('email');
      expect(props.id).toBe('address');
      expect(props.label).toBe('common.emailConfirmation');
      expect(props.info).toBe('A hint');
      expect(props.error).toBe(ERROR);
      expect(props.errorTestId).toBe('login-email-error');
      expect(props.errorReason).toBe('in-use');
      expect(props.name).toBe('email-confirmation');
      expect(props.autocomplete).toBe('username');
      expect(props['data-testid']).toBe('login-email');
      expect(controlOf(target).id).toBe('address');
    });
  });

  describe('the label', () => {
    it('renders one visible label tied to the control by `for`', () => {
      const { target } = render();

      const input = controlOf(target);
      const labels = target.querySelectorAll('label');
      expect(labels).toHaveLength(1);
      expect(labels[0].getAttribute('for')).toBe(input.id);
      expect(input.id).not.toBe('');
      expect(labels[0].textContent).toBe('common.email');
      expect(labels[0].classList.contains('sr-only')).toBe(false);
    });

    it('shows the label it was given', () => {
      const { target } = render({ label: 'common.emailConfirmation' });

      controlOf(target);
      expect(target.querySelector('label')?.textContent).toBe('common.emailConfirmation');
    });

    it('names the control by its label alone: no placeholder and no `aria-label`', () => {
      const { target } = render();

      const input = controlOf(target);
      expect(input.hasAttribute('placeholder')).toBe(false);
      expect(input.hasAttribute('aria-label')).toBe(false);
    });
  });

  describe('what the control declares', () => {
    it('is a required email control named `email` with the `email` autocomplete token by default', () => {
      const { target } = render();

      const input = controlOf(target);
      expect(input.getAttribute('type')).toBe('email');
      expect(input.getAttribute('name')).toBe('email');
      expect(input.getAttribute('autocomplete')).toBe('email');
      expect(input.getAttribute('inputmode')).toBe('email');
      expect(input.getAttribute('autocapitalize')).toBe('none');
      expect(input.getAttribute('spellcheck')).toBe('false');
      expect(input.getAttribute('aria-required')).toBe('true');
    });

    it('shows no required badge, which an empty required `Input` would', () => {
      const { target } = render();

      controlOf(target);
      expect(target.textContent).not.toContain('common.required');
    });

    it('carries the name, the autocomplete token and the test id its caller gives, on the control', () => {
      const { target } = render({ name: 'email-confirmation', autocomplete: 'username', 'data-testid': 'login-email' });

      const input = controlOf(target);
      expect(input.getAttribute('name')).toBe('email-confirmation');
      expect(input.getAttribute('autocomplete')).toBe('username');
      expect(input.getAttribute('data-testid')).toBe('login-email');
      expect(target.firstElementChild?.hasAttribute('data-testid')).toBe(false);
    });

    it('sets no limit on the length of an address and no pattern of its own', () => {
      const { target } = render();

      const input = controlOf(target);
      expect(input.hasAttribute('maxlength')).toBe(false);
      expect(input.hasAttribute('pattern')).toBe(false);
    });

    it('merges the caller’s class into its root, which holds the label and the control', () => {
      const { target } = render({ class: 'mt-lg' });

      const input = controlOf(target);
      const root = target.firstElementChild!;
      expect(target.children).toHaveLength(1);
      expect(root.classList.contains('mt-lg')).toBe(true);
      expect(root.classList.contains('w-full')).toBe(true);
      expect(root.contains(input)).toBe(true);
      expect(root.contains(target.querySelector('label'))).toBe(true);
    });
  });

  describe('the hint and the error', () => {
    it('describes nothing and is not in error when it has neither a hint nor an error', () => {
      const { target } = render();

      const input = controlOf(target);
      expect(input.hasAttribute('aria-describedby')).toBe(false);
      expect(input.hasAttribute('aria-invalid')).toBe(false);
      expect(target.querySelector('[aria-live="assertive"] > *')).toBeNull();
    });

    it('renders a hint with the id `<id>-info` and describes the control by it', () => {
      const { target } = render({ id: 'address', info: 'A hint' });

      const input = controlOf(target);
      const hint = target.querySelector('#address-info');
      expect(hint).not.toBeNull();
      expect(hint!.textContent).toBe('A hint');
      expect(input.getAttribute('aria-describedby')).toBe('address-info');
      expect(input.hasAttribute('aria-invalid')).toBe(false);
    });

    it('renders an error in a live region with the id `<id>-error` and the test id it was given', () => {
      const { target } = render({ id: 'address', error: ERROR, errorTestId: 'login-email-error' });

      const input = controlOf(target);
      const alerts = target.querySelectorAll('[aria-live="assertive"] > *');
      expect(alerts).toHaveLength(1);
      expect(alerts[0].id).toBe('address-error');
      expect(alerts[0].getAttribute('data-testid')).toBe('login-email-error');
      expect(alerts[0].textContent).toContain(ERROR);
      expect(input.getAttribute('aria-invalid')).toBe('true');
      expect(input.getAttribute('aria-describedby')).toBe('address-error');
    });

    it('writes the reason it was given on the error as `data-reason`, and none without one', () => {
      const withReason = render({ id: 'address', error: ERROR, errorReason: 'in-use' });
      const without = render({ id: 'other', error: ERROR });

      expect(withReason.target.querySelector('#address-error')?.getAttribute('data-reason')).toBe('in-use');
      expect(without.target.querySelector('#other-error')?.hasAttribute('data-reason')).toBe(false);
    });

    it('describes the control by the hint and the error when both are rendered', () => {
      const { target } = render({ id: 'address', info: 'A hint', error: ERROR });

      const input = controlOf(target);
      expect(input.getAttribute('aria-describedby')).toBe('address-info address-error');
      expect(target.querySelector('#address-info')).not.toBeNull();
      expect(target.querySelector('#address-error')).not.toBeNull();
    });
  });

  describe('editing', () => {
    it('clears a bound error when the user types', () => {
      const { target, parent } = render({ id: 'address', error: ERROR });

      const input = controlOf(target);
      expect(target.querySelector('[aria-live="assertive"] > *')).not.toBeNull();

      type(input, 'a');

      expect(parent.error).toBeUndefined();
      expect(target.querySelector('[aria-live="assertive"] > *')).toBeNull();
      expect(input.hasAttribute('aria-invalid')).toBe(false);
      expect(input.hasAttribute('aria-describedby')).toBe(false);
    });

    it('hands the parent the value as typed and writes nothing back into the control', () => {
      const { target, parent } = render();

      const input = controlOf(target);
      type(input, ' Someone@Example.ORG ');

      expect(parent.value).toBe(input.value);
      expect(parent.value.trim()).toBe('Someone@Example.ORG');
    });

    it('shows no error of its own when an entry that is no address is committed, and hands it over as typed', () => {
      const { target, parent } = render();

      const input = controlOf(target);
      input.value = 'not an address';
      input.dispatchEvent(new Event('change', { bubbles: true }));
      flushSync();

      expect(target.querySelector('[aria-live="assertive"] > *')).toBeNull();
      expect(parent.error).toBeUndefined();
      expect(parent.value).toBe('not an address');
      expect(input.value).toBe('not an address');
    });

    it('shows a value set from outside', () => {
      const { target } = render({ value: 'someone@example.org' });

      expect(controlOf(target).value).toBe('someone@example.org');
    });

    it('does not prevent a paste', () => {
      const { target } = render();

      const input = controlOf(target);
      const paste = new Event('paste', { bubbles: true, cancelable: true });
      expect(input.dispatchEvent(paste)).toBe(true);
      expect(paste.defaultPrevented).toBe(false);
    });
  });

  describe('the exports', () => {
    it('focuses the control on `focus()`', () => {
      const { target, exports } = render();

      const input = controlOf(target);
      expect(document.activeElement).not.toBe(input);
      exports.focus();
      expect(document.activeElement).toBe(input);
    });

    it('answers `checkValidity()` with the control’s own verdict, and `false` while the field is empty', () => {
      const { target, exports } = render();

      const input = controlOf(target);
      expect(exports.checkValidity()).toBe(false);

      type(input, '   ');
      expect(exports.checkValidity()).toBe(false);

      type(input, 'not an address');
      expect(input.checkValidity()).toBe(false);
      expect(exports.checkValidity()).toBe(false);

      type(input, 'someone@example.org');
      expect(input.checkValidity()).toBe(true);
      expect(exports.checkValidity()).toBe(true);
    });
  });

  describe('ids', () => {
    it('gives two instances different ids, each with its own label', () => {
      const first = render();
      const second = render({ name: 'email-confirmation' });

      const a = controlOf(first.target);
      const b = controlOf(second.target);
      expect(a.id).not.toBe(b.id);
      expect(first.target.querySelector('label')?.getAttribute('for')).toBe(a.id);
      expect(second.target.querySelector('label')?.getAttribute('for')).toBe(b.id);
    });

    it('uses an id it was given as given', () => {
      const { target } = render({ id: 'address' });

      expect(controlOf(target).id).toBe('address');
      expect(target.querySelector('label')?.getAttribute('for')).toBe('address');
    });
  });
});
