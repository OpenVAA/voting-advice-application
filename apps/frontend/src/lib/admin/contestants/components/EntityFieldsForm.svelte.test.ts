/**
 * `EntityFieldsForm.svelte`: the names of a contestant in `EntityProfileFields`, posted in hidden inputs with one per locale for a localized name, version-guarded, the changed state, the save row (`FormActions`) with its visible, dismissible status, and the Save button blocked with its reason while a required name is empty. Mounted with the real `EntityProfileFields`, `Input` and `FormActions` below it.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as AppShared from '@openvaa/app-shared';
import type { AdminContestantEntity } from '#lib/api/adminWriter.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const LOCALES = ['en', 'fi', 'sv'];

/** The project's offered locales the app context answers; a case may replace them before rendering. */
let offeredLocales: Array<string> = LOCALES;

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return 'en';
    },
    locales: offeredLocales
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en', 'fi', 'sv'],
    t,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

vi.mock('@openvaa/app-shared', async (importOriginal) => {
  const original = await importOriginal<typeof AppShared>();
  return {
    ...original,
    staticSettings: {
      ...original.staticSettings,
      supportedLocales: LOCALES.map((code) => ({ code, name: code, isDefault: code === 'en' }))
    }
  };
});

const { EntityFieldsForm } = await import('./index');

const VERSION = '2026-12-01T10:00:00.123456+00:00';
const NEXT_VERSION = '2026-12-01T10:05:00.654321+00:00';

const candidate: AdminContestantEntity = {
  entityType: 'candidate',
  id: '00000000-0000-4000-8000-000000000001',
  firstName: 'Anna',
  lastName: 'Aalto',
  shortName: { fi: 'AA', de: 'kept' },
  image: null,
  imageUrl: null,
  confirmed: false,
  externalId: null,
  version: VERSION
};

const organization: AdminContestantEntity = {
  entityType: 'organization',
  id: '00000000-0000-4000-8000-000000000002',
  name: { en: 'Party', fi: 'Puolue' },
  shortName: { sv: 'P' },
  image: null,
  imageUrl: null,
  confirmed: true,
  externalId: null,
  version: VERSION
};

let component: ReturnType<typeof mount> | undefined;
let target: HTMLElement;

afterEach(() => {
  offeredLocales = LOCALES;
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(
  entity: AdminContestantEntity,
  changed?: boolean,
  status?: { status?: string; statusTone?: 'success' | 'error'; statusKey?: unknown }
): HTMLElement {
  target = document.body.appendChild(document.createElement('div'));
  component = mount(EntityFieldsForm, {
    target,
    props: { entity, changed, submit: () => undefined, ...status }
  });
  flushSync();
  return target;
}

function input(target: HTMLElement, name: string): HTMLInputElement | null {
  return target.querySelector<HTMLInputElement>(`input[name="${name}"]`);
}

function hiddenValues(target: HTMLElement, column: string): Array<string> {
  return LOCALES.map((code) => {
    const element = input(target, `${column}.${code}`)!;
    expect(element.type).toBe('hidden');
    return element.value;
  });
}

/** The visible control of a field, by its test id or the test id of its container, in one locale for a multilingual field. */
function control(target: HTMLElement, testId: string, locale?: string): HTMLInputElement {
  const element = target.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!;
  if (element instanceof HTMLInputElement) return element;
  return element.querySelector<HTMLInputElement>(locale ? `input[lang="${locale}"]` : 'input')!;
}

function edit(element: HTMLInputElement, value: string): void {
  element.value = value;
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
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

  it("renders a candidate's names in the shared fields and posts them, with one short-name entry per locale", () => {
    const target = render(candidate);
    expect(control(target, 'admin-contestant-profile-first-name').value).toBe('Anna');
    expect(control(target, 'admin-contestant-profile-last-name').value).toBe('Aalto');
    expect(target.querySelector('[data-testid="admin-contestant-profile-short-name"]')).not.toBeNull();
    expect(input(target, 'first_name')!.type).toBe('hidden');
    expect(input(target, 'first_name')!.value).toBe('Anna');
    expect(input(target, 'last_name')!.value).toBe('Aalto');
    expect(input(target, 'name.en')).toBeNull();
    expect(hiddenValues(target, 'short_name')).toEqual(['', 'AA', '']);
    expect(input(target, 'short_name.de')).toBeNull();
  });

  it("renders an organization's name and short name in the shared fields and posts one entry per locale", () => {
    const target = render(organization);
    expect(input(target, 'first_name')).toBeNull();
    expect(control(target, 'admin-contestant-profile-name', 'en').value).toBe('Party');
    expect(hiddenValues(target, 'name')).toEqual(['Party', 'Puolue', '']);
    expect(hiddenValues(target, 'short_name')).toEqual(['', '', 'P']);
  });

  it('posts one entry per locale the project offers and none for another pool locale', () => {
    offeredLocales = ['fi', 'en'];
    const target = render(organization);
    const names = [...target.querySelectorAll<HTMLInputElement>('input[type="hidden"]')].map(({ name }) => name);
    expect(names.filter((name) => name.startsWith('name.'))).toEqual(['name.fi', 'name.en']);
    expect(names.filter((name) => name.startsWith('short_name.'))).toEqual(['short_name.fi', 'short_name.en']);
    expect(input(target, 'name.sv')).toBeNull();
    expect(input(target, 'short_name.sv')).toBeNull();
  });

  it('posts what is edited in the fields', () => {
    const candidateTarget = render(candidate);
    edit(control(candidateTarget, 'admin-contestant-profile-first-name'), 'Anni');
    expect(input(candidateTarget, 'first_name')!.value).toBe('Anni');
    edit(control(candidateTarget, 'admin-contestant-profile-short-name', 'en'), 'AnA');
    expect(hiddenValues(candidateTarget, 'short_name')).toEqual(['AnA', 'AA', '']);
    unmount(component!);
    component = undefined;
    candidateTarget.remove();

    const target = render(organization);
    edit(control(target, 'admin-contestant-profile-name', 'en'), 'Renamed');
    expect(hiddenValues(target, 'name')).toEqual(['Renamed', 'Puolue', '']);
  });

  it('on a changed result says so and holds the given entity, so every input and the version are the current row', () => {
    const current: AdminContestantEntity = { ...candidate, firstName: 'Anni', version: NEXT_VERSION };
    const target = render(current, true);
    const message = target.querySelector('[data-testid="admin-contestant-fields-changed"]')!;
    expect(message.textContent).toContain('adminApp.contestants.changed');
    expect(message.getAttribute('role')).toBeNull();
    expect(input(target, 'expectedVersion')!.value).toBe(NEXT_VERSION);
    expect(input(target, 'first_name')!.value).toBe('Anni');
    expect(input(target, 'last_name')!.value).toBe('Aalto');
    expect(control(target, 'admin-contestant-profile-first-name').value).toBe('Anni');
    expect(target.querySelector('button[type="submit"]')!.textContent).toContain(
      'adminApp.contestants.actions.saveAgain'
    );
  });

  describe('an empty required name', () => {
    function save(target: HTMLElement): HTMLButtonElement {
      return target.querySelector<HTMLButtonElement>('[data-testid="admin-contestant-fields-save"]')!;
    }

    /** The reason sentence of the save row, found by its text among the row's paragraphs. */
    function reason(target: HTMLElement): HTMLElement | null {
      return (
        [...target.querySelectorAll<HTMLElement>('[role="group"] p')].find((element) =>
          element.textContent?.includes('adminApp.contestants.fields.nameMissing')
        ) ?? null
      );
    }

    it('leaves Save enabled and shows no reason while every required name is filled', () => {
      const target = render(candidate);
      expect(save(target).getAttribute('aria-disabled')).toBeNull();
      expect(reason(target)).toBeNull();
    });

    it.each([['first-name'], ['last-name']])(
      "blocks Save for a candidate's empty %s, says why and moves focus to the field on a press",
      (field) => {
        const target = render(candidate);
        const empty = control(target, `admin-contestant-profile-${field}`);
        edit(empty, '  ');
        const button = save(target);
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(reason(target)!.textContent).toContain('adminApp.contestants.fields.nameMissing');
        expect(button.getAttribute('aria-describedby')).toContain(reason(target)!.id);

        const submitted = vi.fn((event: Event) => event.preventDefault());
        target.querySelector('form')!.addEventListener('submit', submitted);
        button.click();
        flushSync();
        expect(submitted).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(empty);
      }
    );

    it("blocks Save for an organization's name empty in the required locale and moves focus to that locale's field", () => {
      const target = render(organization);
      const empty = control(target, 'admin-contestant-profile-name', 'en');
      edit(empty, '');
      const button = save(target);
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(reason(target)).not.toBeNull();
      button.click();
      flushSync();
      expect(document.activeElement).toBe(empty);
    });

    it('lifts the block once the name is filled again', () => {
      const target = render(candidate);
      const field = control(target, 'admin-contestant-profile-first-name');
      edit(field, '');
      expect(save(target).getAttribute('aria-disabled')).toBe('true');
      edit(field, 'Anni');
      expect(save(target).getAttribute('aria-disabled')).toBeNull();
      expect(reason(target)).toBeNull();
    });
  });

  describe('the save row', () => {
    function row(target: HTMLElement): HTMLElement {
      return target.querySelector<HTMLElement>('form > [role="group"]')!;
    }

    it('is the last child of the form and holds Save as its only button, the primary one, and no Cancel', () => {
      const target = render(candidate);
      const form = target.querySelector('form')!;
      expect(form.lastElementChild).toBe(row(target));
      const buttons = row(target).querySelectorAll('button, a');
      expect(buttons).toHaveLength(1);
      expect(buttons[0].getAttribute('data-testid')).toBe('admin-contestant-fields-save');
      expect(buttons[0].getAttribute('type')).toBe('submit');
      expect(buttons[0].textContent).toContain('adminApp.contestants.actions.save');
    });

    it('puts the changed message in the row, above Save, static and not dismissible', () => {
      const target = render({ ...candidate, version: NEXT_VERSION }, true);
      const message = row(target).querySelector('[data-testid="admin-contestant-fields-changed"]');
      expect(message).not.toBeNull();
      expect(message!.querySelector('[data-testid$="-dismiss"]')).toBeNull();
    });

    it('shows a given status above Save as a dismissible copy that is not a live region', () => {
      const target = render(candidate, false, { status: 'saved text', statusTone: 'success', statusKey: {} });
      const banner = row(target).querySelector<HTMLElement>('[data-testid="admin-contestant-fields-status"]')!;
      expect(banner.textContent).toContain('saved text');
      expect(banner.getAttribute('role')).toBeNull();
      expect(banner.getAttribute('aria-live')).toBeNull();
      expect(banner.compareDocumentPosition(save(target)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('hides the status on Dismiss message and moves focus to Save', () => {
      const target = render(candidate, false, { status: 'refused text', statusTone: 'error', statusKey: {} });
      const submitted = vi.fn((event: Event) => event.preventDefault());
      target.querySelector('form')!.addEventListener('submit', submitted);
      target.querySelector<HTMLButtonElement>('[data-testid="admin-contestant-fields-status-dismiss"]')!.click();
      flushSync();
      expect(target.querySelector('[data-testid="admin-contestant-fields-status"]')!.textContent).not.toContain(
        'refused text'
      );
      expect(document.activeElement).toBe(save(target));
      expect(submitted).not.toHaveBeenCalled();
    });

    function save(target: HTMLElement): HTMLButtonElement {
      return target.querySelector<HTMLButtonElement>('[data-testid="admin-contestant-fields-save"]')!;
    }
  });

  it('shows no changed message without a changed result', () => {
    const target = render(candidate);
    expect(target.querySelector('[data-testid="admin-contestant-fields-changed"]')).toBeNull();
  });
});
