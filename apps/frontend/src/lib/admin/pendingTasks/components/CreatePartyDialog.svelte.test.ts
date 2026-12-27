/**
 * `CreatePartyDialog.svelte`, mounted for real with the real `EntityProfileFields` below it, against a fake context whose `t` returns its key with its parameters: the prefilled name, the fields it sends, and the logo uploaded only after a create that landed, to the created party's id and version.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { V1 } from '../testRows.testUtils';
import type { NominationAction, NominationActionResult } from '@openvaa/app-shared';
import type { Component } from 'svelte';
import type { CreatePartyDialogProps } from './CreatePartyDialog.type';
import type { UploadPartyImage } from './ResolveRequestDialog.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

/** The default locale of the project under test, which is not the UI locale. */
const DEFAULT_LOCALE = 'fi';

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return 'en';
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t,
    locale: 'en',
    locales: ['en', 'fi', 'sv'],
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

vi.mock('#lib/i18n/index.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getDefaultLocale: () => DEFAULT_LOCALE
}));

const { CreatePartyDialog } = await import('./index');

let restoreDialogs: () => void;
let teardown: Array<() => void> = [];

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

const ID = 'admin-create-party';
const MEMBERS = [{ id: 'n1', version: V1 }];
const CREATED: NominationActionResult = {
  index: 0,
  outcome: 'done',
  created_entity_id: 'org-1',
  created_entity_type: 'organization',
  created_entity_version: '2026-12-05T08:00:00.123456+00:00'
};

function one(root: ParentNode, testId: string): HTMLElement {
  const element = root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  if (!element) throw new Error(`No element has the test id ${testId}`);
  return element;
}

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    flushSync();
    await tick();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  flushSync();
}

function renderDialog(
  overrides: Partial<CreatePartyDialogProps> & {
    result?: NominationActionResult | undefined;
    uploaded?: Awaited<ReturnType<UploadPartyImage>> | Error;
  } = {}
) {
  const props: Partial<CreatePartyDialogProps> & { result?: unknown; uploaded?: unknown } = { ...overrides };
  delete props.result;
  delete props.uploaded;
  const result = 'result' in overrides ? overrides.result : CREATED;
  const uploaded = overrides.uploaded ?? 'saved';
  const onSubmit = vi.fn<(action: NominationAction) => Promise<NominationActionResult | undefined>>(async () => result);
  const onUploadImage = vi.fn<UploadPartyImage>(async () => {
    if (uploaded instanceof Error) throw uploaded;
    return uploaded;
  });
  const onCreated = vi.fn();
  const target = document.body.appendChild(document.createElement('div'));
  const instance = mount(CreatePartyDialog as Component<never, { open: () => void }>, {
    target,
    props: {
      entity: 'party',
      requestedName: 'Uusi Puolue',
      members: MEMBERS,
      defaultLocale: DEFAULT_LOCALE,
      onSubmit,
      onUploadImage,
      onCreated,
      partyHref: (id: string) => `/admin/contestants/organization/${id}`,
      ...props
    } as never
  });
  flushSync();
  instance.open();
  flushSync();
  teardown.push(() => {
    unmount(instance);
    target.remove();
  });
  return { target, onSubmit, onUploadImage, onCreated };
}

/** Choose a logo through the image field's file input, as a user does. */
async function chooseLogo(target: ParentNode): Promise<File> {
  const file = new File([new Uint8Array([137, 80, 78, 71])], 'logo.png', { type: 'image/png' });
  const input = one(target, `${ID}-profile-image-upload`).querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('No file input');
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await settle();
  return file;
}

function nameInput(target: ParentNode, locale: string): HTMLInputElement {
  const input = one(target, `${ID}-profile-name`).querySelector<HTMLInputElement>(`input[lang="${locale}"]`);
  if (!input) throw new Error(`No name field for ${locale}`);
  return input;
}

describe('CreatePartyDialog', () => {
  it('prefills the requested name under the default locale', () => {
    const { target } = renderDialog();
    expect(nameInput(target, DEFAULT_LOCALE).value).toBe('Uusi Puolue');
    expect(one(target, `${ID}-profile-short-name`)).toBeTruthy();
    expect(one(target, `${ID}-profile-color`)).toBeTruthy();
  });

  it('requires the name in the default locale before it can be submitted', () => {
    const { target, onSubmit } = renderDialog({ requestedName: ' ' });
    const submit = one(target, `${ID}-submit`) as HTMLButtonElement;
    expect(submit.getAttribute('aria-disabled')).toBe('true');
    const reason = one(target, `${ID}-submit-reason`);
    expect(reason.textContent?.trim()).toBe('adminApp.pendingTasks.createParty.nameMissing');
    expect(submit.getAttribute('aria-describedby')).toBe(reason.id);
    submit.click();
    flushSync();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(nameInput(target, DEFAULT_LOCALE));
  });

  it('is not submitted while the colour field holds an entry that is not a colour, and says so', () => {
    const { target, onSubmit } = renderDialog();
    const hex = one(target, `${ID}-profile-color-hex`) as HTMLInputElement;
    hex.value = 'blue-ish';
    hex.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();

    const submit = one(target, `${ID}-submit`) as HTMLButtonElement;
    expect(submit.getAttribute('aria-disabled')).toBe('true');
    expect(one(target, `${ID}-submit-reason`).textContent?.trim()).toBe(
      'adminApp.pendingTasks.createParty.invalidColor'
    );
    submit.click();
    flushSync();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(hex);
  });

  it('sends the name, a short name and a colour that were given', async () => {
    const { target, onSubmit } = renderDialog({ entity: 'alliance' });
    const short = one(target, `${ID}-profile-short-name`).querySelector<HTMLInputElement>('input[lang="en"]');
    if (!short) throw new Error('No short-name field');
    short.value = 'UP';
    short.dispatchEvent(new Event('input', { bubbles: true }));
    short.dispatchEvent(new Event('change', { bubbles: true }));
    const hex = one(target, `${ID}-profile-color-hex`) as HTMLInputElement;
    hex.value = '#336699';
    hex.dispatchEvent(new Event('input', { bubbles: true }));
    hex.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
    one(target, `${ID}-submit`).click();
    await settle();
    expect(onSubmit).toHaveBeenCalledWith({
      action: 'create',
      members: MEMBERS,
      entity: {
        name: { [DEFAULT_LOCALE]: 'Uusi Puolue' },
        short_name: { en: 'UP' },
        color: { normal: '#336699' }
      }
    });
  });

  it('uploads a chosen logo after the create, to the created party at its version, and closes', async () => {
    const { target, onSubmit, onUploadImage, onCreated } = renderDialog();
    const file = await chooseLogo(target);
    one(target, `${ID}-submit`).click();
    await settle();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onUploadImage).toHaveBeenCalledWith('org-1', CREATED.created_entity_version, file);
    expect(onSubmit.mock.invocationCallOrder[0]).toBeLessThan(onUploadImage.mock.invocationCallOrder[0]);
    expect(one(target, ID).hasAttribute('open')).toBe(false);
    expect(onCreated).toHaveBeenCalledTimes(1);
  });

  it('uploads nothing when the create did not land, and says why', async () => {
    const { target, onUploadImage } = renderDialog({ result: { index: 0, outcome: 'duplicate' } });
    await chooseLogo(target);
    one(target, `${ID}-submit`).click();
    await settle();
    expect(onUploadImage).not.toHaveBeenCalled();
    expect(one(target, `${ID}-problem`).textContent).toContain('adminApp.pendingTasks.outcomes.duplicate');
    expect(one(target, ID).hasAttribute('open')).toBe(true);
  });

  it('uploads nothing when the call failed as a whole', async () => {
    const { target, onUploadImage } = renderDialog({ result: undefined });
    await chooseLogo(target);
    one(target, `${ID}-submit`).click();
    await settle();
    expect(onUploadImage).not.toHaveBeenCalled();
    expect(one(target, `${ID}-problem`).textContent).toContain('adminApp.pendingTasks.result.failed');
  });

  it.each([
    ['fails', 'failed'],
    ['throws', new Error('The upload failed.')]
  ] as const)(
    'keeps the party when the logo upload %s, says the logo was not saved and links to the party',
    async (_label, uploaded) => {
      const { target, onSubmit, onCreated } = renderDialog({ uploaded });
      await chooseLogo(target);
      one(target, `${ID}-submit`).click();
      await settle();
      const failed = one(target, `${ID}-logo-failed`);
      expect(failed.textContent).toContain('adminApp.pendingTasks.createParty.logoFailed');
      expect(failed.querySelector('a')?.getAttribute('href')).toBe('/admin/contestants/organization/org-1');
      expect(one(target, ID).hasAttribute('open')).toBe(true);
      expect(target.querySelector(`[data-testid="${ID}-submit"]`)).toBeNull();
      expect(onSubmit).toHaveBeenCalledTimes(1);
      one(target, `${ID}-close`).click();
      await settle();
      expect(onCreated).toHaveBeenCalledTimes(1);
    }
  );

  it('says that the storage is full when the logo was refused for it', async () => {
    const { target } = renderDialog({ uploaded: 'storage-full' });
    await chooseLogo(target);
    one(target, `${ID}-submit`).click();
    await settle();
    const failed = one(target, `${ID}-logo-failed`);
    expect(failed.textContent).toContain('adminApp.pendingTasks.createParty.logoStorageFull');
    expect(failed.textContent).not.toContain('adminApp.pendingTasks.createParty.logoFailed');
  });

  it('offers no logo for an alliance', () => {
    const { target } = renderDialog({ entity: 'alliance' });
    expect(target.querySelector(`[data-testid="${ID}-profile-image-upload"]`)).toBeNull();
    expect(target.querySelector(`[data-testid="${ID}-profile-name"]`)).not.toBeNull();
  });
});
