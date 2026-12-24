/**
 * The form of every group of settings, mounted from the group's description: a control for each setting, the default beside a changed value and the return to it, what contradicts as it is typed, the question before a save with an effect, the conflict, and no axe violation.
 */
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { APP_SETTING_FIELDS, groupOf, keyOf, SETTINGS_GROUPS } from '../settingsFields';
import { effectiveValue, storedMembersOf } from '../settingsForm';
import type { SettingsReply } from '#lib/server/admin/settingsPages.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en', track: vi.fn() }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false, locale: 'en', locales: ['en'] })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({ getLayoutContext: () => ({}) }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/admin/settings'), state: {} } }));
vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn(), goto: vi.fn(), refreshAll: vi.fn() }));
vi.mock('$app/forms', () => ({ enhance: () => ({ destroy: () => undefined }) }));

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

async function render(id: string, stored: unknown = {}, form: SettingsReply | null = null): Promise<void> {
  const group = groupOf(id)!;
  component = mount(SettingsForm, {
    target: document.body,
    props: {
      group,
      form,
      cancelHref: '/admin/settings',
      data: {
        id,
        version: JSON.stringify(storedMembersOf(group, group.store === 'project' ? PROJECT : stored)),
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
        account: null
      }
    }
  });
  flushSync();
  await tick();
}

function byTestId<TElement extends HTMLElement = HTMLElement>(testId: string): TElement | null {
  return document.querySelector<TElement>(`[data-testid="${testId}"]`);
}

function posted(): Record<string, unknown> {
  return JSON.parse(document.querySelector<HTMLInputElement>('input[name="values"]')!.value);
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
    expect(posted()['matching.minimumAnswers']).toBe(8);
    expect(byTestId('admin-setting-matching.minimumAnswers-default')?.textContent).toContain('"value":"5"');
    // More answers than there are questions to answer.
    expect(byTestId('admin-setting-matching.minimumAnswers-warning')?.textContent).toContain('minimumAnswers');

    byTestId('admin-setting-matching.minimumAnswers-reset')!.click();
    flushSync();
    await tick();
    await tick();
    expect(posted()['matching.minimumAnswers']).toBe(5);
    expect(byTestId('admin-setting-matching.minimumAnswers-default')).toBeNull();
    expect(document.activeElement).toBe(byTestId('admin-setting-matching.minimumAnswers'));
  });

  it('keeps each language’s text of a notice', async () => {
    await render('notifications', {
      notifications: { voterApp: { show: true, title: { en: 'Hello' }, content: { en: 'Text' } } }
    });
    await type('admin-setting-notifications.voterApp.title-en', 'Hi');
    expect(posted()['notifications.voterApp.title']).toEqual({ en: 'Hi' });
  });

  it('asks before a save that opens the project to voters', async () => {
    await render('project');
    byTestId('admin-setting-open_for_voters')!.click();
    flushSync();
    await tick();
    expect(byTestId('admin-settings-effects')?.textContent).toContain('adminApp.settings.effects.open');
    await expectNoAxeViolations(document.body);
  });

  it('says that somebody else saved the group, and saves over the newer values next', async () => {
    const newer = JSON.stringify([{ path: ['matching', 'minimumAnswers'], value: 6 }]);
    await render('matching', {}, { type: 'changed', version: newer });
    expect(byTestId('admin-settings-conflict')).not.toBeNull();
    expect(document.querySelector<HTMLInputElement>('input[name="expectedVersion"]')!.value).toBe(newer);
  });

  it('says what is wrong at the setting', async () => {
    await render('contact', {}, { type: 'invalid', errors: [{ field: 'admin.email', code: 'invalid' }] });
    expect(document.body.textContent).toContain('adminApp.settings.errors.email');
  });
});
