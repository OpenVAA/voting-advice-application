/**
 * `FormField.svelte`: the control of each type, its label, hint and error, the ARIA that ties them together, and where the caller's attributes land.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { FormFieldProps } from './FormField.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t })
}));

const FormField = (await import('./FormField.svelte')).default;

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(props: FormFieldProps): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(FormField, { target, props });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

const options = createRawSnippet(() => ({
  render: () => '<option value="a">A</option>'
}));

describe('FormField', () => {
  it('ties the hint and the error to the control and marks it invalid', async () => {
    const target = render({ type: 'text', label: 'Name', hint: 'A hint', error: 'Too long', id: 'f' });
    const input = target.querySelector('input')!;
    expect(input.getAttribute('aria-describedby')).toBe('f-hint f-error');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(target.querySelector('p#f-hint')?.textContent).toBe('A hint');
    const errorLine = target.querySelector('p#f-error')!;
    expect(errorLine.textContent).toContain('Too long');
    expect(errorLine.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(target.querySelector('label[for="f"]')?.textContent?.trim()).toBe('Name');
    await expectNoAxeViolations(target);
  });

  it('has the live region the error is put into before there is an error', () => {
    const props = $state<FormFieldProps>({ type: 'text', label: 'Name', id: 'f' });
    const target = render(props);
    const region = target.querySelector('[aria-live="assertive"]')!;
    expect(region.getAttribute('aria-atomic')).toBe('true');
    expect(region.textContent?.trim()).toBe('');
    props.error = 'Too long';
    flushSync();
    expect(target.querySelector('[aria-live="assertive"]')).toBe(region);
    expect(region.querySelector('#f-error')?.textContent).toContain('Too long');
  });

  it('shows a suffix after what is typed, in the name of the control and not in its value', async () => {
    const target = render({ type: 'text', label: 'Subdomain', suffix: '.example.org', value: 'foo', id: 'f' });
    const input = target.querySelector('input')!;
    expect(input.value).toBe('foo');
    expect(input.nextElementSibling?.textContent).toBe('.example.org');
    expect([...input.labels!].map((label) => label.textContent?.trim())).toEqual(['Subdomain', '.example.org']);
    await expectNoAxeViolations(target);
  });

  it("lists the caller's descriptions first, and sets neither attribute without a hint or an error", async () => {
    const withCaller = render({ type: 'text', label: 'Name', hint: 'A hint', id: 'f', 'aria-describedby': 'x' });
    expect(withCaller.querySelector('input')?.getAttribute('aria-describedby')).toBe('x f-hint');
    const plain = render({ type: 'text', label: 'Plain', id: 'g' });
    const input = plain.querySelector('input')!;
    expect(input.hasAttribute('aria-describedby')).toBe(false);
    expect(input.hasAttribute('aria-invalid')).toBe(false);
    await expectNoAxeViolations(withCaller);
    await expectNoAxeViolations(plain);
  });

  it('marks a required field natively, and while it is empty with a mark hidden from assistive technology', async () => {
    const text = render({ type: 'text', label: 'Name', required: true });
    expect(text.querySelector('input')?.required).toBe(true);
    expect(text.querySelector('label [data-testid="required-mark"]')?.getAttribute('aria-hidden')).toBe('true');
    const filled = render({ type: 'text', label: 'Name', required: true, value: 'Aino' });
    expect(filled.querySelector('[data-testid="required-mark"]')).toBeNull();
    const select = render({ type: 'select', label: 'Pick', required: true, children: options });
    expect(select.querySelector('select')?.required).toBe(true);
    expect(select.querySelector('select')?.getAttribute('aria-required')).toBe('true');
    const textarea = render({ type: 'textarea', label: 'Notes', required: true });
    expect(textarea.querySelector('textarea')?.required).toBe(true);
    expect(textarea.querySelector('textarea')?.getAttribute('aria-required')).toBe('true');
    for (const target of [text, select, textarea]) await expectNoAxeViolations(target);
  });

  it.each([
    { type: 'text', filled: { value: 'Aino' } },
    { type: 'checkbox', filled: { checked: true } }
  ] as const)('gives the label of a required $type the warning colour while it is empty', ({ type, filled }) => {
    const label = { label: 'Name', required: true };
    expect(render({ type, ...label }).querySelector('label')!.classList).toContain('text-warning');
    expect(render({ type, ...label, ...filled }).querySelector('label')!.classList).not.toContain('text-warning');
  });

  it.each(['text', 'email', 'search', 'date', 'number'] as const)('renders an input of type %s', async (type) => {
    const target = render({ type, label: 'Field' });
    const input = target.querySelector('input')!;
    expect(input.type).toBe(type);
    expect(input.classList).toContain('vaa-control-edge');
    expect(input.classList).toContain('min-h-touch');
    await expectNoAxeViolations(target);
  });

  it("renders a select with the caller's options", async () => {
    const target = render({ type: 'select', label: 'Pick', children: options });
    const select = target.querySelector('select')!;
    expect(select.querySelector('option[value="a"]')).not.toBeNull();
    expect(select.classList).toContain('vaa-control-edge');
    expect(select.classList).toContain('min-h-touch');
    await expectNoAxeViolations(target);
  });

  it('renders a textarea of three rows', async () => {
    const target = render({ type: 'textarea', label: 'Notes' });
    const textarea = target.querySelector('textarea')!;
    expect(textarea.getAttribute('rows')).toBe('3');
    expect(textarea.classList).toContain('vaa-control-edge');
    await expectNoAxeViolations(target);
  });

  it('renders a file input', async () => {
    const target = render({ type: 'file', label: 'Portrait', accept: 'image/*' });
    const input = target.querySelector('input')!;
    expect(input.type).toBe('file');
    expect(input.getAttribute('accept')).toBe('image/*');
    expect(input.classList).toContain('vaa-control-edge');
    expect(input.classList).toContain('min-h-touch');
    await expectNoAxeViolations(target);
  });

  it('renders a checkbox with its label beside the box', async () => {
    const target = render({ type: 'checkbox', label: 'Confirmed', checked: true });
    const row = target.querySelector('label')!;
    const box = row.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(box.classList).toContain('checkbox');
    expect(box.classList).toContain('checkbox-primary');
    expect(box.checked).toBe(true);
    expect(row.textContent?.trim()).toBe('Confirmed');
    expect(target.querySelectorAll('label')).toHaveLength(1);
    await expectNoAxeViolations(target);
  });

  it('puts data-testid, name and maxlength on the control, not on the wrapper', async () => {
    const target = render({ type: 'text', label: 'Name', name: 'first_name', maxlength: 200, 'data-testid': 'tid' });
    const input = target.querySelector('input')!;
    expect(input.getAttribute('data-testid')).toBe('tid');
    expect(input.name).toBe('first_name');
    expect(input.maxLength).toBe(200);
    expect(target.querySelectorAll('[data-testid="tid"]')).toHaveLength(1);
    await expectNoAxeViolations(target);
  });

  it('passes readonly and disabled to the control, and selects the text on focus when asked', async () => {
    const target = render({
      type: 'text',
      label: 'Link',
      value: 'https://example.test',
      readonly: true,
      selectOnFocus: true
    });
    const input = target.querySelector('input')!;
    expect(input.readOnly).toBe(true);
    input.focus();
    flushSync();
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe('https://example.test'.length);
    const disabled = render({ type: 'text', label: 'Off', disabled: true });
    expect(disabled.querySelector('input')?.disabled).toBe(true);
    await expectNoAxeViolations(target);
    await expectNoAxeViolations(disabled);
  });
});
