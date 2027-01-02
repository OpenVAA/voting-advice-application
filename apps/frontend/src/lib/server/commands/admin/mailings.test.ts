/**
 * The Commands on the mails to many contestants: whom a draft is started for, what a save stores and refuses, and what the sending answers.
 *
 * @vitest-environment node
 */
import { log } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runTestCommand } from '#lib/testing/adminCommands.testUtils.ts';
import type { AdminCommandName } from './index';

const ID = '11111111-1111-4111-8111-111111111111';
const CONTESTANT = '22222222-2222-4222-8222-222222222222';
const DRAFT = { id: ID, status: 'draft', updated_at: 'v2' };

const writer = {
  createMailing: vi.fn(),
  getMailing: vi.fn(),
  saveMailing: vi.fn(),
  previewMailing: vi.fn(),
  testMailing: vi.fn(),
  startMailing: vi.fn(),
  stopMailing: vi.fn(),
  continueMailing: vi.fn(),
  deleteMailing: vi.fn()
};

function run(name: AdminCommandName, payload: object) {
  return runTestCommand(name, payload, { writer });
}

beforeEach(() => {
  for (const mock of Object.values(writer)) mock.mockReset();
  writer.getMailing.mockResolvedValue({ type: 'success', mailing: DRAFT });
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
});

describe('createMailing', () => {
  it('starts a draft for the contestants chosen, each once, or for what a search finds', async () => {
    writer.createMailing.mockResolvedValue({ type: 'success', id: ID });
    const chosen = { entityType: 'candidate', ids: [CONTESTANT, CONTESTANT] };
    expect(await run('createMailing', { recipients: chosen })).toMatchObject({ data: { type: 'created', id: ID } });
    expect(writer.createMailing).toHaveBeenLastCalledWith('candidate', expect.objectContaining({ ids: [CONTESTANT] }));
    await run('createMailing', { recipients: { query: 'entityType=organization&q=oak' } });
    expect(writer.createMailing).toHaveBeenLastCalledWith('organization', expect.objectContaining({ q: 'oak' }));
  });
});

describe('saveMailing', () => {
  const texts = { en: { subject: 'Hi', body: 'Text' }, fi: { subject: ' ', body: '' } };

  function save(templates: unknown) {
    return run('saveMailing', { id: ID, expectedVersion: 'v1', templates });
  }

  it('stores the languages that something is written in', async () => {
    writer.saveMailing.mockResolvedValue({ type: 'success' });
    expect(await save(texts)).toMatchObject({ type: 'success', data: { type: 'saved' } });
    expect(writer.saveMailing).toHaveBeenCalledWith(ID, { en: texts.en }, 'v1');
  });

  it('answers the stored version when somebody else saved first', async () => {
    writer.saveMailing.mockResolvedValue({ type: 'changed' });
    expect(await save(texts)).toMatchObject({ status: 409, data: { type: 'changed', version: 'v2' } });
  });

  it('says that the mail was sent since the form was loaded', async () => {
    writer.saveMailing.mockResolvedValue({ type: 'changed' });
    writer.getMailing.mockResolvedValue({ type: 'success', mailing: { ...DRAFT, status: 'sending' } });
    expect(await save(texts)).toMatchObject({ status: 409, data: { type: 'started' } });
  });

  it.each([
    ['a language the project does not have', { xx: texts.en }],
    ['a subject that is too long', { en: { subject: 'x'.repeat(201), body: 'Text' } }],
    ['another shape', { en: 'Hi' }]
  ])('refuses %s', async (_what, templates) => {
    expect(await save(templates)).toMatchObject({ status: 400 });
    expect(writer.saveMailing).not.toHaveBeenCalled();
  });
});

describe('the sending', () => {
  const preview = { digest: 'd', updated_at: 'v', recipients: 7 };

  it('starts what was confirmed and passes on why it was refused', async () => {
    writer.startMailing.mockResolvedValueOnce({ type: 'success', recipients: 7 });
    expect(await run('startMailing', { id: ID, preview })).toMatchObject({ data: { type: 'started', recipients: 7 } });
    expect(writer.startMailing).toHaveBeenCalledWith(ID, preview);
    writer.startMailing.mockResolvedValueOnce({ type: 'refused', reason: 'changed' });
    expect(await run('startMailing', { id: ID, preview })).toMatchObject({ status: 422, data: { reason: 'changed' } });
    writer.startMailing.mockResolvedValueOnce({ type: 'failure', status: 403 });
    expect(await run('startMailing', { id: ID, preview })).toMatchObject({ status: 403 });
  });

  it('starts nothing without what was confirmed', async () => {
    expect(await run('startMailing', { id: ID })).toMatchObject({ status: 400 });
    expect(await run('startMailing', { id: ID, preview: { ...preview, recipients: undefined } })).toMatchObject({
      status: 400
    });
    expect(writer.startMailing).not.toHaveBeenCalled();
  });

  it('previews and tests the copy of the recipient asked for', async () => {
    writer.previewMailing.mockResolvedValue({ type: 'success', preview: { recipients: 1 } });
    expect(await run('previewMailing', { id: ID, recipient: 4 })).toMatchObject({ data: { type: 'preview' } });
    expect(writer.previewMailing).toHaveBeenCalledWith(ID, 4);
    expect(await run('previewMailing', { id: ID, recipient: -1 })).toMatchObject({ status: 400 });
    writer.testMailing.mockResolvedValue({ type: 'success', email: 'admin@example.com' });
    expect(await run('testMailing', { id: ID, recipient: 4 })).toMatchObject({
      data: { type: 'tested', email: 'admin@example.com' }
    });
  });

  it.each(['stopMailing', 'continueMailing', 'deleteMailing'] as const)(
    '%s says when the mailing is no longer in the state it is for',
    async (name) => {
      writer[name].mockResolvedValueOnce({ type: 'success' }).mockResolvedValueOnce({ type: 'changed' });
      expect(await run(name, { id: ID })).toMatchObject({ data: { type: 'done' } });
      expect(await run(name, { id: ID })).toMatchObject({ status: 409, data: { type: 'changed' } });
      expect(writer[name]).toHaveBeenCalledWith(ID);
    }
  );
});
