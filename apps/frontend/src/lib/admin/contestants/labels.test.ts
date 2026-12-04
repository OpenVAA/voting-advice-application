import { CONTESTANT_AUDIT_ACTIONS } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { FIELD_KEYS, HISTORY_ACTION_KEYS, historyActionKey } from './labels';

describe('HISTORY_ACTION_KEYS', () => {
  it('labels every action the audit log records, and no other', () => {
    expect(Object.keys(HISTORY_ACTION_KEYS).sort()).toEqual([...CONTESTANT_AUDIT_ACTIONS].sort());
  });

  it.each(CONTESTANT_AUDIT_ACTIONS)('gives %s a key of the history actions', (action) => {
    expect(historyActionKey(action)).toMatch(/^adminApp\.contestants\.history\.actions\./);
  });

  it('labels a profile write', () => {
    expect(historyActionKey('profile.write')).toBe('adminApp.contestants.history.actions.profileWrite');
  });

  it('knows no action outside the list, nor a name every object inherits', () => {
    expect(historyActionKey('entity.delete')).toBeUndefined();
    expect(historyActionKey('toString')).toBeUndefined();
  });
});

describe('FIELD_KEYS', () => {
  it.each(['first_name', 'last_name', 'name', 'short_name', 'image', 'color'])(
    'labels the column %s a profile write can name',
    (column) => {
      expect(FIELD_KEYS[column]).toMatch(/^adminApp\.contestants\.fields\./);
    }
  );
});
