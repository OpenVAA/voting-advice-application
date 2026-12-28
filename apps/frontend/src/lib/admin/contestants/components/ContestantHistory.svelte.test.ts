import { flushSync, mount, unmount } from 'svelte';
import { expect, it, vi } from 'vitest';

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t: (key: string, params?: object) => key + JSON.stringify(params ?? ''), locale: 'en' })
}));

const { ContestantHistory } = await import('./index');

it('names the changed fields and leaves out the id of a nomination', () => {
  const entry = { created_at: '2026-12-24T10:00:00Z', actor_email: null, program_name: null, details: {} };
  const component = mount(ContestantHistory, {
    target: document.body,
    props: {
      history: [
        { ...entry, action: 'nominations.write', fields: ['00000000-0000-4000-8000-00000000a001'] },
        { ...entry, action: 'entity.update', fields: ['subtype'] }
      ]
    }
  });
  flushSync();
  const [nomination, details] = [...document.querySelectorAll('li')].map(({ textContent }) => textContent);
  expect(nomination).not.toContain('changedFields');
  expect(details).toContain('changedFields');
  unmount(component);
});

it('names a link by its kind and not as a changed field', () => {
  const entry = { created_at: '2026-12-24T10:00:00Z', actor_email: null, program_name: null, fields: [] };
  const component = mount(ContestantHistory, {
    target: document.body,
    props: {
      history: [
        { ...entry, action: 'link.send', details: { link: 'recovery' } },
        { ...entry, action: 'link.copy', details: { link: 'sign-in' } }
      ]
    }
  });
  flushSync();
  const [reset, signIn] = [...document.querySelectorAll('li')].map(({ textContent }) => textContent);
  expect(reset).toContain('actions.resetSend');
  expect(signIn).toContain('actions.linkCopy');
  expect(`${reset}${signIn}`).not.toContain('changedFields');
  unmount(component);
});

it('names who acted and the program that acted for them', () => {
  const entry = { created_at: '2026-12-24T10:00:00Z', action: 'entity.update', fields: [], details: {} };
  const component = mount(ContestantHistory, {
    target: document.body,
    props: {
      history: [
        { ...entry, actor_email: 'admin@example.test', program_name: null },
        { ...entry, actor_email: 'admin@example.test', program_name: 'Helper' },
        { ...entry, actor_email: null, program_name: 'Helper' }
      ]
    }
  });
  flushSync();
  const actors = [...document.querySelectorAll('[data-testid="admin-contestant-history-actor"]')];
  expect(actors.map(({ textContent }) => textContent)).toEqual([
    'adminApp.contestants.history.actor{"actor":"admin@example.test"}',
    'adminApp.contestants.history.actorThroughProgram{"actor":"admin@example.test","program":"Helper"}',
    'adminApp.contestants.history.unknownActorThroughProgram{"program":"Helper"}'
  ]);
  unmount(component);
});
