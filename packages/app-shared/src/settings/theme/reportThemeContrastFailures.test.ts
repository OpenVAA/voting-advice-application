import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { reportThemeContrastFailures } from './reportThemeContrastFailures';
import type { ThemeColorInput } from './themeInput.schema';

const LIGHT: ThemeColorInput = {
  primary: '#2546a8',
  secondary: '#666666',
  accent: '#0a716b',
  neutral: '#333333',
  'base-100': '#ffffff',
  warning: '#a82525',
  tint: '#d1ebee'
};

/** A light primary that fails 'primary' on 'base-100' at 4.09:1. */
const FAILING_PRIMARY = '#5a7ad0';

describe('reportThemeContrastFailures', () => {
  const schema = z.object({ colors: z.any().superRefine(reportThemeContrastFailures) });

  it('adds one issue per failing pair at the failing scheme', () => {
    const result = schema.safeParse({ colors: { light: { ...LIGHT, primary: FAILING_PRIMARY } } });
    expect(result.success).toBe(false);
    const paths = result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
    expect(paths.length).toBeGreaterThan(1);
    expect(paths.every((path) => path === 'colors.light')).toBe(true);
  });

  it('adds nothing for input that fails the shape check', () => {
    expect(schema.safeParse({ colors: { light: { ...LIGHT, primary: 'red' } } }).success).toBe(true);
  });
});
