/**
 * The write-time font metrics reader: the committed brand faces, a synthetic WOFF2 with a transformed `hmtx`, the malformed-input refusals, the `fvar` weight range, and the recompute of the committed fallback metrics from the system Liberation fonts.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { parseFvarWghtRange, readSfntMetrics, readWoff2Metrics, WOFF2_MAX_BYTES } from './readWoff2Metrics';
import { FALLBACK_FONT_METRICS } from '../settings/theme/fontFallback';

const BRANDING_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'dev-seed',
  'src',
  'assets',
  'branding'
);
const LIBERATION_DIR = '/usr/share/fonts/truetype/liberation';
const LIBERATION_SANS = join(LIBERATION_DIR, 'LiberationSans-Regular.ttf');
const LIBERATION_SERIF = join(LIBERATION_DIR, 'LiberationSerif-Regular.ttf');

function readAsset(file: string): Uint8Array {
  return new Uint8Array(readFileSync(join(BRANDING_DIR, file)));
}

////////////////////////////////////////////////////////////////////////
// Synthetic font tables
////////////////////////////////////////////////////////////////////////

/** The WOFF2 known-tag index of each table the synthetic font carries; `fvar` is written with an explicit tag. */
const KNOWN_TAG_INDEX: Record<string, number> = { cmap: 0, head: 1, hhea: 2, hmtx: 3, 'OS/2': 6 };

/** Glyph 1..26 are a..z, glyph 27 is the space. */
const SPACE_GLYPH = 27;

function headTable(unitsPerEm: number): Uint8Array {
  const view = new DataView(new ArrayBuffer(54));
  view.setUint32(0, 0x00010000);
  view.setUint16(18, unitsPerEm);
  return new Uint8Array(view.buffer);
}

function hheaTable({
  ascent,
  descent,
  lineGap,
  numberOfHMetrics
}: {
  ascent: number;
  descent: number;
  lineGap: number;
  numberOfHMetrics: number;
}): Uint8Array {
  const view = new DataView(new ArrayBuffer(36));
  view.setUint32(0, 0x00010000);
  view.setInt16(4, ascent);
  view.setInt16(6, descent);
  view.setInt16(8, lineGap);
  view.setUint16(34, numberOfHMetrics);
  return new Uint8Array(view.buffer);
}

function os2Table(usWeightClass: number): Uint8Array {
  const view = new DataView(new ArrayBuffer(96));
  view.setUint16(0, 4);
  view.setUint16(4, usWeightClass);
  return new Uint8Array(view.buffer);
}

/** A `cmap` with one format 12 subtable (platform 3, encoding 10): the space to glyph 27, a..z to glyphs 1..26. */
function cmapTable(): Uint8Array {
  const groups = [
    [0x20, 0x20, SPACE_GLYPH],
    [0x61, 0x7a, 1]
  ];
  const subtableLength = 16 + groups.length * 12;
  const view = new DataView(new ArrayBuffer(12 + subtableLength));
  view.setUint16(0, 0);
  view.setUint16(2, 1);
  view.setUint16(4, 3);
  view.setUint16(6, 10);
  view.setUint32(8, 12);
  view.setUint16(12, 12);
  view.setUint32(16, subtableLength);
  view.setUint32(24, groups.length);
  groups.forEach(([start, end, glyph], i) => {
    view.setUint32(28 + i * 12, start);
    view.setUint32(32 + i * 12, end);
    view.setUint32(36 + i * 12, glyph);
  });
  return new Uint8Array(view.buffer);
}

/** A transformed `hmtx` (WOFF2 §5.4, version 1): one flags byte, both left side bearing arrays omitted, then the advances. */
function transformedHmtxTable(advances: Array<number>): Uint8Array {
  const view = new DataView(new ArrayBuffer(1 + advances.length * 2));
  view.setUint8(0, 0x03);
  advances.forEach((advance, i) => view.setUint16(1 + i * 2, advance));
  return new Uint8Array(view.buffer);
}

/** An `fvar` table with the given axes. */
function fvarTable(axes: Array<{ tag: string; min: number; max: number }>): Uint8Array {
  const axisSize = 20;
  const view = new DataView(new ArrayBuffer(16 + axes.length * axisSize));
  view.setUint16(0, 1);
  view.setUint16(4, 16);
  view.setUint16(6, 2);
  view.setUint16(8, axes.length);
  view.setUint16(10, axisSize);
  axes.forEach(({ tag, min, max }, i) => {
    const record = 16 + i * axisSize;
    for (let c = 0; c < 4; c++) view.setUint8(record + c, tag.charCodeAt(c));
    view.setInt32(record + 4, min * 65536);
    view.setInt32(record + 8, min * 65536);
    view.setInt32(record + 12, max * 65536);
  });
  return new Uint8Array(view.buffer);
}

function uIntBase128(value: number): Array<number> {
  const bytes = [value & 0x7f];
  let rest = Math.floor(value / 128);
  while (rest > 0) {
    bytes.unshift((rest & 0x7f) | 0x80);
    rest = Math.floor(rest / 128);
  }
  return bytes;
}

type SyntheticTable = { tag: string; data: Uint8Array; transformVersion?: number; origLength?: number };

/** A WOFF2 file of the given tables, in order, compressed into one Brotli stream. */
function buildWoff2(tables: Array<SyntheticTable>): Uint8Array {
  const directory: Array<number> = [];
  for (const { tag, data, transformVersion = 0, origLength } of tables) {
    const index = KNOWN_TAG_INDEX[tag];
    directory.push((transformVersion << 6) | (index ?? 63));
    if (index === undefined) for (let c = 0; c < 4; c++) directory.push(tag.charCodeAt(c));
    directory.push(...uIntBase128(origLength ?? data.length));
    if (transformVersion !== 0) directory.push(...uIntBase128(data.length));
  }
  const compressed = brotliCompressSync(Buffer.concat(tables.map(({ data }) => data)));
  const total = 48 + directory.length + compressed.length;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  out.set([0x77, 0x4f, 0x46, 0x32], 0);
  view.setUint32(4, 0x00010000);
  view.setUint32(8, total);
  view.setUint16(12, tables.length);
  view.setUint32(20, compressed.length);
  out.set(directory, 48);
  out.set(compressed, 48 + directory.length);
  return out;
}

/** A synthetic font whose letters advance 1000 units and whose space advances 500, with a transformed `hmtx`. */
function syntheticFont({
  numberOfHMetrics = 28,
  fvar
}: { numberOfHMetrics?: number; fvar?: Uint8Array } = {}): Uint8Array {
  const advances = Array.from({ length: numberOfHMetrics }, (_, glyph) => (glyph === SPACE_GLYPH ? 500 : 1000));
  const tables: Array<SyntheticTable> = [
    { tag: 'cmap', data: cmapTable() },
    { tag: 'head', data: headTable(1000) },
    { tag: 'hhea', data: hheaTable({ ascent: 800, descent: -200, lineGap: 50, numberOfHMetrics }) },
    { tag: 'hmtx', data: transformedHmtxTable(advances), transformVersion: 1, origLength: numberOfHMetrics * 4 },
    { tag: 'OS/2', data: os2Table(400) }
  ];
  if (fvar) tables.push({ tag: 'fvar', data: fvar });
  return buildWoff2(tables);
}

////////////////////////////////////////////////////////////////////////
// Tests
////////////////////////////////////////////////////////////////////////

describe('readWoff2Metrics on the brand faces', () => {
  it('reads the regular face: Inter 400 metrics, xWidthAvg within 5% of 978, no weight range', () => {
    const metrics = readWoff2Metrics(readAsset('brand-400.woff2'), 'brand-400.woff2');
    expect(metrics).toEqual({
      unitsPerEm: 2048,
      ascent: 1984,
      descent: -494,
      lineGap: 0,
      usWeightClass: 400,
      xWidthAvg: 984
    });
    expect(Math.abs(metrics.xWidthAvg - 978) / 978).toBeLessThanOrEqual(0.05);
    expect(metrics.wghtRange).toBeUndefined();
  });

  it('reads the bold face: weight class 700', () => {
    const metrics = readWoff2Metrics(readAsset('brand-700.woff2'), 'brand-700.woff2');
    expect(metrics.usWeightClass).toBe(700);
    expect(metrics.xWidthAvg).toBe(1015);
  });
});

describe('readWoff2Metrics on a synthetic font', () => {
  it('reads the advances of a transformed hmtx (version 1)', () => {
    const metrics = readWoff2Metrics(syntheticFont(), 'synthetic.woff2');
    expect(metrics).toEqual({
      unitsPerEm: 1000,
      ascent: 800,
      descent: -200,
      lineGap: 50,
      usWeightClass: 400,
      // (100 letters x 1000 + 18 spaces x 500) / 118
      xWidthAvg: 924
    });
  });

  it('gives a glyph past numberOfHMetrics the last advance', () => {
    // The space is glyph 27, so it takes glyph 26's 1000.
    expect(readWoff2Metrics(syntheticFont({ numberOfHMetrics: 27 }), 'synthetic.woff2').xWidthAvg).toBe(1000);
  });

  it('reads the weight range of a variable font from fvar', () => {
    const fvar = fvarTable([
      { tag: 'opsz', min: 14, max: 32 },
      { tag: 'wght', min: 100, max: 900 }
    ]);
    expect(readWoff2Metrics(syntheticFont({ fvar }), 'variable.woff2').wghtRange).toEqual({ min: 100, max: 900 });
  });
});

describe('readWoff2Metrics refusals', () => {
  it('refuses bytes without the wOF2 signature, naming the file', () => {
    const bytes = readAsset('brand-400.woff2').slice();
    bytes.set([0x00, 0x01, 0x00, 0x00], 0);
    expect(() => readWoff2Metrics(bytes, 'brand-x.woff2')).toThrow(/brand-x\.woff2.*signature/);
  });

  it('refuses a file truncated mid-directory, naming the file', () => {
    const bytes = readAsset('brand-400.woff2').slice(0, 60);
    new DataView(bytes.buffer, bytes.byteOffset).setUint32(8, bytes.length);
    expect(() => readWoff2Metrics(bytes, 'brand-cut.woff2')).toThrow(/brand-cut\.woff2/);
  });

  it('refuses a compressed size that points past the buffer, naming the file', () => {
    const bytes = readAsset('brand-400.woff2').slice();
    new DataView(bytes.buffer, bytes.byteOffset).setUint32(20, bytes.length * 2);
    expect(() => readWoff2Metrics(bytes, 'brand-long.woff2')).toThrow(/brand-long\.woff2/);
  });

  it('refuses a file over the size limit before decompression, naming the file and the limit', () => {
    const bytes = new Uint8Array(WOFF2_MAX_BYTES + 1);
    bytes.set([0x77, 0x4f, 0x46, 0x32], 0);
    expect(() => readWoff2Metrics(bytes, 'brand-big.woff2')).toThrow(
      new RegExp(`brand-big\\.woff2.*${WOFF2_MAX_BYTES}`)
    );
  });
});

describe('parseFvarWghtRange', () => {
  it('returns the wght axis range', () => {
    expect(parseFvarWghtRange(fvarTable([{ tag: 'wght', min: 100, max: 900 }]), 'v.woff2')).toEqual({
      min: 100,
      max: 900
    });
  });

  it('returns undefined without a wght axis', () => {
    expect(parseFvarWghtRange(fvarTable([{ tag: 'wdth', min: 75, max: 125 }]), 'v.woff2')).toBeUndefined();
  });
});

describe('readSfntMetrics recomputes the committed fallback metrics', () => {
  const present = existsSync(LIBERATION_SANS) && existsSync(LIBERATION_SERIF);

  it('reproduces FALLBACK_FONT_METRICS.sans and .serif from Liberation Sans and Serif Regular', (context) => {
    if (!present) context.skip(`the Liberation fonts are not installed under ${LIBERATION_DIR}`);
    for (const [style, file] of [
      ['sans', LIBERATION_SANS],
      ['serif', LIBERATION_SERIF]
    ] as const) {
      const metrics = readSfntMetrics(new Uint8Array(readFileSync(file)), file);
      const { localSources: _localSources, ...expected } = FALLBACK_FONT_METRICS[style];
      expect({
        unitsPerEm: metrics.unitsPerEm,
        ascent: metrics.ascent,
        descent: metrics.descent,
        lineGap: metrics.lineGap,
        xWidthAvg: metrics.xWidthAvg
      }).toEqual(expected);
    }
  });
});
