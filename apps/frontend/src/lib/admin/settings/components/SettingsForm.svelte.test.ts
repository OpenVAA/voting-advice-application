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

const { runCommand, track } = vi.hoisted(() => ({
  runCommand: vi.fn(async (_name: string, _payload: unknown): Promise<unknown> => undefined),
  track: vi.fn()
}));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en', track: vi.fn() }) }));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({ t, locale: 'en', track, commands: fakeAdminCommands(runCommand) })
}));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false, locale: 'en', locales: ['en'] })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({ getLayoutContext: () => ({}) }));
vi.mock('$app/state', () => ({
  page: { url: new URL('http://localhost/admin/settings'), state: {}, data: {} }
}));
vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn(), goto: vi.fn(), refreshAll: vi.fn() }));

const { SettingsForm } = await import('./index');

const PROJECT = { name: 'Vote', open_for_voters: false, locales: ['en', 'fi'], default_locale: 'en' };
const SAVED = { type: 'success', status: 200, data: { type: 'saved' } };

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
  runCommand.mockReset();
  track.mockClear();
});

/** The stored members of a group, as JSON. */
function versionOf(id: string, stored: unknown, project: Record<string, unknown>): string {
  const group = groupOf(id)!;
  return JSON.stringify(storedMembersOf(group, group.store === 'project' ? project : stored));
}

/** Mount the form of all groups, with one group opened. */
async function render(
  id: string | undefined,
  stored: unknown = {},
  form: SettingsReply | null = null,
  project: Record<string, unknown> = PROJECT,
  timeOver = { voters: false, contestants: false }
): Promise<void> {
  component = mount(SettingsForm, {
    target: document.body,
    props: {
      form,
      cancelHref: '/admin',
      data: {
        groups: SETTINGS_GROUPS.map((group) => ({
          id: group.id,
          version: versionOf(group.id, stored, project),
          unusable: []
        })),
        values: Object.fromEntries(
          APP_SETTING_FIELDS.map((field) => [keyOf(field), effectiveValue({ store: 'app' }, field, undefined)])
        ),
        facts: {
          opinionQuestions: 6,
          nominated: { candidate: true, organization: true, alliance: true },
          nominable: ['candidate', 'organization'],
          constituencyGroups: { 'group-1': { en: 'North' } },
          elections: { 'election-1': { en: 'Council' } },
          questions: { 'question-1': { en: 'Age' } }
        },
        account: null,
        timeOver
      }
    }
  });
  flushSync();
  await tick();
  if (id && byTestId(`admin-settings-group-${id}-toggle`)?.getAttribute('aria-expanded') === 'false')
    await toggle(`admin-settings-group-${id}-toggle`);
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

type SentGroup = { group: string; values: unknown; expectedVersion: string };

/** The groups that a save was recorded for, once the Command has answered. */
async function trackedGroups(): Promise<Array<unknown>> {
  await vi.waitFor(() => expect(runCommand.mock.results[0]?.type).toBe('return'));
  await tick();
  return track.mock.calls.map(([name, attributes]) => [name, attributes.group]);
}

/** The groups a save sends. */
async function sentGroups(): Promise<Array<SentGroup>> {
  return ((await save())?.groups ?? []) as Array<SentGroup>;
}

/** The values a save sends of its first group. */
async function sent(): Promise<unknown> {
  return (await sentGroups())[0]?.values;
}

function openGroups(): Array<string> {
  return SETTINGS_GROUPS.map(({ id }) => id).filter(
    (id) => byTestId(`admin-settings-group-${id}-toggle`)?.getAttribute('aria-expanded') === 'true'
  );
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
    expect((await sentGroups()).filter(({ values }) => Object.keys(values as object).length > 0)).toEqual([]);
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
    await render('matching', {}, { type: 'changed', versions: { matching: newer } });
    expect(byTestId('admin-settings-conflict')?.textContent).toContain('editorForm.conflictEditsOnly');
    await type('admin-setting-matching.minimumAnswers', '8');
    expect(await sentGroups()).toMatchObject([{ group: 'matching', expectedVersion: newer }]);
  });

  describe('over a newer version', () => {
    function changedTo(project: Record<string, unknown>): SettingsReply {
      return { type: 'changed', versions: { project: versionOf('project', {}, project) } };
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
      await render(
        'languages',
        {},
        { type: 'changed', versions: { languages: version } },
        { ...PROJECT, locales: ['en', 'fi'], default_locale: 'en' }
      );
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

  it('says what is wrong at the setting, whose group it opens', async () => {
    await render(undefined, {}, { type: 'invalid', errors: [{ field: 'admin.email', code: 'invalid' }] });
    expect(openGroups()).toEqual(['contact']);
    expect(document.body.textContent).toContain('adminApp.settings.errors.email');
  });

  it('folds every group until it is opened, and opens or folds all together', async () => {
    await render(undefined);
    expect(openGroups()).toEqual([]);
    expect(byTestId('admin-setting-matching.minimumAnswers')).toBeNull();
    await toggle('admin-settings-fold-all');
    expect(openGroups()).toEqual(SETTINGS_GROUPS.map(({ id }) => id));
    await toggle('admin-settings-fold-all');
    expect(openGroups()).toEqual([]);
  });

  it('saves the edits of several groups together, each against its own version', async () => {
    runCommand.mockResolvedValue(SAVED);
    await render('matching');
    await type('admin-setting-matching.minimumAnswers', '8');
    await toggle('admin-settings-group-project-toggle');
    await type('admin-setting-name', 'Vote 2027');
    // The edit of a folded group is kept.
    await toggle('admin-settings-group-matching-toggle');
    expect(byTestId('admin-settings-edited')?.textContent).toContain('adminApp.settings.list.edited');
    expect(await sentGroups()).toEqual([
      { group: 'project', values: { name: 'Vote 2027' }, expectedVersion: versionOf('project', {}, PROJECT) },
      {
        group: 'matching',
        values: { 'matching.minimumAnswers': 8 },
        expectedVersion: versionOf('matching', {}, PROJECT)
      }
    ]);
    expect(await trackedGroups()).toEqual([
      ['adminSettings_saved', 'project'],
      ['adminSettings_saved', 'matching']
    ]);
  });

  it('records no saved group for a refused save, nor for a save with nothing edited', async () => {
    await render('matching');
    await type('admin-setting-matching.minimumAnswers', '8');
    expect(await sentGroups()).toHaveLength(1);
    expect(await trackedGroups()).toEqual([]);
    unmount(component!);
    document.body.replaceChildren();

    runCommand.mockResolvedValue(SAVED);
    await render('matching');
    expect(await sentGroups()).toHaveLength(SETTINGS_GROUPS.length);
    expect(await trackedGroups()).toEqual([]);
  });

  it('says in the project and access groups which app’s time is over', async () => {
    await render('project', {}, null, PROJECT, { voters: true, contestants: false });
    expect(byTestId('admin-settings-timeOver-voters')).not.toBeNull();
    expect(byTestId('admin-settings-timeOver-contestants')).toBeNull();
  });

  it('leaves the settings a search finds, open under their group, and keeps an edit it hides', async () => {
    await render('matching');
    await type('admin-setting-matching.minimumAnswers', '8');
    await type('admin-settings-search', 'adminApp.settings.fields.project.name');
    expect(openGroups()).toEqual(['project']);
    expect(byTestId('admin-setting-name')).not.toBeNull();
    expect(byTestId('admin-settings-found')?.textContent).toContain('"count":1');
    expect(await sent()).toEqual({ 'matching.minimumAnswers': 8 });

    await type('admin-settings-search', 'no such setting');
    expect(byTestId('admin-settings-none')).not.toBeNull();
    await toggle('admin-settings-show-all');
    expect(byTestId('admin-settings-none')).toBeNull();
  });

  it('leaves the settings that have another value than the default', async () => {
    await render(undefined, { matching: { minimumAnswers: 3 } });
    await toggle('admin-settings-changed-only');
    expect(byTestId<HTMLInputElement>('admin-settings-changed-only')?.checked).toBe(true);
    expect(openGroups()).toEqual(['matching']);
    expect(byTestId('admin-setting-matching.minimumAnswers')).not.toBeNull();
    expect(byTestId('admin-setting-matching.organizationMatching')).toBeNull();
  });
});
