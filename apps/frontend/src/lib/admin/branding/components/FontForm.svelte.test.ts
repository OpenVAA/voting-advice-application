/**
 * `FontForm.svelte`: the font group of the branding editor. What the form sends is read from the DOM through `FormData`, as the browser would submit it.
 *
 * The context's `t` returns its key followed by its parameters.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { recordSend, submitForm } from '../brandingSend.testUtils';
import type { BrandingFontSummary } from '../brandingAction.type';
import type { FontFormProps } from './FontForm.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return 'en';
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t,
    get locale() {
      return 'en';
    },
    darkMode: false
  })
}));

const { FontForm } = await import('./index');

const KEY = 'adminApp.branding.font';
const VERSION = '7f2c1d40-0000-4000-8000-000000000002';
const FACES = ['regular', 'bold', 'italic', 'boldItalic'];

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;
let recorded = recordSend();

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(font: BrandingFontSummary | null, props: Partial<FontFormProps> = {}) {
  target = document.body.appendChild(document.createElement('div'));
  recorded = recordSend();
  component = mount(FontForm, {
    target,
    props: {
      font,
      pending: false,
      version: VERSION,
      send: recorded.send,
      ...props
    } as FontFormProps
  });
  flushSync();
}

/** Render the form on a `font` that can be replaced, as reloaded page data replaces it. */
function renderReloadable(font: BrandingFontSummary | null): (next: BrandingFontSummary | null) => void {
  target = document.body.appendChild(document.createElement('div'));
  const props = $state({ font, pending: false, version: VERSION, send: recorded.send });
  component = mount(FontForm, { target, props });
  flushSync();
  return (next) => {
    props.font = next;
    flushSync();
  };
}

function form(): HTMLFormElement {
  const element = target.querySelector('form');
  if (!element) throw new Error('The form is not rendered');
  return element;
}

function posted(): Record<string, string> {
  return Object.fromEntries(
    [...new FormData(form())].filter(([, value]) => typeof value === 'string').map(([name, value]) => [name, value])
  ) as Record<string, string>;
}

function input(name: string): HTMLInputElement | null {
  return form().querySelector<HTMLInputElement>(`input[name="${name}"]:not([type="radio"])`);
}

function choose(name: string, value: string): void {
  const radio = form().querySelector<HTMLInputElement>(`input[type="radio"][name="${name}"][value="${value}"]`);
  if (!radio) throw new Error(`No radio ${name} has the value ${value}`);
  radio.click();
  flushSync();
}

function save(): HTMLButtonElement {
  const button = form().querySelector<HTMLButtonElement>('button[type="submit"]');
  if (!button) throw new Error('The Save button is not rendered');
  return button;
}

function textOf(element: Element | null | undefined): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

function describedText(element: Element): string {
  return (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => textOf(document.getElementById(id)))
    .join(' ');
}

describe('the upload source', () => {
  it('is chosen with no stored font, with four woff2 inputs of which Regular is required', async () => {
    render(null);
    for (const name of FACES) {
      const file = input(name);
      expect(file?.type).toBe('file');
      expect(file?.getAttribute('accept')).toBe('.woff2,font/woff2');
      expect(file?.labels?.length).toBe(1);
      expect(describedText(file!)).toContain(`${KEY}.files.info{"size":"2 MB"}`);
    }
    expect(input('regular')?.required).toBe(true);
    expect(input('bold')?.required).toBe(false);
    expect(describedText(input('bold')!)).toContain(`${KEY}.files.boldInfo`);
    expect(input('stylesheetUrl')).toBeNull();
    const values = posted();
    expect(values.fontSource).toBe('upload');
    expect(values.fontStyle).toBe('sans');
    expect(input('family')?.required).toBe(true);
    expect(input('family')?.maxLength).toBe(100);
    await expectNoAxeViolations(target);
  });

  it('does not require Regular while an upload font is stored, and keeps its name and style', () => {
    render({ source: 'upload', family: 'Source Serif 4', style: 'serif', faces: 2 });
    expect(input('regular')?.required).toBe(false);
    const values = posted();
    expect(values.family).toBe('Source Serif 4');
    expect(values.fontStyle).toBe('serif');
    expect(values.fontSource).toBe('upload');
  });

  it('stops requiring Regular once an upload font is stored', () => {
    const reload = renderReloadable(null);
    expect(input('regular')?.required).toBe(true);
    reload({ source: 'upload', family: 'Source Serif 4', style: 'serif', faces: 1 });
    expect(input('regular')?.required).toBe(false);
  });

  it('requires Regular again once a stylesheet replaces the upload font', () => {
    const reload = renderReloadable({ source: 'upload', family: 'Source Serif 4', style: 'serif', faces: 1 });
    reload({ source: 'stylesheet', family: 'Inter', style: 'sans', stylesheetUrl: 'https://fonts.example/inter.css' });
    expect(input('regular')?.required).toBe(true);
  });
});

describe('the stylesheet source', () => {
  it('shows a required https URL and the privacy note instead of the files', async () => {
    render(null);
    choose('fontSource', 'stylesheet');
    for (const name of FACES) expect(input(name)).toBeNull();
    const url = input('stylesheetUrl');
    expect(url?.type).toBe('url');
    expect(url?.required).toBe(true);
    expect(url?.getAttribute('pattern')).toBe('https://.*');
    expect(describedText(url!)).toContain(`${KEY}.stylesheet.info`);
    expect(textOf(form())).toContain(`${KEY}.stylesheet.privacy`);
    expect(posted().fontSource).toBe('stylesheet');
    await expectNoAxeViolations(target);
  });

  it('starts on the stored stylesheet, prefilled', () => {
    render({ source: 'stylesheet', family: 'Inter', style: 'sans', stylesheetUrl: 'https://fonts.example/inter.css' });
    expect(posted().fontSource).toBe('stylesheet');
    expect(input('stylesheetUrl')?.value).toBe('https://fonts.example/inter.css');
    expect(posted().family).toBe('Inter');
  });
});

describe('Save', () => {
  it('sends the font of the chosen source, an upload with the files chosen for it', () => {
    render({ source: 'upload', family: 'Source Serif 4', style: 'serif', faces: 2 });
    submitForm(form());
    choose('fontSource', 'stylesheet');
    const url = input('stylesheetUrl')!;
    url.value = 'https://fonts.example/a.css';
    url.dispatchEvent(new Event('input', { bubbles: true }));
    submitForm(form());
    const shared = { family: 'Source Serif 4', style: 'serif' };
    expect(recorded.sent.map(({ payload }) => payload)).toEqual([
      { font: { source: 'upload', ...shared, files: {} }, expectedVersion: VERSION },
      {
        font: { source: 'stylesheet', ...shared, stylesheetUrl: 'https://fonts.example/a.css' },
        expectedVersion: VERSION
      }
    ]);
  });

  it('is the form submit, not blocked by default', () => {
    render(null);
    expect(textOf(save())).toContain(`${KEY}.save`);
    expect(save().getAttribute('aria-disabled')).toBeNull();
  });

  it('is blocked and described by the reason while one is given, and a press focuses it', async () => {
    const reason = document.body.appendChild(document.createElement('div'));
    reason.id = 'invalid-stored';
    reason.tabIndex = -1;
    reason.textContent = 'The stored theme is invalid';
    try {
      render(null, { blockedReasonId: 'invalid-stored' });
      expect(save().getAttribute('aria-disabled')).toBe('true');
      expect(save().getAttribute('aria-describedby')).toContain('invalid-stored');
      save().click();
      flushSync();
      await tick();
      expect(document.activeElement).toBe(reason);
      expect(recorded.sent).toEqual([]);
    } finally {
      reason.remove();
    }
  });

  it('marks the form busy while pending', () => {
    render(null, { pending: true });
    expect(form().getAttribute('aria-busy')).toBe('true');
  });
});

describe('the issues of a refused save', () => {
  /** Give a file input a chosen file. */
  function chooseFile(name: string): void {
    Object.defineProperty(input(name), 'files', { value: [new File(['x'], `${name}.woff2`)] });
  }

  function renderWithIssues(): (paths: Array<string>) => void {
    target = document.body.appendChild(document.createElement('div'));
    const props = $state<FontFormProps>({ font: null, pending: false, version: VERSION, send: recorded.send });
    component = mount(FontForm, { target, props });
    flushSync();
    return (paths) => {
      props.issues = paths.map((path) => ({ path, message: `Refused ${path}` }));
      flushSync();
    };
  }

  it('are shown at the name and at the nth chosen file, and the first field takes focus', async () => {
    const refuse = renderWithIssues();
    chooseFile('regular');
    chooseFile('boldItalic');
    refuse(['font.faces.1', 'font.family']);
    expect(describedText(input('family')!)).toContain('adminApp.branding.errors.fontFamily');
    expect(input('boldItalic')?.getAttribute('aria-invalid')).toBe('true');
    expect(describedText(input('boldItalic')!)).toContain('adminApp.branding.errors.fontFace');
    expect(input('bold')?.getAttribute('aria-invalid')).toBeNull();
    expect(document.activeElement).toBe(input('family'));
    expect(target.querySelector('[data-testid="branding-other-issues"]')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('are listed above Save by path and English message where they concern no field', () => {
    const refuse = renderWithIssues();
    refuse(['font.metrics.ascent']);
    const listed = target.querySelector('[data-testid="branding-other-issues"]');
    expect(textOf(listed)).toBe('font.metrics.ascent: Refused font.metrics.ascent');
    expect(textOf(listed?.querySelector('[lang="en"]'))).toBe('Refused font.metrics.ascent');
  });
});
