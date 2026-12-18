/**
 * `StoredFontSchema` — the stored shape of a project's branding font.
 *
 * Covers the two sources and their exclusivity, the weight rules of an upload (400 and 700 in normal style, or one variable face covering 400-700; italics optional; no two faces for the same weight and style), the face path pattern, the https-only stylesheet URL, the family character set, and one unknown-key rejection per nesting level.
 */

import { describe, expect, it } from 'vitest';
import { StoredFontSchema } from './storedFont.schema';

const PROJECT = '00000000-0000-0000-0000-000000000001';
const FILE_A = '1b4e28ba-2fa1-11d2-883f-0016d3cca427';
const FILE_B = '6fa459ea-ee8a-3ca4-894e-db77e160355e';
const FILE_C = 'a8098c1a-f86e-11da-bd1a-00112444be1e';
function pathOf(file: string): string {
  return `${PROJECT}/project/branding/${file}.woff2`;
}

const METRICS = { unitsPerEm: 2048, ascent: 1984, descent: -494, lineGap: 0, xWidthAvg: 984 };

function upload(faces: Array<Record<string, unknown>>, extra: Record<string, unknown> = {}) {
  return { source: 'upload', family: 'Brand Sans', style: 'sans', faces, metrics: METRICS, ...extra };
}

const REGULAR = { path: pathOf(FILE_A), weight: 400 };
const BOLD = { path: pathOf(FILE_B), weight: 700 };

function issuesOf(value: unknown) {
  const result = StoredFontSchema.safeParse(value);
  return result.success ? [] : result.error.issues;
}

describe('StoredFontSchema: uploads', () => {
  it('accepts 400 and 700 in normal style', () => {
    const input = upload([REGULAR, BOLD]);
    const result = StoredFontSchema.safeParse(input);
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.success && result.data).toEqual(input);
  });

  it('accepts optional italics beside 400 and 700', () => {
    expect(issuesOf(upload([{ path: pathOf(FILE_C), weight: 400, italic: true }, REGULAR, BOLD]))).toEqual([]);
  });

  it('refuses 400 alone, at `faces`', () => {
    const issues = issuesOf(upload([REGULAR]));
    expect(issues).toHaveLength(1);
    expect(issues[0]?.path).toEqual(['faces']);
    expect(issues[0]?.message).toMatch(/400 and 700/);
  });

  it('refuses 400 and 700 when the 700 is italic only', () => {
    const issues = issuesOf(upload([REGULAR, { ...BOLD, italic: true }]));
    expect(issues.map((issue) => issue.path)).toEqual([['faces']]);
  });

  it('accepts one variable face covering 100-900', () => {
    expect(issuesOf(upload([{ path: pathOf(FILE_A), weight: { min: 100, max: 900 } }]))).toEqual([]);
  });

  it('refuses a variable face that does not cover 400', () => {
    const issues = issuesOf(upload([{ path: pathOf(FILE_A), weight: { min: 500, max: 900 } }]));
    expect(issues.map((issue) => issue.path)).toEqual([['faces']]);
    expect(issues[0]?.message).toMatch(/variable face covering 400-700/);
  });

  it('refuses a variable range whose minimum exceeds its maximum', () => {
    const issues = issuesOf(upload([{ path: pathOf(FILE_A), weight: { min: 800, max: 300 } }]));
    expect(issues.some((issue) => issue.path.join('.') === 'faces.0.weight')).toBe(true);
  });

  it('refuses two 400 normal faces as duplicates', () => {
    const issues = issuesOf(upload([REGULAR, { path: pathOf(FILE_C), weight: 400 }, BOLD]));
    expect(issues.map((issue) => issue.path)).toEqual([['faces', 1]]);
    expect(issues[0]?.message).toMatch(/same weight and style/);
  });

  it('refuses a static normal face whose weight a variable normal face already covers', () => {
    const issues = issuesOf(upload([{ path: pathOf(FILE_A), weight: { min: 100, max: 900 } }, BOLD]));
    expect(issues.map((issue) => issue.path)).toEqual([['faces', 1]]);
  });

  it('refuses a weight other than 400, 700 or a range', () => {
    expect(issuesOf(upload([REGULAR, BOLD, { path: pathOf(FILE_C), weight: 500 }])).length).toBeGreaterThan(0);
  });

  it('refuses an empty face list', () => {
    expect(issuesOf(upload([])).length).toBeGreaterThan(0);
  });

  it.each([
    ['a bare file name', 'a.woff2'],
    ['a parent segment', `../x/project/branding/${FILE_A}.woff2`],
    ['another extension', `${PROJECT}/project/branding/${FILE_A}.ttf`],
    ['a closing parenthesis', `${PROJECT}/project/branding/${FILE_A}).woff2`],
    ['a double quote', `${PROJECT}/project/branding/${FILE_A}".woff2`],
    ['another project folder', `${PROJECT}/project/images/${FILE_A}.woff2`],
    ['upper-case hex', `${PROJECT}/project/branding/${FILE_A.toUpperCase()}.woff2`]
  ])('refuses a face path with %s', (_case, path) => {
    const issues = issuesOf(upload([{ path, weight: 400 }, BOLD]));
    expect(issues.some((issue) => issue.path.join('.') === 'faces.0.path')).toBe(true);
  });
});

describe('StoredFontSchema: stylesheets', () => {
  function stylesheet(stylesheetUrl: string) {
    return { source: 'stylesheet', family: 'Brand Sans', style: 'serif', stylesheetUrl };
  }

  it('accepts an https stylesheet URL', () => {
    const input = stylesheet('https://fonts.example.org/css?family=X');
    const result = StoredFontSchema.safeParse(input);
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.success && result.data).toEqual(input);
  });

  it.each([
    ['http', 'http://fonts.example.org/css?family=X'],
    ['javascript:', 'javascript:alert(1)'],
    ['a same-origin path', '/fonts/brand.css'],
    ['a double quote', 'https://fonts.example.org/css?family="X'],
    ['a closing parenthesis', 'https://fonts.example.org/css?family=X)'],
    ['whitespace', 'https://fonts.example.org/css?family=Brand Sans']
  ])('refuses a stylesheet URL with %s', (_case, url) => {
    const issues = issuesOf(stylesheet(url));
    expect(issues.map((issue) => issue.path)).toEqual([['stylesheetUrl']]);
  });

  it('refuses a value carrying both `stylesheetUrl` and `faces`', () => {
    expect(issuesOf({ ...stylesheet('https://fonts.example.org/css'), faces: [REGULAR, BOLD] }).length).toBeGreaterThan(
      0
    );
    expect(
      issuesOf({ ...upload([REGULAR, BOLD]), stylesheetUrl: 'https://fonts.example.org/css' }).length
    ).toBeGreaterThan(0);
  });

  it('refuses an unknown source', () => {
    expect(issuesOf({ ...stylesheet('https://fonts.example.org/css'), source: 'google' }).length).toBeGreaterThan(0);
  });
});

describe('StoredFontSchema: the family name', () => {
  it('accepts `Brand Sans`', () => {
    expect(issuesOf(upload([REGULAR, BOLD], { family: 'Brand Sans' }))).toEqual([]);
  });

  it.each(['Brand;Sans', "Brand'Sans", ' Brand', 'Brand Sans ', 'Brand"Sans', 'Brand}Sans'])('refuses %j', (family) => {
    const issues = issuesOf(upload([REGULAR, BOLD], { family }));
    expect(issues.map((issue) => issue.path)).toEqual([['family']]);
  });

  it('refuses a style other than sans or serif', () => {
    expect(issuesOf(upload([REGULAR, BOLD], { style: 'mono' })).map((issue) => issue.path)).toEqual([['style']]);
  });
});

describe('StoredFontSchema: unknown keys at every level', () => {
  it.each([
    ['inside an upload font', upload([REGULAR, BOLD], { bogus: 1 }), []],
    [
      'inside a stylesheet font',
      { source: 'stylesheet', family: 'X', style: 'sans', stylesheetUrl: 'https://a.example/x.css', bogus: 1 },
      []
    ],
    ['inside a face', upload([{ ...REGULAR, bogus: 1 }, BOLD]), ['faces', 0]],
    ['inside a variable weight', upload([{ path: pathOf(FILE_A), weight: { min: 100, max: 900, bogus: 1 } }]), null],
    ['inside metrics', upload([REGULAR, BOLD], { metrics: { ...METRICS, bogus: 1 } }), ['metrics']]
  ])('%s', (_level, value, path) => {
    const issues = issuesOf(value);
    expect(issues.length).toBeGreaterThan(0);
    expect(JSON.stringify(issues)).toMatch(/bogus/);
    if (path) expect(issues.map((issue) => issue.path)).toContainEqual(path);
  });
});

describe('StoredFontSchema: metrics', () => {
  it.each([
    ['a zero unitsPerEm', { unitsPerEm: 0 }],
    ['a fractional unitsPerEm', { unitsPerEm: 2048.5 }],
    ['a negative lineGap', { lineGap: -1 }],
    ['a zero xWidthAvg', { xWidthAvg: 0 }],
    ['a non-finite ascent', { ascent: Number.POSITIVE_INFINITY }]
  ])('refuses %s', (_case, override) => {
    const issues = issuesOf(upload([REGULAR, BOLD], { metrics: { ...METRICS, ...override } }));
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.every((issue) => issue.path[0] === 'metrics')).toBe(true);
  });
});
