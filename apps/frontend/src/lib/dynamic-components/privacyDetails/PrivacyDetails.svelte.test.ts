import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PrivacyDetails from './PrivacyDetails.svelte';
import type { PrivacyDetailsProps } from './PrivacyDetails.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t: (key: string, params?: Record<string, string>) => (params ? `${key} ${Object.values(params).join(' ')}` : key),
    translate: (value?: Record<string, string>) => value?.en ?? ''
  })
}));

let teardown: (() => void) | undefined;

afterEach(() => {
  teardown?.();
  teardown = undefined;
});

function render(props: PrivacyDetailsProps): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(PrivacyDetails, { target, props });
  flushSync();
  teardown = () => {
    unmount(component);
    target.remove();
  };
  return target;
}

function part(root: HTMLElement, name: string): Element | null {
  return root.querySelector(`[data-testid="privacy-details-${name}"]`);
}

describe('PrivacyDetails', () => {
  it('shows no controller section and the generic authority line with nothing stored', () => {
    const root = render({ settings: {}, audience: 'voter', analyticsActive: false });
    expect(part(root, 'controller')).toBeNull();
    expect(part(root, 'processor-hosting')).not.toBeNull();
    expect(part(root, 'rights')?.textContent).toContain('privacy.details.authorityGeneric');
  });

  it('names the controller, the address, the officer, the own processors and the linked authority', () => {
    const root = render({
      settings: {
        privacy: {
          controllerName: 'Example Association',
          contactEmail: 'privacy@example.org',
          dataProtectionOfficer: 'Dana Doe',
          supervisoryAuthority: 'Office of the Data Protection Ombudsman',
          supervisoryAuthorityUrl: 'https://tietosuoja.fi',
          processors: { en: 'Hosting: AWS, Stockholm.' }
        }
      },
      audience: 'voter',
      analyticsActive: true
    });
    const controller = part(root, 'controller')?.textContent;
    expect(controller).toContain('Example Association');
    expect(controller).toContain('privacy@example.org');
    expect(controller).toContain('Dana Doe');
    expect(part(root, 'processor-analytics')).not.toBeNull();
    expect(part(root, 'processors')?.textContent).toContain('Hosting: AWS, Stockholm.');
    expect(root.querySelector('a')?.getAttribute('href')).toBe('https://tietosuoja.fi');
  });

  it('tells a contestant of AI processing when the setting is on', () => {
    const root = render({
      settings: { privacy: { aiProcessing: true } },
      audience: 'contestant',
      analyticsActive: false
    });
    expect(part(root, 'processor-ai')).not.toBeNull();
  });
});
