import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearSupportDraft, newSupportDraft, readSupportDraft, writeSupportDraft } from './supportDraft';

/**
 * The support draft: kept per project in the tab's session storage, cleared once a ticket is filed, and harmless when storage is refused.
 */

const PROJECT_A = '00000000-0000-4000-8000-00000000000a';
const PROJECT_B = '00000000-0000-4000-8000-00000000000b';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

afterEach(() => {
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe('the support draft', () => {
  it('round-trips per project', () => {
    const draft = {
      category: 'results' as const,
      message: 'Line\n  two',
      replyEmail: 'a@example.org',
      clientToken: crypto.randomUUID(),
      startedAt: 1_000_000,
      attempted: { category: 'other' as const, message: 'Line', replyEmail: 'a@example.org' }
    };

    writeSupportDraft(PROJECT_A, draft);

    expect(readSupportDraft(PROJECT_A)).toEqual(draft);
    expect(sessionStorage.getItem(`openvaa:support-draft:${PROJECT_A}`)).not.toBeNull();
  });

  it('tells a removed reply address from an untouched one', () => {
    const untouched = { ...newSupportDraft(), message: 'Hello' };
    const removed = { ...untouched, replyEmail: '' };

    writeSupportDraft(PROJECT_A, untouched);
    writeSupportDraft(PROJECT_B, removed);

    expect(readSupportDraft(PROJECT_A)).toStrictEqual(untouched);
    expect(readSupportDraft(PROJECT_B)).toStrictEqual(removed);
  });

  it('keeps two projects apart', () => {
    writeSupportDraft(PROJECT_A, { ...newSupportDraft(), message: 'A' });
    writeSupportDraft(PROJECT_B, { ...newSupportDraft(), message: 'B' });

    expect(readSupportDraft(PROJECT_A).message).toBe('A');
    expect(readSupportDraft(PROJECT_B).message).toBe('B');
  });

  it('starts empty with a new client token, and a cleared draft gets another', () => {
    const first = readSupportDraft(PROJECT_A);
    expect(first).toMatchObject({ message: '' });
    expect(first.clientToken).toMatch(UUID);

    writeSupportDraft(PROJECT_A, { ...first, message: 'Hello' });
    clearSupportDraft(PROJECT_A);

    const next = readSupportDraft(PROJECT_A);
    expect(next.message).toBe('');
    expect(next.clientToken).toMatch(UUID);
    expect(next.clientToken).not.toBe(first.clientToken);
  });

  it.each([
    ['a blank message', { message: ' \n', startedAt: 1_000 }],
    ['no start', { startedAt: undefined }],
    ['a start that is not a number', { startedAt: '1000' }],
    ['a start in the future', { startedAt: 5_000_001 }]
  ])('begins a stored draft with %s now, and keeps the rest', (_, change) => {
    vi.spyOn(Date, 'now').mockReturnValue(5_000_000);
    const draft = { message: 'Hello', replyEmail: 'a@example.org', clientToken: crypto.randomUUID(), ...change };
    sessionStorage.setItem(`openvaa:support-draft:${PROJECT_A}`, JSON.stringify(draft));

    expect(readSupportDraft(PROJECT_A)).toEqual({ ...draft, startedAt: 5_000_000 });
  });

  it('drops a malformed record of what was last sent, and keeps the rest', () => {
    const draft = { ...newSupportDraft(), message: 'Hello' };
    sessionStorage.setItem(
      `openvaa:support-draft:${PROJECT_A}`,
      JSON.stringify({ ...draft, attempted: { category: 'nope', message: 'Hello', replyEmail: '' } })
    );

    expect(readSupportDraft(PROJECT_A)).toEqual(draft);
  });

  it('reads a malformed stored draft as an empty one', () => {
    sessionStorage.setItem(`openvaa:support-draft:${PROJECT_A}`, '{"message": 42, "category": "nope"');

    const draft = readSupportDraft(PROJECT_A);

    expect(draft.message).toBe('');
    expect(draft.clientToken).toMatch(UUID);
  });

  it('keeps working when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });

    const draft = readSupportDraft(PROJECT_A);
    expect(draft).toMatchObject({ message: '' });
    expect(draft.clientToken).toMatch(UUID);
    expect(() => writeSupportDraft(PROJECT_A, { ...draft, message: 'x' })).not.toThrow();
    expect(() => clearSupportDraft(PROJECT_A)).not.toThrow();
    expect(setItem).toHaveBeenCalled();
  });
});
