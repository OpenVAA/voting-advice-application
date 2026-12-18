import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearSupportDraft, readSupportDraft, writeSupportDraft } from './supportDraft';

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
      clientToken: crypto.randomUUID()
    };

    writeSupportDraft(PROJECT_A, draft);

    expect(readSupportDraft(PROJECT_A)).toEqual(draft);
    expect(sessionStorage.getItem(`openvaa:support-draft:${PROJECT_A}`)).not.toBeNull();
  });

  it('keeps two projects apart', () => {
    writeSupportDraft(PROJECT_A, { message: 'A', replyEmail: '', clientToken: crypto.randomUUID() });
    writeSupportDraft(PROJECT_B, { message: 'B', replyEmail: '', clientToken: crypto.randomUUID() });

    expect(readSupportDraft(PROJECT_A).message).toBe('A');
    expect(readSupportDraft(PROJECT_B).message).toBe('B');
  });

  it('starts empty with a new client token, and a cleared draft gets another', () => {
    const first = readSupportDraft(PROJECT_A);
    expect(first).toMatchObject({ message: '', replyEmail: '' });
    expect(first.clientToken).toMatch(UUID);

    writeSupportDraft(PROJECT_A, { ...first, message: 'Hello' });
    clearSupportDraft(PROJECT_A);

    const next = readSupportDraft(PROJECT_A);
    expect(next.message).toBe('');
    expect(next.clientToken).toMatch(UUID);
    expect(next.clientToken).not.toBe(first.clientToken);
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
    expect(draft).toMatchObject({ message: '', replyEmail: '' });
    expect(draft.clientToken).toMatch(UUID);
    expect(() => writeSupportDraft(PROJECT_A, { ...draft, message: 'x' })).not.toThrow();
    expect(() => clearSupportDraft(PROJECT_A)).not.toThrow();
    expect(setItem).toHaveBeenCalled();
  });
});
