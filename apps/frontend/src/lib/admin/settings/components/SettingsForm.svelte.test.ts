/**
 * The form of every group of settings, mounted from the group's description: a control for each setting, the default beside a changed value and the return to it, what contradicts as it is typed, the question before a save with an effect, the conflict, and no axe violation.
 */
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import { APP_SETTING_FIELDS, groupOf, keyOf, SETTINGS_GROUPS } from '../settingsFields';
import { effectiveValue, storedMembersOf } from '../settingsForm';
import type { SettingsReply } from './SettingsForm.type';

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
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/admin/settings'), state: {} } }));
vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn(), goto: vi.fn(), refreshAll: vi.fn() }));

const { SettingsForm } = await import('./index');

const PROJECT = { name: 'Vote', open_for_voters: false, locales: ['en', 'fi'], default_locale: 'en' };

let restoreDialogs: () => void;
let component: ReturnType<typeof mount> | undefined;

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});
afterAll(() => restoreDialogs());
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
});

async function render(
  id: string,
  stored: unknown = {},
  form: SettingsReply | null = null,
  project: Record<string, unknown> = PROJECT
): Promise<void> {
  const group = groupOf(id)!;
  component = mount(SettingsForm, {
    target: document.body,
    props: {
      group,
      form,
      cancelHref: '/admin/settings',
      data: {
        id,
        version: JSON.stringify(storedMembersOf(group, group.store === 'project' ? project : stored)),
        values: Object.fromEntries(
          APP_SETTING_FIELDS.map((field) => [keyOf(field), effectiveValue({ store: 'app' }, field, undefined)])
        ),
        facts: {
          opinionQuestions: 6,
          nominated: { candidate: true, organization: true, alliance: true },
          constituencyGroups: { 'group-1': { en: 'North' } },
          elections: { 'election-1': { en: 'Council' } },
          questions: { 'question-1': { en: 'Age' } }
        },
        unusable: [],
        account: null,
        timeOver: { voters: false, contestants: false }
      }
    }
  });
  flushSync();
  await tick();
}

function byTestId<TElement extends HTMLElement = HTMLElement>(testId: string): TElement | null {
  return document.querySelector<TElement>(`[data-testid="${testId}"]`);
}

function form(): HTMLFormElement {
  return byTestId<HTMLFormElement>('admin-settings-form')!;
}

/** Submit the form, and tell what the Command was given, or nothing when the check stopped the save. */
async function save(): Promise<Record<string, unknown> | undefined> {
  runCommand.mockClear();
  form().dispatchEvent(new SubmitEvent('submit', { cancelable: true, bubbles: true }));
  await tick();
  flushSync();
  return runCommand.mock.calls[0]?.[1] as Record<string, unknown> | undefined;
}

/** The values a save sends. */
async function sent(): Promise<unknown> {
  return (await save())?.values;
}

async function toggle(testId: string): Promise<void> {
  byTestId(testId)!.click();
  flushSync();
  await tick();
}

function effectsDialog(): HTMLDialogElement {
  return byTestId('admin-settings-effects')!.closest('dialog')!;
}

async function type(testId: string, value: string): Promise<void> {
  const input = byTestId<HTMLInputElement>(testId)!;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
  await tick();
}

describe('SettingsForm', () => {
  it.each(SETTINGS_GROUPS.map(({ id }) => id))('shows every setting accessibly: %s', async (id) => {
    await render(id);
    for (const field of groupOf(id)!.fields) {
      const testId = `admin-setting-${keyOf(field)}`;
      expect(byTestId(testId) ?? byTestId(`${testId}-en`), testId).not.toBeNull();
    }
    await expectNoAxeViolations(document.body);
  });

  it('shows the default beside a changed value, and returns to it', async () => {
    await render('matching');
    expect(byTestId('admin-setting-matching.minimumAnswers-default')).toBeNull();
    await type('admin-setting-matching.minimumAnswers', '8');
    expect(await sent()).toEqual({ 'matching.minimumAnswers': 8 });
    expect(byTestId('admin-setting-matching.minimumAnswers-default')?.textContent).toContain('"value":"5"');
    // More answers than there are questions to answer.
    expect(byTestId('admin-setting-matching.minimumAnswers-warning')?.textContent).toContain('minimumAnswers');
    const describedBy = byTestId('admin-setting-matching.minimumAnswers')!.getAttribute('aria-describedby')!.split(' ');
    expect(describedBy).toContain('setting-matching-minimumAnswers-warning');
    expect(describedBy).toContain('setting-matching-minimumAnswers-default');
    expect(describedBy.filter((id) => !document.getElementById(id))).toEqual([]);

    byTestId('admin-setting-matching.minimumAnswers-reset')!.click();
    flushSync();
    await tick();
    await tick();
    expect(await sent()).toEqual({});
    expect(byTestId('admin-setting-matching.minimumAnswers-default')).toBeNull();
    expect(document.activeElement).toBe(byTestId('admin-setting-matching.minimumAnswers'));
  });

  it('keeps each language’s text of a notice', async () => {
    await render('notifications', {
      notifications: { voterApp: { show: true, title: { en: 'Hello' }, content: { en: 'Text' } } }
    });
    await type('admin-setting-notifications.voterApp.title-en', 'Hi');
    expect(await sent()).toMatchObject({ 'notifications.voterApp.title': { en: 'Hi' } });
  });

  it('asks before a save that opens the project to voters', async () => {
    await render('project');
    await toggle('admin-setting-open_for_voters');
    expect(effectsDialog().hasAttribute('open')).toBe(false);
    expect(await save()).toBeUndefined();
    expect(effectsDialog().hasAttribute('open')).toBe(true);
    expect(byTestId('admin-settings-effects')?.textContent).toContain('adminApp.settings.effects.open');
    await expectNoAxeViolations(document.body);
  });

  it('says that somebody else saved the group, and saves over the newer values next', async () => {
    const newer = JSON.stringify([{ path: ['matching', 'minimumAnswers'], value: 6 }]);
    await render('matching', {}, { type: 'changed', version: newer });
    expect(byTestId('admin-settings-conflict')?.textContent).toContain('editorForm.conflictEditsOnly');
    expect(await save()).toMatchObject({ expectedVersion: newer });
  });

  describe('over a newer version', () => {
    function changedTo(project: Record<string, unknown>): SettingsReply {
      return { type: 'changed', version: JSON.stringify(storedMembersOf(groupOf('project')!, project)) };
    }

    it('posts only what the admin edited, so that another setting stays as somebody else left it', async () => {
      await render('project', {}, changedTo({ ...PROJECT, open_for_voters: true }));
      await type('admin-setting-name', 'Vote 2027');
      expect(await sent()).toEqual({ name: 'Vote 2027' });
    });

    it('asks before it closes the project to voters', async () => {
      const open = { ...PROJECT, open_for_voters: true };
      await render('project', {}, changedTo({ ...open, name: 'Renamed' }), open);
      await toggle('admin-setting-open_for_voters');
      expect(await save()).toBeUndefined();
      expect(effectsDialog().hasAttribute('open')).toBe(true);
      expect(byTestId('admin-settings-effects')?.textContent).toContain('adminApp.settings.effects.close');
    });

    it('tells the effects from the newest values', async () => {
      const version = JSON.stringify([
        { path: ['locales'], value: ['en'] },
        { path: ['default_locale'], value: 'en' }
      ]);
      await render('languages', {}, { type: 'changed', version }, { locales: ['en', 'fi'], default_locale: 'en' });
      await toggle('admin-setting-locales-sv');
      const effects = byTestId('admin-settings-effects')!.textContent;
      expect(effects!.match(/localeAdded/g)).toHaveLength(2);
      expect(effects).not.toContain('localeRemoved');
    });
  });

  it('keeps the modes of the entity types that stay, and gives a new one none', async () => {
    await render('access', { contestantApp: { servedEntityTypes: { candidate: { registrationModes: ['code'] } } } });
    await toggle('admin-setting-contestantApp.servedEntityTypes-organization');
    expect(await sent()).toEqual({
      'contestantApp.servedEntityTypes': {
        candidate: { registrationModes: ['code'] },
        organization: { registrationModes: [] }
      }
    });
    expect(byTestId('admin-setting-contestantApp.servedEntityTypes-organization-email')).not.toBeNull();
  });

  it('says that a save would pass the contestant limit', async () => {
    await render('access', {}, { type: 'contestant-limit' });
    expect(document.body.textContent).toContain('adminApp.settings.errors.contestantLimit');
    await expectNoAxeViolations(document.body);
  });

  it('says what is wrong at the setting', async () => {
    await render('contact', {}, { type: 'invalid', errors: [{ field: 'admin.email', code: 'invalid' }] });
    expect(document.body.textContent).toContain('adminApp.settings.errors.email');
  });
});
