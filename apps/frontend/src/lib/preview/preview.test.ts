import { describe, expect, it } from 'vitest';
import { previewReason } from './preview';

const OPEN = { access: { underMaintenance: false, contestantApp: true } } as Parameters<typeof previewReason>[2];
const MAINTENANCE = { access: { underMaintenance: true, contestantApp: true } } as typeof OPEN;
const NO_CONTESTANTS = { access: { underMaintenance: false, contestantApp: false } } as typeof OPEN;

const GRANT = { by: 'grant', adminHref: '/admin' } as const;

describe('previewReason', () => {
  it('answers nothing for a visitor who does not preview, whatever is closed', () => {
    expect(previewReason(null, 'voter', MAINTENANCE)).toBeUndefined();
    expect(previewReason(undefined, 'contestant', NO_CONTESTANTS)).toBeUndefined();
  });

  it('answers nothing while the public sees the app too', () => {
    expect(previewReason({ ...GRANT, voterAppOpen: true }, 'voter', OPEN)).toBeUndefined();
    expect(previewReason({ ...GRANT, voterAppOpen: false }, 'contestant', OPEN)).toBeUndefined();
    expect(previewReason({ ...GRANT, voterAppOpen: true }, 'voter', NO_CONTESTANTS)).toBeUndefined();
  });

  it('answers maintenance before the closing of the app itself', () => {
    expect(previewReason({ ...GRANT, voterAppOpen: false }, 'voter', MAINTENANCE)).toBe('maintenance');
    expect(previewReason({ ...GRANT, voterAppOpen: true }, 'contestant', MAINTENANCE)).toBe('maintenance');
  });

  it('answers closed for the app the public may not see', () => {
    expect(previewReason({ ...GRANT, voterAppOpen: false }, 'voter', OPEN)).toBe('closed');
    expect(previewReason({ ...GRANT, voterAppOpen: true }, 'contestant', NO_CONTESTANTS)).toBe('closed');
  });
});
