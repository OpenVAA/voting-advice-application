/**
 * `QuestionInfo`, mounted against a fake app context beside a real `DrawerHost`, for what it shows and the tracking events it sends: the extended-info button while interactive info is on, whose drawer sends an event when it opens and when one of its sections is expanded or collapsed, else the basic info expander, which sends one when it is expanded and collapsed.
 *
 * Messages are their keys.
 */

import { OBJECT_TYPE } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';
import type { QuestionInfoProps } from './QuestionInfo.type';

const { track, settings } = vi.hoisted(() => ({
  track: vi.fn(),
  settings: { interactiveInfo: true }
}));

vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    track,
    get appSettings() {
      return { questions: { interactiveInfo: { enabled: settings.interactiveInfo } } };
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

stubMatchMedia();

const { DrawerHost, drawerHost } = await import('#lib/components/modal/drawerHost/index.ts');
const { QuestionInfo } = await import('./index');

const SECTION = '[data-testid="voter-questions-info-section-0"] button';

/** A question fixture: the component and those below it read plain properties only. */
function question(info: string, customData: Record<string, unknown> = {}): QuestionInfoProps['question'] {
  return {
    objectType: OBJECT_TYPE.SingleChoiceOrdinalQuestion,
    id: 'q1',
    text: 'A question',
    info,
    customData
  } as unknown as QuestionInfoProps['question'];
}

let restoreDialogs: () => void;
let target: HTMLElement;
let components: Array<ReturnType<typeof mount>> = [];

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

beforeEach(() => {
  settings.interactiveInfo = true;
  track.mockClear();
});

afterEach(() => {
  drawerHost.close();
  flushSync();
  for (const component of components) unmount(component);
  components = [];
  target.remove();
});

function render(subject: QuestionInfoProps['question']): void {
  target = document.body.appendChild(document.createElement('div'));
  components = [
    mount(DrawerHost, { target }),
    mount(QuestionInfo, { target, props: { question: subject, 'data-testid': 'basic-info' } })
  ];
  flushSync();
}

function press(selector: string): void {
  const button = target.querySelector<HTMLButtonElement>(selector);
  expect(button, selector).not.toBeNull();
  button!.click();
  flushSync();
}

describe('QuestionInfo', () => {
  it('tracks the opening of the extended info and its sections by title', () => {
    render(question('Some info', { infoSections: [{ title: 'Background', content: 'Content' }] }));
    expect(target.querySelector('[data-testid="basic-info"]')).toBeNull();

    press('[data-testid="voter-questions-popup-info-button"]');
    expect(track.mock.calls).toEqual([['questionExtendedInfo_open']]);

    press(SECTION);
    press(SECTION);
    expect(track.mock.calls.slice(1)).toEqual([
      ['questionExtendedInfo_expandSection', { title: 'Background' }],
      ['questionExtendedInfo_collapseSection', { title: 'Background' }]
    ]);
  });

  it('tracks the basic info as it is expanded and collapsed while interactive info is off', () => {
    settings.interactiveInfo = false;
    render(question('Some info'));
    expect(target.querySelector('[data-testid="voter-questions-popup-info-button"]')).toBeNull();

    press('[data-testid="basic-info"] button');
    press('[data-testid="basic-info"] button');
    expect(track.mock.calls).toEqual([['questionInfo_expand'], ['questionInfo_collapse']]);
  });

  it('shows and tracks nothing for a question with no info', () => {
    render(question(''));
    expect(target.querySelector('button[data-testid], [data-testid="basic-info"]')).toBeNull();
    expect(track).not.toHaveBeenCalled();
  });
});
