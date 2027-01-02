/**
 * `EntityFieldsForm.svelte`: the names of a contestant in `EntityProfileFields`, posted in hidden inputs with one per locale for a localized name, version-guarded, the changed state, the Confirmed switch saved with the rest and asked about when turned off, the save row (`FormActions`) with its visible, dismissible status, and the Save button blocked with its reason while a required name is empty. Mounted with the real `EntityProfileFields`, `Input` and `FormActions` below it.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import type * as AppShared from '@openvaa/app-shared';
import type { FormStatus } from '#lib/admin/components/formActions/index.ts';
import type { AdminContestantEntity } from '#lib/api/adminWriter.ts';
import type { CommandFormOptions } from '#lib/commands/index.ts';
import type { ContestantWrite } from '../contestantWrite.type';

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

const runCommand = vi.fn();
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({
    commands: fakeAdminCommands((name, payload) => runCommand(name, payload)),
    t,
    locale: 'en',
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

/** Sends each form's Command and leaves the outcome alone. */
function send<TSuccess, TFailure>(
  _write: ContestantWrite,
  run: CommandFormOptions<TSuccess, TFailure>['run']
): CommandFormOptions<TSuccess, TFailure> {
  return { run, submit: () => () => undefined };
}

let component: ReturnType<typeof mount> | undefined;
let target: HTMLElement;
let restoreDialogs: () => void;

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});
afterAll(() => restoreDialogs());

afterEach(() => {
  offeredLocales = LOCALES;
  if (component) unmount(component);
  component = undefined;
  target?.remove();
  runCommand.mockReset();
});

function render(
  entity: AdminContestantEntity,
  changed?: boolean,
  status?: FormStatus,
  confirmedUnder?: number
): HTMLElement {
  target = document.body.appendChild(document.createElement('div'));
  component = mount(EntityFieldsForm, {
    target,
    props: { entity, name: 'Ada Lovelace', changed, send, status, confirmedUnder }
  });
  flushSync();
  return target;
}

/** What a press of Save sends. */
function saved(target: HTMLElement): { id: string; expectedVersion: string; values: Record<string, unknown> } {
  target.querySelector('form')!.requestSubmit();
  expect(runCommand.mock.lastCall![0]).toBe('saveRow');
  return runCommand.mock.lastCall![1];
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
  it('saves the row over the version read', () => {
    expect(saved(render(candidate))).toMatchObject({
      collection: 'candidates',
      id: candidate.id,
      expectedVersion: VERSION
    });
  });

  it("renders a candidate's names in the shared fields and saves them, with one short name per locale", () => {
    const target = render(candidate);
    expect(control(target, 'admin-contestant-profile-first-name').value).toBe('Anna');
    expect(control(target, 'admin-contestant-profile-last-name').value).toBe('Aalto');
    expect(target.querySelector('[data-testid="admin-contestant-profile-short-name"]')).not.toBeNull();
    expect(saved(target).values).toEqual({
      first_name: 'Anna',
      last_name: 'Aalto',
      short_name: { en: '', fi: 'AA', sv: '' }
    });
  });

  it("renders an organization's name and short name in the shared fields and saves one text per locale", () => {
    const target = render(organization);
    expect(control(target, 'admin-contestant-profile-name', 'en').value).toBe('Party');
    expect(saved(target).values).toEqual({
      name: { en: 'Party', fi: 'Puolue', sv: '' },
      short_name: { en: '', fi: '', sv: 'P' }
    });
  });

  it('saves one text per locale the project offers and none for another pool locale', () => {
    offeredLocales = ['fi', 'en'];
    expect(saved(render(organization)).values).toEqual({
      name: { fi: 'Puolue', en: 'Party' },
      short_name: { fi: '', en: '' }
    });
  });

  it('saves what is edited in the fields', () => {
    const candidateTarget = render(candidate);
    edit(control(candidateTarget, 'admin-contestant-profile-first-name'), 'Anni');
    edit(control(candidateTarget, 'admin-contestant-profile-short-name', 'en'), 'AnA');
    expect(saved(candidateTarget).values).toMatchObject({
      first_name: 'Anni',
      short_name: { en: 'AnA', fi: 'AA', sv: '' }
    });
    unmount(component!);
    component = undefined;
    candidateTarget.remove();

    const target = render(organization);
    edit(control(target, 'admin-contestant-profile-name', 'en'), 'Renamed');
    expect(saved(target).values).toMatchObject({ name: { en: 'Renamed', fi: 'Puolue', sv: '' } });
  });

  it('shows the save row only once something is edited', () => {
    const target = render(candidate);
    const row = target.querySelector('form > [role="group"]')!;
    const field = control(target, 'admin-contestant-profile-first-name');
    expect(row.classList).toContain('invisible');
    edit(field, 'Anni');
    expect(row.classList).not.toContain('invisible');
    edit(field, 'Anna');
    expect(row.classList).toContain('invisible');
  });

  it('shows the stored image and saves another chosen one with the names', async () => {
    const target = render({ ...candidate, imageUrl: 'https://storage.test/anna.png' });
    const image = target.querySelector('[data-testid="admin-contestant-profile-image-upload"]')!;
    expect(image.querySelector('img')!.getAttribute('src')).toBe('https://storage.test/anna.png');
    expect(saved(target)).not.toHaveProperty('image');

    const file = new File(['png'], 'new.png', { type: 'image/png' });
    const input = image.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(saved(target)).toMatchObject({ image: file, values: { first_name: 'Anna' } }));
    flushSync();
    expect(target.querySelector('form > [role="group"]')!.classList).not.toContain('invisible');
  });

  it('on a changed result says so and holds the given entity, so every field and the version are the current row', () => {
    const current: AdminContestantEntity = { ...candidate, firstName: 'Anni', version: NEXT_VERSION };
    const target = render(current, true);
    const message = target.querySelector('[data-testid="admin-contestant-fields-changed"]')!;
    expect(message.textContent).toContain('adminApp.contestants.changed');
    expect(message.getAttribute('role')).toBeNull();
    expect(saved(target)).toMatchObject({
      expectedVersion: NEXT_VERSION,
      values: { first_name: 'Anni', last_name: 'Aalto' }
    });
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

    it('shows a given status before Save that is not a live region', () => {
      const target = render(candidate, false, { message: 'saved text', tone: 'success' });
      const banner = row(target).querySelector<HTMLElement>('[data-testid="admin-contestant-fields-status"]')!;
      expect(banner.textContent).toContain('saved text');
      expect(banner.getAttribute('role')).toBeNull();
      expect(banner.getAttribute('aria-live')).toBeNull();
      expect(
        banner.compareDocumentPosition(target.querySelector('[data-form-save]')!) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });
  });

  it('shows no changed message without a changed result', () => {
    const target = render(candidate);
    expect(target.querySelector('[data-testid="admin-contestant-fields-changed"]')).toBeNull();
  });

  describe('the Confirmed switch', () => {
    async function press(target: HTMLElement): Promise<HTMLInputElement> {
      const toggle = target.querySelector<HTMLInputElement>('[data-testid="admin-contestant-confirmed"]')!;
      toggle.click();
      flushSync();
      await tick();
      flushSync();
      return toggle;
    }

    it('sends no confirmation while it is as stored', () => {
      const target = render(candidate);
      expect(saved(target).values).not.toHaveProperty('confirmed');
    });

    it('is turned on without a question and saved with the rest', async () => {
      const target = render({ ...candidate, confirmed: false });
      const toggle = await press(target);
      expect(toggle.checked).toBe(true);
      expect(document.querySelector('dialog[open]')).toBeNull();
      expect(saved(target).values).toMatchObject({ confirmed: true, first_name: candidate.firstName });
    });

    it('asks before it is turned off, naming the nominations that lose their confirmation, and saves nothing by itself', async () => {
      const target = render({ ...candidate, confirmed: true }, false, undefined, 2);
      const toggle = await press(target);
      expect(toggle.checked).toBe(true);
      const dialog = document.querySelector('dialog[open]')!;
      expect(dialog.textContent).toContain('adminApp.contestants.dialogs.unconfirm.body');
      expect(dialog.textContent).toContain('adminApp.nominations.alsoUnconfirms');
      [...dialog.querySelectorAll('button')]
        .find((button) => button.textContent?.trim() === 'adminApp.contestants.actions.unconfirm')!
        .click();
      flushSync();
      await tick();
      expect(runCommand).not.toHaveBeenCalled();
      expect(toggle.checked).toBe(false);
      expect(saved(target).values).toMatchObject({ confirmed: false });
    });
  });
});
