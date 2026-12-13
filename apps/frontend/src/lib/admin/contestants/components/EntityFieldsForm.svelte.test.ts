/**
 * `EntityFieldsForm.svelte`: the names of a contestant, one input per locale for a localized name, version-guarded, and the changed state.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ContestantEntityView, EditedLocale } from './ContestantPage.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return 'en';
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t })
}));

const { EntityFieldsForm } = await import('./index');

const LOCALES: Array<EditedLocale> = [
  { code: 'en', name: 'English' },
  { code: 'fi', name: 'Suomi' },
  { code: 'sv', name: 'Svenska' }
];

const VERSION = '2026-12-01T10:00:00.123456+00:00';
const NEXT_VERSION = '2026-12-01T10:05:00.654321+00:00';

const candidate: ContestantEntityView = {
  entityType: 'candidate',
  id: '00000000-0000-4000-8000-000000000001',
  firstName: 'Anna',
  lastName: 'Aalto',
  shortName: { fi: 'AA', de: 'kept' },
  imageUrl: null,
  confirmed: false,
  externalId: null,
  version: VERSION
};

const organization: ContestantEntityView = {
  entityType: 'organization',
  id: '00000000-0000-4000-8000-000000000002',
  name: { en: 'Party', fi: 'Puolue' },
  shortName: { sv: 'P' },
  imageUrl: null,
  confirmed: true,
  externalId: null,
  version: VERSION
};

let component: ReturnType<typeof mount> | undefined;
let target: HTMLElement;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(entity: ContestantEntityView, changed?: boolean): HTMLElement {
  target = document.body.appendChild(document.createElement('div'));
  component = mount(EntityFieldsForm, {
    target,
    props: { entity, locales: LOCALES, changed, submit: () => undefined }
  });
  flushSync();
  return target;
}

function input(target: HTMLElement, name: string): HTMLInputElement | null {
  return target.querySelector<HTMLInputElement>(`input[name="${name}"]`);
}

function labelOf(target: HTMLElement, element: HTMLInputElement): string {
  return target.querySelector(`label[for="${element.id}"]`)?.textContent?.trim() ?? '';
}

describe('EntityFieldsForm', () => {
  it('posts to the saveFields action with the loaded version', () => {
    const target = render(candidate);
    const form = target.querySelector('form')!;
    expect(form.getAttribute('method')).toBe('POST');
    expect(form.getAttribute('action')).toBe('?/saveFields');
    const version = input(target, 'expectedVersion')!;
    expect(version.type).toBe('hidden');
    expect(version.value).toBe(VERSION);
  });

  it('gives a candidate first and last name and one short-name input per locale, prefilled per locale', () => {
    const target = render(candidate);
    expect(input(target, 'first_name')!.value).toBe('Anna');
    expect(input(target, 'last_name')!.value).toBe('Aalto');
    expect(input(target, 'name.en')).toBeNull();
    const shortNames = LOCALES.map(({ code }) => input(target, `short_name.${code}`)!);
    expect(shortNames.map((el) => el.value)).toEqual(['', 'AA', '']);
    expect(labelOf(target, shortNames[1])).toContain('Suomi');
    expect(input(target, 'short_name.de')).toBeNull();
  });

  it('gives an organization one name and one short-name input per locale, each labelled with its language', () => {
    const target = render(organization);
    expect(input(target, 'first_name')).toBeNull();
    const names = LOCALES.map(({ code }) => input(target, `name.${code}`)!);
    expect(names.map((el) => el.value)).toEqual(['Party', 'Puolue', '']);
    expect(names.map((el) => labelOf(target, el))).toEqual([
      expect.stringContaining('English'),
      expect.stringContaining('Suomi'),
      expect.stringContaining('Svenska')
    ]);
    expect(LOCALES.map(({ code }) => input(target, `short_name.${code}`)!.value)).toEqual(['', '', 'P']);
  });

  it('gives each locale input of a localized name the test id of its column and locale', () => {
    const target = render(organization);
    for (const column of ['name', 'short_name'])
      for (const { code } of LOCALES)
        expect(input(target, `${column}.${code}`)!.dataset.testid).toBe(`admin-contestant-field-${column}-${code}`);
  });

  it('on a changed result announces it and holds the given entity, so every input and the version are the current row', () => {
    const current: ContestantEntityView = { ...candidate, firstName: 'Anni', version: NEXT_VERSION };
    const target = render(current, true);
    const message = target.querySelector('[data-testid="admin-contestant-fields-changed"]')!;
    expect(message.textContent).toContain('adminApp.contestants.changed');
    expect(message.getAttribute('role')).toBe('alert');
    expect(input(target, 'expectedVersion')!.value).toBe(NEXT_VERSION);
    expect(input(target, 'first_name')!.value).toBe('Anni');
    expect(input(target, 'last_name')!.value).toBe('Aalto');
    expect(target.querySelector('button[type="submit"]')!.textContent).toContain(
      'adminApp.contestants.actions.saveAgain'
    );
  });

  it('shows no changed message without a changed result', () => {
    const target = render(candidate);
    expect(target.querySelector('[data-testid="admin-contestant-fields-changed"]')).toBeNull();
  });
});
