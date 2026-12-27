/**
 * The start page, mounted for real: a refusal is shown beside its field, which takes focus, or in the banner, and a page with no account to create a project in says why and whom to contact.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'svelte';
import type { StartBlock, StartRefusal } from './+page.server';

type Update = () => Promise<void>;
type Finish = (outcome: { result: { type: string }; update: Update }) => Promise<void>;

const { context, enhanced } = vi.hoisted(() => ({
  context: {
    t: (key: string, values?: Record<string, string>) => [key, ...Object.values(values ?? {})].join(' '),
    locale: 'en'
  },
  enhanced: { submit: undefined as ((input: { formElement: HTMLFormElement }) => unknown) | undefined }
}));

vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => context }));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ pageStyles: { use: () => undefined } })
}));
vi.mock('#layouts/main/index.ts', () => ({
  MainContent: (anchor: unknown, props: { children?: (anchor: unknown) => void }) => props.children?.(anchor)
}));
vi.mock('$app/forms', () => ({
  enhance: (_form: HTMLFormElement, submit: typeof enhanced.submit) => {
    enhanced.submit = submit;
  }
}));

const Page = (await import('./+page.svelte')).default;

let teardown: (() => void) | undefined;
afterEach(() => teardown?.());

function render(blocked: StartBlock | null = null) {
  const target = document.body.appendChild(document.createElement('div'));
  const accounts = blocked ? [] : [{ id: 'a', name: 'Account a' }];
  const props = $state({ data: { accounts, blocked, tenantZone: 'example.org' }, form: null as unknown });
  const component = mount(Page as unknown as Component<typeof props>, { target, props });
  flushSync();
  teardown = () => {
    unmount(component);
    target.remove();
  };
  return {
    target,
    /** Send the form with a subdomain and have the action refuse it. */
    async refuse(reason: StartRefusal | undefined, subdomain = 'Foo'): Promise<void> {
      const field = target.querySelector<HTMLInputElement>('[name="subdomain"]')!;
      field.value = subdomain;
      field.dispatchEvent(new InputEvent('input', { bubbles: true }));
      const finish = enhanced.submit!({ formElement: target.querySelector('form')! }) as Finish;
      await finish({
        result: { type: 'failure' },
        update: async () => {
          props.form = { reason, values: { accountId: 'a', name: ' ', subdomain, defaultLocale: 'en' } };
          flushSync();
        }
      });
    }
  };
}

function describedTextOf(control: Element | null): string {
  const ids = control?.getAttribute('aria-describedby')?.split(' ') ?? [];
  return ids.map((id) => document.getElementById(id)?.textContent?.trim()).join(' ');
}

describe('a refused creation', () => {
  it.each([
    ['blank-name', 'name', 'adminApp.start.refusals.blank-name'],
    ['host-taken', 'subdomain', 'adminApp.common.subdomain.host-taken foo.example.org'],
    ['reserved-label', 'subdomain', 'adminApp.common.subdomain.reserved-label foo.example.org'],
    ['invalid-label', 'subdomain', 'adminApp.common.subdomain.invalid-label']
  ] as const)('for %s moves focus to the %s, which the refusal describes', async (reason, name, text) => {
    const { target, refuse } = render();
    await refuse(reason);
    const control = target.querySelector(`[name="${name}"]`);
    expect(document.activeElement).toBe(control);
    expect(control?.getAttribute('aria-invalid')).toBe('true');
    expect(describedTextOf(control)).toContain(text);
    expect(target.querySelector('[data-testid="admin-start-error"]')?.textContent?.trim() ?? '').toBe('');
  });

  it('for a second subdomain with the same text marks the field and moves focus to it again', async () => {
    const { target, refuse } = render();
    await refuse('invalid-label', 'a_b');
    const control = target.querySelector<HTMLInputElement>('[name="subdomain"]')!;
    control.blur();
    await refuse('invalid-label', 'c_d');
    expect(control.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(control);
  });

  it.each([
    ['forbidden', 'adminApp.start.refusals.forbidden'],
    ['project-limit', 'adminApp.start.refusals.project-limit'],
    [undefined, 'error.general']
  ] as const)('for %s is explained in the banner and marks no field', async (reason, text) => {
    const { target, refuse } = render();
    await refuse(reason);
    expect(target.querySelector('[data-testid="admin-start-error"]')?.textContent).toContain(text);
    expect(target.querySelector('[aria-invalid="true"]')).toBeNull();
  });
});

describe('a caller with no account to create a project in', () => {
  it.each(['no-account', 'suspended', 'no-room'] as const)('is told why, and whom to contact: %s', (blocked) => {
    const { target } = render(blocked);
    expect(target.textContent).toContain(`adminApp.start.none.${blocked}`);
    expect(target.querySelector('a')?.getAttribute('href')).toMatch(/^mailto:.+@/);
    expect(target.querySelector('form')).toBeNull();
  });
});
