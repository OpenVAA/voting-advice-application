// @vitest-environment node
/**
 * `ProjectTheme`, rendered on the server, for what it puts in the page head: the project theme's `<style>` with its CSS interpolated, the preload of an uploaded font's regular face, the link of a stylesheet font, and nothing without a theme and a font.
 */

import { deriveTheme, staticSettings } from '@openvaa/app-shared';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { LIGHT_SELECTOR } from '#lib/utils/color/projectThemeCss.ts';
import ProjectTheme from './ProjectTheme.svelte';
import type { ResolvedTheme } from '@openvaa/app-shared';
import type { ResolvedFont } from '#lib/contexts/app/appCustomization.type.ts';

const THEME: ResolvedTheme = deriveTheme({
  ...staticSettings.colors,
  light: { ...staticSettings.colors.light, primary: '#7a1fa2' }
});

const UPLOAD_FONT: ResolvedFont = {
  source: 'upload',
  family: 'Brand Sans',
  style: 'sans',
  faces: [
    { url: 'https://storage.example/p/project/branding/a.woff2', weight: 400, italic: false },
    { url: 'https://storage.example/p/project/branding/b.woff2', weight: 700, italic: false }
  ],
  preloadUrl: 'https://storage.example/p/project/branding/a.woff2',
  fallback: {
    family: 'Brand Sans Fallback',
    localSources: ['Arial', 'Liberation Sans', 'Helvetica'],
    sizeAdjust: 107.54,
    ascentOverride: 90.08,
    descentOverride: 22.43,
    lineGapOverride: 0
  }
};

const STYLESHEET_FONT: ResolvedFont = {
  source: 'stylesheet',
  family: 'Hosted Sans',
  style: 'sans',
  stylesheetUrl: 'https://fonts.example/hosted.css'
};

/** The elements of `head` that match `pattern`. */
function count(head: string, pattern: RegExp): number {
  return [...head.matchAll(new RegExp(pattern, 'g'))].length;
}

describe('ProjectTheme — the server-rendered head', () => {
  it('emits one project-theme style with the CSS interpolated', () => {
    const { head } = render(ProjectTheme, { props: { theme: THEME } });
    expect(count(head, /<style id="project-theme">/)).toBe(1);
    expect(head).toContain(THEME.light.primary);
    expect(head).toContain(`${LIGHT_SELECTOR}{`);
    expect(head).not.toContain('{css}');
  });

  it('preloads the regular face of an uploaded font once, anonymously', () => {
    const { head } = render(ProjectTheme, { props: { theme: THEME, font: UPLOAD_FONT } });
    const preloads = [...head.matchAll(/<link[^>]*rel="preload"[^>]*>/g)].map((match) => match[0]);
    expect(preloads).toHaveLength(1);
    expect(preloads[0]).toContain('as="font"');
    expect(preloads[0]).toContain('type="font/woff2"');
    expect(preloads[0]).toContain('crossorigin="anonymous"');
    expect(preloads[0]).toContain(`href="${UPLOAD_FONT.preloadUrl}"`);
    expect(count(head, /rel="stylesheet"/)).toBe(0);
    expect(head).toContain("font-family:'Brand Sans Fallback'");
  });

  it('links a stylesheet font and preloads nothing', () => {
    const { head } = render(ProjectTheme, { props: { font: STYLESHEET_FONT } });
    const links = [...head.matchAll(/<link[^>]*rel="stylesheet"[^>]*>/g)].map((match) => match[0]);
    expect(links).toHaveLength(1);
    expect(links[0]).toContain(`href="${STYLESHEET_FONT.stylesheetUrl}"`);
    expect(count(head, /rel="preload"/)).toBe(0);
    expect(count(head, /<style id="project-theme">/)).toBe(1);
  });

  it('emits nothing without a theme and a font', () => {
    const { head } = render(ProjectTheme, { props: {} });
    expect(head.replace(/<!--[^>]*-->/g, '').trim()).toBe('');
  });
});
