import { describe, expect, it } from 'vitest';
import { appPreviewReason, previewHeaders } from './preview';

const OPEN = { access: { underMaintenance: false, contestantApp: true } } as Parameters<typeof appPreviewReason>[2];
const MAINTENANCE = { access: { underMaintenance: true, contestantApp: true } } as typeof OPEN;
const NO_CONTESTANTS = { access: { underMaintenance: false, contestantApp: false } } as typeof OPEN;

const GRANT = { by: 'grant', adminHref: '/admin' } as const;

describe('appPreviewReason', () => {
  it('answers nothing for a visitor who does not preview, whatever is closed', () => {
    expect(appPreviewReason(null, 'voter', MAINTENANCE)).toBeUndefined();
    expect(appPreviewReason(undefined, 'contestant', NO_CONTESTANTS)).toBeUndefined();
  });

  it('answers nothing while the public sees the app too', () => {
    expect(appPreviewReason({ ...GRANT, voterAppOpenWithoutPreview: true }, 'voter', OPEN)).toBeUndefined();
    expect(appPreviewReason({ ...GRANT, voterAppOpenWithoutPreview: false }, 'contestant', OPEN)).toBeUndefined();
    expect(appPreviewReason({ ...GRANT, voterAppOpenWithoutPreview: true }, 'voter', NO_CONTESTANTS)).toBeUndefined();
  });

  it('answers maintenance before the closing of the app itself', () => {
    expect(appPreviewReason({ ...GRANT, voterAppOpenWithoutPreview: false }, 'voter', MAINTENANCE)).toBe('maintenance');
    expect(appPreviewReason({ ...GRANT, voterAppOpenWithoutPreview: true }, 'contestant', MAINTENANCE)).toBe(
      'maintenance'
    );
  });

  it('answers for a visitor with a preview link as for one with a grant', () => {
    expect(appPreviewReason({ by: 'link', voterAppOpenWithoutPreview: false }, 'voter', OPEN)).toBe('closed');
    expect(appPreviewReason({ by: 'link', voterAppOpenWithoutPreview: true }, 'voter', MAINTENANCE)).toBe(
      'maintenance'
    );
    expect(appPreviewReason({ by: 'link', voterAppOpenWithoutPreview: true }, 'voter', OPEN)).toBeUndefined();
  });

  it('answers closed for the app the public may not see', () => {
    expect(appPreviewReason({ ...GRANT, voterAppOpenWithoutPreview: false }, 'voter', OPEN)).toBe('closed');
    expect(appPreviewReason({ ...GRANT, voterAppOpenWithoutPreview: true }, 'contestant', NO_CONTESTANTS)).toBe(
      'closed'
    );
  });
});

describe('previewHeaders', () => {
  it('carries a value that can be a secret, and nothing else', () => {
    expect(previewHeaders('a'.repeat(64))).toEqual({ 'x-openvaa-preview': 'a'.repeat(64) });
    expect(previewHeaders(undefined)).toEqual({});
    expect(previewHeaders('short')).toEqual({});
    expect(previewHeaders(`${'a'.repeat(40)}\r\nx: y`)).toEqual({});
  });
});
