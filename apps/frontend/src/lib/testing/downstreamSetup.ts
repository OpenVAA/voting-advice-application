/**
 * The Vitest set-up file of a downstream's own unit tests, named by `setupFiles` of `vitest.downstream.ts`: it fakes the three contexts the components of `$extension` read, each text answered by its key, and gives jsdom a `matchMedia` and a `ResizeObserver`.
 */

import { vi } from 'vitest';
import { stubMatchMedia } from './matchMedia';
import { installResizeObserver } from './resizeObserver';

function t(key: string): string {
  return key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, darkMode: false }) }));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ video: { hasContent: false }, setRouteTitle: () => undefined })
}));

if (typeof window !== 'undefined') stubMatchMedia();

installResizeObserver();
