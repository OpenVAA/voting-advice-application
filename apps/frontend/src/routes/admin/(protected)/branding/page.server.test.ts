/**
 * The branding route: the load passes an admitted caller to the branding load and answers anyone else without a call; every action runs the branding gate before the form is read, answers its refusal unchanged, and maps the action logic's result to a success or a `fail` with its status.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const writer = { projectId: '00000000-0000-4000-8000-0000000000aa' };
  return {
    writer,
    createAdminWriter: vi.fn(() => writer),
    requireBrandingEditor: vi.fn(),
    loadBranding: vi.fn(),
    saveColors: vi.fn(),
    saveFont: vi.fn(),
    saveImage: vi.fn(),
    removeImage: vi.fn(),
    reset: vi.fn(),
    savePartnerLogo: vi.fn(),
    movePartnerLogo: vi.fn(),
    removePartnerLogo: vi.fn(),
    removePartnerLogoImage: vi.fn(),
    savePageHero: vi.fn(),
    removePageHero: vi.fn()
  };
});

vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: mocks.createAdminWriter }));
vi.mock('#lib/server/branding/requireBrandingEditor.ts', () => ({
  requireBrandingEditor: mocks.requireBrandingEditor
}));
vi.mock('#lib/server/branding/loadBranding.ts', () => ({ loadBranding: mocks.loadBranding }));
vi.mock('#lib/server/branding/brandingActions.ts', () => ({
  saveColors: mocks.saveColors,
  saveFont: mocks.saveFont,
  saveImage: mocks.saveImage,
  removeImage: mocks.removeImage,
  reset: mocks.reset
}));
vi.mock('#lib/server/branding/partnerLogoActions.ts', () => ({
  savePartnerLogo: mocks.savePartnerLogo,
  movePartnerLogo: mocks.movePartnerLogo,
  removePartnerLogo: mocks.removePartnerLogo,
  removePartnerLogoImage: mocks.removePartnerLogoImage
}));
vi.mock('#lib/server/branding/pageHeroActions.ts', () => ({
  savePageHero: mocks.savePageHero,
  removePageHero: mocks.removePageHero
}));

const { actions, load } = await import('./+page.server');

type ActionName = keyof typeof actions;

/** The actions the route declares. */
const ACTIONS = Object.keys(actions) as Array<ActionName>;

/** The actions the page posts, each named as the action logic it calls. */
const NAMES = [
  'saveColors',
  'saveFont',
  'saveImage',
  'removeImage',
  'reset',
  'savePartnerLogo',
  'movePartnerLogo',
  'removePartnerLogo',
  'removePartnerLogoImage',
  'savePageHero',
  'removePageHero'
] as const;

/** Run an action with a form, recording when the form is read. */
function run(name: ActionName, order: Array<string> = []) {
  const form = new FormData();
  form.set('expectedVersion', 'v1');
  const event = {
    fetch,
    locals: {},
    request: {
      formData: async () => {
        order.push('formData');
        return form;
      }
    }
  };
  return { form, result: actions[name](event as unknown as Parameters<(typeof actions)[ActionName]>[0]) };
}

beforeEach(() => {
  for (const mock of Object.values(mocks)) if (typeof mock === 'function') mock.mockReset();
  mocks.createAdminWriter.mockImplementation(() => mocks.writer);
});

describe('the branding load', () => {
  it('answers a caller the layout does not admit with mayEdit false and makes no call', async () => {
    const event = { fetch, locals: {}, parent: async () => ({ admitted: false }) };
    expect(await load(event as unknown as Parameters<typeof load>[0])).toEqual({ mayEdit: false, loadFailed: false });
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
    expect(mocks.loadBranding).not.toHaveBeenCalled();
  });

  it('answers what the branding load answers for an admitted caller', async () => {
    const data = { mayEdit: true, loadFailed: true };
    mocks.loadBranding.mockResolvedValue(data);
    const event = { fetch, locals: {}, parent: async () => ({ admitted: true }) };
    expect(await load(event as unknown as Parameters<typeof load>[0])).toBe(data);
    expect(mocks.loadBranding).toHaveBeenCalledWith(expect.objectContaining({ writer: mocks.writer }));
  });
});

describe('the branding actions', () => {
  it('are the ones the page posts', () => {
    expect(ACTIONS.sort()).toEqual([...NAMES].sort());
  });

  it.each(NAMES)(
    '%s runs the gate before the form is read, and answers its refusal without reading it',
    async (name) => {
      if (!(name in actions)) throw new Error(`no ${name} action`);
      const order: Array<string> = [];
      const denial = { status: 403, data: { type: 'forbidden' } };
      mocks.requireBrandingEditor.mockImplementation(async () => {
        order.push('gate');
        return denial;
      });
      expect(await run(name, order).result).toBe(denial);
      expect(order).toEqual(['gate']);
      expect(mocks.createAdminWriter).not.toHaveBeenCalled();
      expect(mocks[name]).not.toHaveBeenCalled();
    }
  );

  it.each(NAMES)(
    '%s passes the writer, its project and the form to the action logic and answers its success',
    async (name) => {
      if (!(name in actions)) throw new Error(`no ${name} action`);
      mocks.requireBrandingEditor.mockResolvedValue(undefined);
      const success = { type: 'saved', notice: 'colorsSaved', version: 'v2' };
      mocks[name].mockResolvedValue({ ok: true, data: success });
      const { form, result } = run(name);
      expect(await result).toEqual(success);
      expect(mocks[name]).toHaveBeenCalledWith({ writer: mocks.writer, projectId: mocks.writer.projectId, form });
    }
  );

  it.each([
    [400, { type: 'contrast', failures: [] }],
    [403, { type: 'forbidden' }],
    [409, { type: 'changed' }],
    [500, { type: 'error' }]
  ])('answers a refusal of the action logic as fail(%i)', async (status, data) => {
    mocks.requireBrandingEditor.mockResolvedValue(undefined);
    mocks.saveColors.mockResolvedValue({ ok: false, status, data });
    expect(await run('saveColors').result).toMatchObject({ status, data });
  });
});
