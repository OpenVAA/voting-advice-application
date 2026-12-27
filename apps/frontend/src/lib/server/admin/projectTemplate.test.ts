import { describe, expect, it, vi } from 'vitest';
import { categoryRow, copy, GROUPS, projectWriter, questionRow, row } from './projectCopy.testUtils';
import { projectTemplateSource, publishProjectTemplate } from './projectTemplate';
import type { AdminWriter } from '#lib/api/adminWriter.ts';
import type { Content } from './projectCopy.testUtils';

describe('a template', () => {
  const PROJECT = '00000000-0000-4000-8000-000000000001';

  /** A writer of the project that keeps what is published and gives it back as the database does. */
  function templateWriter(content: Content) {
    let stored: { version: number; content: unknown } | undefined;
    return {
      ...projectWriter(content),
      projectId: PROJECT,
      writeProjectTemplate: vi.fn(async (_id: string, _description: string, template: typeof stored) => {
        stored = JSON.parse(JSON.stringify(template));
        return { type: 'success' };
      }),
      getProjectTemplate: vi.fn(async () => (stored ? { type: 'success', template: stored } : { type: 'not-found' }))
    };
  }

  function publish(writer: object) {
    return publishProjectTemplate(writer as AdminWriter, 'A national election');
  }

  function sourceOf(writer: object) {
    return projectTemplateSource(writer as AdminWriter, PROJECT);
  }

  it('is copied from as the project it was taken from', async () => {
    const content: Content = {
      rows: {
        ...GROUPS,
        elections: [row('from', 'council', { name: { en: 'Council' }, constituency_group_ids: ['from-towns'] })],
        organizations: [row('from', 'greens', { name: { en: 'Greens' } })]
      },
      categories: [categoryRow('from', 'economy')],
      questions: [questionRow('from', 'taxes', 'economy', { election_ids: ['from-council'] })],
      settings: { elections: { startFromConstituencyGroup: 'from-towns' } },
      texts: { 'a.b': { en: 'Hello' } }
    };
    const parts = ['structure', 'questions', 'settings', 'organizations', 'texts'] as const;
    const writer = templateWriter(content);
    expect(await publish(writer)).toEqual({ type: 'success' });
    const template = await sourceOf(writer);
    if (template.type !== 'success') throw new Error(template.type);
    expect(writer.writeProjectTemplate).toHaveBeenCalledExactlyOnceWith(
      PROJECT,
      'A national election',
      expect.anything()
    );
    const [fromProject, fromTemplate] = [projectWriter({}), projectWriter({})];
    const expected = await copy(projectWriter(content), fromProject, ...parts);
    expect(expected.map(({ outcome }) => outcome.type)).not.toContain('failed');
    expect(await copy(template.source, fromTemplate, ...parts)).toEqual(expected);
    for (const write of ['importProject', 'saveAppSettings', 'saveTextOverrides'] as const)
      expect(fromTemplate[write].mock.calls).toEqual(fromProject[write].mock.calls);
  });

  it('holds nothing that belongs to the project alone', async () => {
    const writer = templateWriter({
      settings: {
        access: { voterApp: true },
        admin: { email: 'own@example.org' },
        analytics: { consentMode: 'required' },
        header: { showHelp: true },
        notifications: { voterApp: { show: true } },
        survey: { linkTemplate: 'https://example.org/survey', showIn: ['frontpage'] },
        testConditions: { conditions: [] }
      }
    });
    await publish(writer);
    const [, , template] = writer.writeProjectTemplate.mock.calls[0];
    expect(template?.content).toMatchObject({ settings: { header: { showHelp: true } } });
    expect(Object.keys((template!.content as { settings: object }).settings)).toEqual(['header']);
    const columns = writer.listCollectionRows.mock.calls.flatMap(([, read]: Array<unknown>) => read);
    expect(columns).not.toContain('answers');
  });

  it('tells that a row has an image, and not where', async () => {
    const image = { path: 'the/path.png', alt: { en: 'The text' } };
    const writer = templateWriter({
      rows: { organizations: [row('from', 'greens', { name: { en: 'Greens' }, image })] }
    });
    expect(await publish(writer)).toEqual({ type: 'success' });
    expect(JSON.stringify(writer.writeProjectTemplate.mock.calls)).not.toMatch(/the\/path|The text/);
    const template = await sourceOf(writer);
    if (template.type !== 'success') throw new Error(template.type);
    const [{ outcome }] = await copy(template.source, projectWriter({}), 'organizations');
    expect(outcome).toMatchObject({ type: 'copied', imageCount: 1 });
  });

  it('is not published when a row could not be copied, and names every such row', async () => {
    const writer = templateWriter({
      rows: { constituencies: [row('from', null, { name: { en: 'X' } })] },
      categories: [categoryRow('from', 'economy')],
      questions: [questionRow('from', null, 'economy')]
    });
    expect(await publish(writer)).toEqual({
      type: 'refusedRows',
      items: [
        { kind: 'constituency', id: 'from-null', code: 'missing_external_id' },
        { kind: 'question', id: 'from-null', code: 'missing_external_id' }
      ]
    });
    expect(writer.writeProjectTemplate).not.toHaveBeenCalled();
  });

  it('is not copied from in another version or shape', async () => {
    const writer = templateWriter({});
    expect(await sourceOf(writer)).toEqual({ type: 'not-found' });
    writer.getProjectTemplate.mockResolvedValueOnce({ type: 'success', template: { version: 0, content: {} } });
    expect(await sourceOf(writer)).toEqual({ type: 'outdated' });
    writer.getProjectTemplate.mockResolvedValueOnce({ type: 'success', template: { version: 1, content: {} } });
    expect(await sourceOf(writer)).toEqual({ type: 'outdated' });
  });

  it('is not copied from when a row lacks a column that a copy reads', async () => {
    const writer = templateWriter({
      rows: { elections: [row('from', 'council', { name: { en: 'Council' } })] },
      categories: [categoryRow('from', 'economy')]
    });
    await publish(writer);
    expect((await sourceOf(writer)).type).toBe('success');
    const [, , published] = writer.writeProjectTemplate.mock.calls[0];
    type Rows = Record<string, unknown>;
    const lacking: Array<(content: { rows: Record<string, Array<Rows>>; categories: Array<Rows> }) => void> = [
      ({ rows }) => delete rows.elections[0].subtype,
      ({ categories }) => delete categories[0].subtype
    ];
    for (const remove of lacking) {
      const template = structuredClone(published!);
      remove(template.content as Parameters<typeof remove>[0]);
      writer.getProjectTemplate.mockResolvedValueOnce({ type: 'success', template });
      expect(await sourceOf(writer)).toEqual({ type: 'outdated' });
    }
  });
});
