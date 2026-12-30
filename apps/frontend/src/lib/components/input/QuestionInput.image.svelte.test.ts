/**
 * `QuestionInput` with an image question: the question's `maxUploadBytes` is the input's size limit only when it is a number, and any other stored value leaves the input's own limit of 20 MB.
 */

import { DataRoot, ImageQuestion, QUESTION_TYPE } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CustomData } from '@openvaa/app-shared';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: (key: string, params?: Record<string, unknown>) => (params ? `${key}:${JSON.stringify(params)}` : key),
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const QuestionInput = (await import('./QuestionInput.svelte')).default;

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

/** The megabytes the info line of an image question with this custom data names. */
function limitShown(customData: unknown): unknown {
  const question = new ImageQuestion({
    data: {
      id: 'question-image',
      type: QUESTION_TYPE.Image,
      name: 'Image',
      categoryId: 'X',
      customData: customData as CustomData['Question']
    },
    root: new DataRoot()
  });
  target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(QuestionInput, { target, props: { question } });
  flushSync();
  const shown = /components\.input\.imageInfo:(\{[^}]*\})/.exec(target.textContent ?? '');
  return shown && JSON.parse(shown[1]).maxFilesize;
}

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

describe('QuestionInput with an image question', () => {
  it('names the question’s own limit', () => {
    expect(limitShown({ maxUploadBytes: 2 * 1024 * 1024 })).toBe('2');
  });

  it.each([
    ['no limit', {}],
    ['a null limit', { maxUploadBytes: null }],
    ['a limit that is not a number', { maxUploadBytes: '1048576' }]
  ])('names 20 MB for a question with %s', (_, customData) => {
    expect(limitShown(customData)).toBe('20');
  });
});
