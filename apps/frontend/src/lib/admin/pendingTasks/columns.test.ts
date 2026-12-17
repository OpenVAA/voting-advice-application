import { PENDING_TASK_KINDS } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { QUEUE_COLUMNS, queueColumns } from './columns';

describe('queueColumns', () => {
  it('shows kind, subject, election, details and waiting time for every kind at once', () => {
    expect(queueColumns(undefined).map(({ id }) => id)).toEqual([
      'kind',
      'subject',
      'election',
      'details',
      'requested'
    ]);
  });

  it.each(PENDING_TASK_KINDS)('puts the kind column first for %s', (kind) => {
    expect(queueColumns(kind)[0].id).toBe('kind');
  });

  it('shows no election column for name changes, which belong to no election', () => {
    expect(queueColumns('name-change').map(({ id }) => id)).toEqual(['kind', 'subject', 'details', 'requested']);
  });

  it('heads a requested-party group by the requested name and its nominations', () => {
    const columns = queueColumns('requested-party');
    expect(columns.find(({ id }) => id === 'subject')?.label).toBe('adminApp.pendingTasks.columns.requestedName');
    expect(columns.find(({ id }) => id === 'details')?.label).toBe('adminApp.pendingTasks.columns.nominations');
  });

  it('has an entry for every kind and gives every column a unique id and a key of this page', () => {
    expect(Object.keys(QUEUE_COLUMNS).sort()).toEqual([...PENDING_TASK_KINDS].sort());
    for (const kind of [undefined, ...PENDING_TASK_KINDS]) {
      const columns = queueColumns(kind);
      expect(new Set(columns.map(({ id }) => id)).size).toBe(columns.length);
      for (const { label } of columns) expect(label).toMatch(/^adminApp\.pendingTasks\.columns\./);
    }
  });
});
