/**
 * The form of one text: a field per language filled with the text shown, the shipped text and the return to it, what a stored or a refused text breaks, the conflict, and no axe violation.
 */
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TEXT_CATALOG } from '#lib/testing/__mocks__/text-catalog.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import type { TextReply } from './TextForm.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const runCommand = vi.hoisted(() => vi.fn(async (_name: string, _payload: unknown): Promise<unknown> => undefined));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en', track: vi.fn() }) }));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({ t, locale: 'en', track: vi.fn(), commands: fakeAdminCommands(runCommand) })
}));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false, locale: 'en', locales: ['en'] })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({ getLayoutContext: () => ({}) }));
vi.mock('#lib/admin/utils/localeNames.ts', () => ({
  projectLocales: () => ['en', 'fi'],
  localeNames: () => ({ en: 'English', fi: 'Finnish' })
}));
vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn(), goto: vi.fn(), refreshAll: vi.fn() }));

const { TextForm } = await import('./index');

let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
});

async function render(key: string, own: Record<string, string | null>, form: TextReply | null = null): Promise<void> {
  component = mount(TextForm, {
    target: document.body,
    props: {
      data: { key, text: TEXT_CATALOG[key], version: JSON.stringify({ en: null, fi: null, ...own }) },
      form,
      cancelHref: '/admin/texts'
    }
  });
  flushSync();
  await tick();
}

function byTestId<TElement extends HTMLElement = HTMLElement>(testId: string): TElement | null {
  return document.querySelector<TElement>(`[data-testid="${testId}"]`);
}

/** What a save sends as the values. */
async function sent(): Promise<Record<string, unknown> | undefined> {
  runCommand.mockClear();
  byTestId('admin-text-form')!.dispatchEvent(new SubmitEvent('submit', { cancelable: true, bubbles: true }));
  await tick();
  flushSync();
  return (runCommand.mock.calls[0]?.[1] as { values: Record<string, unknown> } | undefined)?.values;
}

describe('TextForm', () => {
  it('fills each language with the text the apps show', async () => {
    await render('common.next', { fi: 'Eteenpäin' });
    expect(byTestId<HTMLTextAreaElement>('admin-text-en')!.value).toBe('Next');
    expect(byTestId<HTMLTextAreaElement>('admin-text-fi')!.value).toBe('Eteenpäin');
    expect(await sent()).toEqual({});
    expect(byTestId('admin-text-fi')!.lang).toBe('fi');
    expect(byTestId('admin-text-en-shipped')).toBeNull();
    expect(byTestId('admin-text-fi-shipped')!.textContent).toContain('Seuraava');
    await expectNoAxeViolations(document.body);
  });

  it('returns a language to the shipped text and moves focus to its field', async () => {
    await render('common.next', { fi: 'Eteenpäin' });
    byTestId('admin-text-fi-reset')!.click();
    await tick();
    flushSync();
    expect(await sent()).toEqual({ fi: 'Seuraava' });
    expect(document.activeElement).toBe(byTestId('admin-text-fi'));
    expect(byTestId('admin-text-fi-reset')).toBeNull();
  });

  it('says in which language people see a dynamic text that a language does not have, as the form stands', async () => {
    await render('dynamic.appName', { fi: 'Oma kone' });
    expect(byTestId('admin-text-en-instead')!.textContent).toContain('{"language":"Finnish"}');
    expect(byTestId('admin-text-en')!.getAttribute('aria-describedby')).toContain(
      byTestId('admin-text-en-instead')!.id
    );
    expect(byTestId('admin-text-fi-instead')).toBeNull();
    await expectNoAxeViolations(document.body);

    byTestId('admin-text-fi-reset')!.click();
    await tick();
    flushSync();
    expect(byTestId('admin-text-en-instead')).toBeNull();
  });

  it('says nothing of another language for an interface text', async () => {
    await render('common.next', { fi: 'Eteenpäin' });
    expect(byTestId('admin-text-en-instead')).toBeNull();
  });

  it('names the parameters and explains a text with forms', async () => {
    await render('results.count', {});
    expect(byTestId('admin-text-parameters')!.textContent).toContain('{count}');
    expect(byTestId('admin-text-forms')).not.toBeNull();
  });

  it('takes the subject of a mail on one line', async () => {
    await render('accountAccess.signIn.subject', {});
    expect(byTestId('admin-text-en')!.tagName).toBe('INPUT');
  });

  it('says that a stored text breaks a rule, and which', async () => {
    await render('common.greeting', { en: 'Hi' });
    expect(document.body.textContent).toContain('adminApp.texts.editor.brokenStored');
    expect(document.body.textContent).toContain('adminApp.texts.problems.missingParameters');
    await expectNoAxeViolations(document.body);
  });

  it('names the language of a refused text', async () => {
    await render(
      'common.greeting',
      {},
      {
        type: 'invalid',
        errors: [{ locale: 'fi', problems: [{ code: 'missingOther' }] }]
      }
    );
    expect(byTestId('admin-text-errors')!.textContent).toContain('Finnish: adminApp.texts.problems.missingOther');
    await expectNoAxeViolations(document.body);
  });

  it('says that somebody else changed the text', async () => {
    await render('common.next', {}, { type: 'changed', version: '{"en":"Go","fi":null}' });
    expect(byTestId('admin-text-conflict')?.textContent).toContain('editorForm.conflictEditsOnly');
  });

  it('posts only the languages edited, so that another one stays as somebody else left it', async () => {
    await render('common.next', {}, { type: 'changed', version: '{"en":"Go","fi":null}' });
    const field = byTestId<HTMLTextAreaElement>('admin-text-fi')!;
    field.value = 'Eteenpäin';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(await sent()).toEqual({ fi: 'Eteenpäin' });
  });
});
