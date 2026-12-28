/**
 * The pages of the mass mails on the server: who may read them, the address of the search a mail goes to, what a save stores and refuses, and what the sending actions answer.
 */
import { log } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { controlMailing, loadMailing, loadMailings, previewMailing, saveMailing, startMailing } from './mailingPages';
import type { MailingWriter } from './mailingPages';

const ADMIN = { admitted: true, permissions: null };
const MAILING = { id: 'm', entity_type: 'candidate', status: 'draft', updated_at: 'v2', group: { ids: 3 } };

const writer = {
  listMailings: vi.fn(),
  getMailing: vi.fn(),
  getProjectSettings: vi.fn(),
  saveMailing: vi.fn(),
  stopMailing: vi.fn(),
  previewMailing: vi.fn(),
  startMailing: vi.fn()
};
const asWriter = writer as unknown as MailingWriter;

beforeEach(() => {
  for (const mock of Object.values(writer)) mock.mockReset();
  writer.getMailing.mockResolvedValue({ type: 'success', mailing: MAILING });
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
});

function formOf(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

describe('the loads', () => {
  it('read nothing for a caller who is not admitted, and refuse one without the permission', async () => {
    expect(await loadMailing(asWriter, { admitted: false, permissions: null }, 'm')).toBeNull();
    expect(
      (await loadMailings(asWriter, { admitted: false, permissions: null }, new URLSearchParams())).rows
    ).toBeNull();
    await expect(loadMailing(asWriter, { admitted: true, permissions: ['feedback.read'] }, 'm')).rejects.toMatchObject({
      status: 403
    });
    expect(writer.getMailing).not.toHaveBeenCalled();
  });

  it('give the address of the search a mail goes to, and none for chosen contestants', async () => {
    expect((await loadMailing(asWriter, ADMIN, 'm'))?.search).toBeNull();
    const group = { query: 'oak', filters: { unanswered: 'all', confirmed: false } };
    writer.getMailing.mockResolvedValue({ type: 'success', mailing: { ...MAILING, group } });
    const search = new URLSearchParams((await loadMailing(asWriter, ADMIN, 'm'))?.search ?? '');
    expect(Object.fromEntries(search)).toEqual({ q: 'oak', unanswered: 'all', confirmed: 'no' });
  });

  it.each([
    ['sending', 'suspended', true],
    ['sending', 'archived', true],
    ['sending', 'active', false],
    ['sent', 'suspended', false]
  ])('tell a mailing that is %s in a project that is %s as paused: %s', async (status, projectStatus, paused) => {
    writer.getMailing.mockResolvedValue({ type: 'success', mailing: { ...MAILING, status } });
    writer.getProjectSettings.mockResolvedValue({ type: 'success', project: { status: projectStatus } });
    expect((await loadMailing(asWriter, ADMIN, 'm'))?.paused).toBe(paused);
  });

  it('answer 404 for a mailing the project does not have', async () => {
    writer.getMailing.mockResolvedValue({ type: 'not-found' });
    await expect(loadMailing(asWriter, ADMIN, 'm')).rejects.toMatchObject({ status: 404 });
  });

  it('count the pages of the list', async () => {
    writer.listMailings.mockResolvedValue({ type: 'success', list: { total: 51, rows: [] } });
    expect(await loadMailings(asWriter, ADMIN, new URLSearchParams('page=2'))).toMatchObject({ page: 2, pageCount: 2 });
  });
});

describe('saveMailing', () => {
  const texts = { en: { subject: 'Hi', body: 'Text' }, fi: { subject: ' ', body: '' } };
  function save(templates: unknown) {
    const form = formOf({ templates: JSON.stringify(templates), expectedVersion: 'v1' });
    return saveMailing(asWriter, 'm', form, ['en', 'fi']);
  }

  it('stores the languages that something is written in', async () => {
    writer.saveMailing.mockResolvedValue({ type: 'success' });
    expect(await save(texts)).toEqual({ type: 'saved' });
    expect(writer.saveMailing).toHaveBeenCalledWith('m', { en: texts.en }, 'v1');
  });

  it('answers the stored version when somebody else saved first', async () => {
    writer.saveMailing.mockResolvedValue({ type: 'changed' });
    expect(await save(texts)).toMatchObject({ status: 409, data: { type: 'changed', version: 'v2' } });
  });

  it('says that the mail was sent since the form was loaded', async () => {
    writer.saveMailing.mockResolvedValue({ type: 'changed' });
    writer.getMailing.mockResolvedValue({ type: 'success', mailing: { ...MAILING, status: 'sending' } });
    expect(await save(texts)).toMatchObject({ status: 409, data: { type: 'started' } });
  });

  it.each([
    ['a language the project does not have', { sv: texts.en }],
    ['a subject that is too long', { en: { subject: 'x'.repeat(201), body: 'Text' } }],
    ['another shape', { en: 'Hi' }]
  ])('refuses %s', async (_what, templates) => {
    expect(await save(templates)).toMatchObject({ status: 400 });
    expect(writer.saveMailing).not.toHaveBeenCalled();
  });
});

describe('the sending', () => {
  it('starts what was confirmed and passes on why it was refused', async () => {
    writer.startMailing.mockResolvedValueOnce({ type: 'success', recipients: 7 });
    const form = formOf({ digest: 'd', updatedAt: 'v', recipients: '7' });
    expect(await startMailing(asWriter, 'm', form)).toEqual({ type: 'started', recipients: 7 });
    expect(writer.startMailing).toHaveBeenCalledWith('m', { digest: 'd', updated_at: 'v', recipients: 7 });
    writer.startMailing.mockResolvedValueOnce({ type: 'refused', reason: 'changed' });
    expect(await startMailing(asWriter, 'm', form)).toMatchObject({ status: 422, data: { reason: 'changed' } });
    writer.startMailing.mockResolvedValueOnce({ type: 'failure', status: 403 });
    expect(await startMailing(asWriter, 'm', form)).toMatchObject({ status: 403 });
    expect(await startMailing(asWriter, 'm', formOf({}))).toMatchObject({ status: 400 });
    expect(await startMailing(asWriter, 'm', formOf({ digest: 'd', updatedAt: 'v' }))).toMatchObject({ status: 400 });
  });

  it('previews the copy of the recipient asked for', async () => {
    writer.previewMailing.mockResolvedValue({ type: 'success', preview: { recipients: 1 } });
    expect(await previewMailing(asWriter, 'm', formOf({ recipient: '4' }))).toMatchObject({ type: 'preview' });
    expect(writer.previewMailing).toHaveBeenCalledWith('m', 4);
    expect(await previewMailing(asWriter, 'm', formOf({ recipient: '-1' }))).toMatchObject({ status: 400 });
  });

  it('says that a mailing to stop has ended', async () => {
    writer.stopMailing.mockResolvedValueOnce({ type: 'success' }).mockResolvedValueOnce({ type: 'changed' });
    expect(await controlMailing(asWriter, 'm', 'stop')).toEqual({ type: 'done' });
    expect(await controlMailing(asWriter, 'm', 'stop')).toMatchObject({ status: 409 });
  });
});
