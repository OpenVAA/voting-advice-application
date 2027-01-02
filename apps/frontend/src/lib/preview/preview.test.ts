import { describe, expect, it } from 'vitest';
import { ROUTE } from '#lib/routes/route.ts';
import { appPreviewReason, previewHeaders, previewOfPage } from './preview';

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

  it('answers nothing for the Contestant App to a visitor with a preview link, which opens the Voter App alone', () => {
    const link = { by: 'link', voterAppOpenWithoutPreview: false } as const;
    expect(appPreviewReason(link, 'contestant', NO_CONTESTANTS)).toBeUndefined();
    expect(appPreviewReason(link, 'contestant', MAINTENANCE)).toBeUndefined();
  });
});

describe('previewOfPage', () => {
  const preview = { ...GRANT, voterAppOpenWithoutPreview: false };

  it('names the app of the page and why the public does not see it', () => {
    expect(previewOfPage(preview, ROUTE.Home, OPEN)).toEqual({ app: 'voter', reason: 'closed' });
    expect(previewOfPage(preview, ROUTE.ContestantAppHelp, NO_CONTESTANTS)).toEqual({
      app: 'contestant',
      reason: 'closed'
    });
    expect(previewOfPage(preview, null, MAINTENANCE)).toEqual({ app: 'voter', reason: 'maintenance' });
  });

  it('answers nothing where the public sees the page too, and for everybody else', () => {
    expect(previewOfPage(preview, ROUTE.ContestantAppHelp, OPEN)).toBeUndefined();
    expect(previewOfPage(null, ROUTE.Home, MAINTENANCE)).toBeUndefined();
  });

  it.each([ROUTE.AdminAppHome, ROUTE.AdminAppLogin, ROUTE.AuthConfirm])('answers nothing on %s', (routeId) => {
    expect(previewOfPage(preview, routeId, MAINTENANCE)).toBeUndefined();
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
