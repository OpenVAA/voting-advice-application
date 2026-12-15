/**
 * Font metrics reader for WOFF2 and plain TrueType/OpenType (sfnt) files.
 *
 * Node-only, and reachable only through the `@openvaa/app-shared/fonts` subpath, never the main barrel. It runs when a font is stored, so the fallback face can be size-matched from metrics computed once; the read side never parses fonts.
 *
 * Every read is bounds-checked, and every failure throws an error that names the file and what failed. A WOFF2 file is checked for its signature and its size before its Brotli stream is decompressed.
 */

import { brotliDecompressSync } from 'node:zlib';
import type { FontMetrics } from '../data/schemas/storedFont.schema';

/**
 * The largest WOFF2 file the reader accepts, in bytes (2 MiB).
 */
export const WOFF2_MAX_BYTES = 2 * 1024 * 1024;

/**
 * The largest decompressed table data the reader accepts, in bytes.
 */
const MAX_DECOMPRESSED_BYTES = 32 * 1024 * 1024;

/**
 * The metrics of one font face: the fallback-sizing metrics, the weight class and, for a variable font, its `wght` axis range.
 */
export type ReadFontMetrics = FontMetrics & {
  /** The weight class (`OS/2.usWeightClass`). */
  usWeightClass: number;
  /** The `wght` axis range of a variable font (`fvar`). */
  wghtRange?: { min: number; max: number };
};

/**
 * English letter frequencies (Lewand, in percent of letters) plus the space at weight 18. `xWidthAvg` is the advance average under these weights, rounded to an integer.
 */
const X_WIDTH_WEIGHTS: ReadonlyArray<readonly [string, number]> = [
  ['a', 8.167],
  ['b', 1.492],
  ['c', 2.782],
  ['d', 4.253],
  ['e', 12.702],
  ['f', 2.228],
  ['g', 2.015],
  ['h', 6.094],
  ['i', 6.966],
  ['j', 0.153],
  ['k', 0.772],
  ['l', 4.025],
  ['m', 2.406],
  ['n', 6.749],
  ['o', 7.507],
  ['p', 1.929],
  ['q', 0.095],
  ['r', 5.987],
  ['s', 6.327],
  ['t', 9.056],
  ['u', 2.758],
  ['v', 0.978],
  ['w', 2.36],
  ['x', 0.15],
  ['y', 1.974],
  ['z', 0.074],
  [' ', 18]
];

/**
 * The WOFF2 known-table tags, indexed by the low 6 bits of a directory entry's flags byte.
 */
const KNOWN_TAGS = [
  'cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT',
  'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH',
  'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar',
  'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'
]; // prettier-ignore

/** The flags-byte tag index that means an explicit 4-byte tag follows. */
const EXPLICIT_TAG = 63;

/** The `ttcf` flavor of a WOFF2 font collection, which the reader does not read. */
const COLLECTION_FLAVOR = 0x74746366;

/** The sfnt version tags of a plain TrueType or OpenType file. */
const SFNT_VERSIONS = new Set([0x00010000, 0x74727565, 0x4f54544f]);

/** A table's bytes, with whether WOFF2 stored it transformed. */
type FontTable = { bytes: Uint8Array; transformed: boolean };

/**
 * A bounds-checked big-endian reader over one byte range. Every read past the range throws naming the file and the part being read.
 */
class BoundedReader {
  readonly #view: DataView;

  constructor(
    readonly bytes: Uint8Array,
    readonly file: string,
    readonly part: string
  ) {
    this.#view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  #check(offset: number, size: number): void {
    if (!Number.isInteger(offset) || offset < 0 || offset + size > this.bytes.byteLength)
      throw new Error(
        `${this.file}: ${this.part} is truncated (read of ${size} bytes at ${offset} past its ${this.bytes.byteLength} bytes)`
      );
  }

  u8(offset: number): number {
    this.#check(offset, 1);
    return this.#view.getUint8(offset);
  }

  u16(offset: number): number {
    this.#check(offset, 2);
    return this.#view.getUint16(offset);
  }

  i16(offset: number): number {
    this.#check(offset, 2);
    return this.#view.getInt16(offset);
  }

  u32(offset: number): number {
    this.#check(offset, 4);
    return this.#view.getUint32(offset);
  }

  i32(offset: number): number {
    this.#check(offset, 4);
    return this.#view.getInt32(offset);
  }

  tag(offset: number): string {
    this.#check(offset, 4);
    return String.fromCharCode(...this.bytes.subarray(offset, offset + 4));
  }

  slice(offset: number, length: number): Uint8Array {
    this.#check(offset, length);
    return this.bytes.subarray(offset, offset + length);
  }
}

/**
 * Read the metrics of a WOFF2 font.
 * @param bytes - The WOFF2 file.
 * @param name - The file's name, used in every error.
 * @returns The face's metrics.
 * @throws If the bytes are not a WOFF2 font, are over {@link WOFF2_MAX_BYTES}, are truncated or lack a table the metrics need.
 */
export function readWoff2Metrics(bytes: Uint8Array, name: string): ReadFontMetrics {
  return metricsFromTables(readWoff2Tables(bytes, name), name);
}

/**
 * Read the metrics of a plain TrueType or OpenType (sfnt) font.
 * @param bytes - The font file.
 * @param name - The file's name, used in every error.
 * @returns The face's metrics.
 * @throws If the bytes are not an sfnt font, are truncated or lack a table the metrics need.
 */
export function readSfntMetrics(bytes: Uint8Array, name: string): ReadFontMetrics {
  return metricsFromTables(readSfntTables(bytes, name), name);
}

/**
 * Read the `wght` axis range of an `fvar` table.
 * @param fvar - The `fvar` table.
 * @param name - The font file's name, used in every error.
 * @returns The axis's minimum and maximum, or `undefined` when the table has no `wght` axis.
 */
export function parseFvarWghtRange(fvar: Uint8Array, name: string): { min: number; max: number } | undefined {
  const table = new BoundedReader(fvar, name, 'the fvar table');
  const axesOffset = table.u16(4);
  const axisCount = table.u16(8);
  const axisSize = table.u16(10);
  for (let i = 0; i < axisCount; i++) {
    const record = axesOffset + i * axisSize;
    if (table.tag(record) === 'wght')
      return { min: table.i32(record + 4) / 65536, max: table.i32(record + 12) / 65536 };
  }
  return undefined;
}

////////////////////////////////////////////////////////////////////////
// Containers
////////////////////////////////////////////////////////////////////////

function readWoff2Tables(bytes: Uint8Array, name: string): Map<string, FontTable> {
  const file = new BoundedReader(bytes, name, 'the WOFF2 header');
  if (bytes.byteLength < 4 || file.tag(0) !== 'wOF2')
    throw new Error(`${name}: not a WOFF2 file (missing the wOF2 signature)`);
  if (bytes.byteLength > WOFF2_MAX_BYTES)
    throw new Error(`${name}: the file is ${bytes.byteLength} bytes, over the ${WOFF2_MAX_BYTES}-byte limit`);
  if (file.u32(4) === COLLECTION_FLAVOR) throw new Error(`${name}: WOFF2 font collections are not supported`);
  const declaredLength = file.u32(8);
  if (declaredLength > bytes.byteLength)
    throw new Error(
      `${name}: the file is truncated (the header declares ${declaredLength} bytes, the file has ${bytes.byteLength})`
    );
  const numTables = file.u16(12);
  const totalCompressedSize = file.u32(20);

  const directory = new BoundedReader(bytes.subarray(0, declaredLength), name, 'the WOFF2 table directory');
  let offset = 48;
  function readBase128(): number {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      const byte = directory.u8(offset++);
      if (i === 0 && byte === 0x80)
        throw new Error(`${name}: the WOFF2 table directory has a UIntBase128 with a leading zero`);
      value = value * 128 + (byte & 0x7f);
      if (!(byte & 0x80)) return value;
    }
    throw new Error(`${name}: the WOFF2 table directory has a UIntBase128 longer than 5 bytes`);
  }
  const entries: Array<{ tag: string; length: number; transformed: boolean }> = [];
  for (let i = 0; i < numTables; i++) {
    const flags = directory.u8(offset++);
    const tagIndex = flags & 0x3f;
    let tag: string;
    if (tagIndex === EXPLICIT_TAG) {
      tag = directory.tag(offset);
      offset += 4;
    } else {
      tag = KNOWN_TAGS[tagIndex];
      if (!tag) throw new Error(`${name}: the WOFF2 table directory has an unknown table index ${tagIndex}`);
    }
    const transformVersion = flags >> 6;
    const transformed = tag === 'glyf' || tag === 'loca' ? transformVersion !== 3 : transformVersion !== 0;
    const origLength = readBase128();
    entries.push({ tag, length: transformed ? readBase128() : origLength, transformed });
  }

  const expectedLength = entries.reduce((sum, { length }) => sum + length, 0);
  if (expectedLength === 0 || expectedLength > MAX_DECOMPRESSED_BYTES)
    throw new Error(`${name}: the WOFF2 tables total ${expectedLength} bytes, outside 1-${MAX_DECOMPRESSED_BYTES}`);
  const stream = new BoundedReader(directory.bytes, name, 'the WOFF2 compressed data').slice(
    offset,
    totalCompressedSize
  );
  let data: Uint8Array;
  try {
    data = brotliDecompressSync(stream, { maxOutputLength: expectedLength });
  } catch (error) {
    throw new Error(
      `${name}: the WOFF2 compressed data does not decompress (${error instanceof Error ? error.message : String(error)})`,
      { cause: error }
    );
  }
  if (data.byteLength !== expectedLength)
    throw new Error(
      `${name}: the WOFF2 tables decompress to ${data.byteLength} bytes, the directory declares ${expectedLength}`
    );

  const tables = new Map<string, FontTable>();
  let tableOffset = 0;
  for (const { tag, length, transformed } of entries) {
    tables.set(tag, { bytes: data.subarray(tableOffset, tableOffset + length), transformed });
    tableOffset += length;
  }
  return tables;
}

function readSfntTables(bytes: Uint8Array, name: string): Map<string, FontTable> {
  const file = new BoundedReader(bytes, name, 'the sfnt table directory');
  if (!SFNT_VERSIONS.has(file.u32(0)))
    throw new Error(`${name}: not a TrueType or OpenType file (unknown sfnt version)`);
  const numTables = file.u16(4);
  const tables = new Map<string, FontTable>();
  for (let i = 0; i < numTables; i++) {
    const record = 12 + i * 16;
    const tag = file.tag(record);
    const table = new BoundedReader(bytes, name, `the ${tag} table`).slice(file.u32(record + 8), file.u32(record + 12));
    tables.set(tag, { bytes: table, transformed: false });
  }
  return tables;
}

////////////////////////////////////////////////////////////////////////
// Tables
////////////////////////////////////////////////////////////////////////

function metricsFromTables(tables: Map<string, FontTable>, name: string): ReadFontMetrics {
  function table(tag: string): FontTable {
    const found = tables.get(tag);
    if (!found) throw new Error(`${name}: the font has no ${tag} table`);
    return found;
  }
  const head = new BoundedReader(table('head').bytes, name, 'the head table');
  const hhea = new BoundedReader(table('hhea').bytes, name, 'the hhea table');
  const os2 = new BoundedReader(table('OS/2').bytes, name, 'the OS/2 table');
  const hmtxTable = table('hmtx');
  const hmtx = new BoundedReader(hmtxTable.bytes, name, 'the hmtx table');

  const unitsPerEm = head.u16(18);
  const numberOfHMetrics = hhea.u16(34);
  if (numberOfHMetrics === 0) throw new Error(`${name}: the hhea table declares no horizontal metrics`);
  if (hmtxTable.transformed && hmtx.u8(0) & 0xfc)
    throw new Error(`${name}: the transformed hmtx table has reserved flags set`);
  // A transformed hmtx (WOFF2 §5.4, version 1) is one flags byte, then advanceWidth[numberOfHMetrics].
  function advance(glyph: number): number {
    const index = Math.min(glyph, numberOfHMetrics - 1);
    return hmtxTable.transformed ? hmtx.u16(1 + index * 2) : hmtx.u16(index * 4);
  }

  const glyphs = glyphIds(
    new BoundedReader(table('cmap').bytes, name, 'the cmap table'),
    X_WIDTH_WEIGHTS.map(([char]) => char.codePointAt(0)!)
  );
  let weightedSum = 0;
  let weightSum = 0;
  for (const [char, weight] of X_WIDTH_WEIGHTS) {
    const glyph = glyphs.get(char.codePointAt(0)!);
    if (!glyph) throw new Error(`${name}: the font has no glyph for ${JSON.stringify(char)}`);
    weightedSum += advance(glyph) * weight;
    weightSum += weight;
  }

  const fvar = tables.get('fvar');
  const wghtRange = fvar ? parseFvarWghtRange(fvar.bytes, name) : undefined;
  return {
    unitsPerEm,
    ascent: hhea.i16(4),
    descent: hhea.i16(6),
    lineGap: hhea.i16(8),
    usWeightClass: os2.u16(4),
    xWidthAvg: Math.round(weightedSum / weightSum),
    ...(wghtRange ? { wghtRange } : {})
  };
}

/**
 * Map code points to glyph ids through a `cmap` subtable of format 12, else format 4, on platform 3 or 0. A code point without a glyph maps to 0.
 */
function glyphIds(cmap: BoundedReader, codePoints: Array<number>): Map<number, number> {
  const subtables: Array<{ offset: number; format: number }> = [];
  const count = cmap.u16(2);
  for (let i = 0; i < count; i++) {
    const record = 4 + i * 8;
    const platform = cmap.u16(record);
    if (platform !== 3 && platform !== 0) continue;
    const offset = cmap.u32(record + 4);
    subtables.push({ offset, format: cmap.u16(offset) });
  }
  const subtable = subtables.find(({ format }) => format === 12) ?? subtables.find(({ format }) => format === 4);
  if (!subtable) throw new Error(`${cmap.file}: the cmap table has no format 4 or 12 subtable`);

  const glyphs = new Map<number, number>();
  const { offset } = subtable;
  if (subtable.format === 12) {
    const groups = cmap.u32(offset + 12);
    for (const codePoint of codePoints) {
      glyphs.set(codePoint, 0);
      for (let g = 0; g < groups; g++) {
        const record = offset + 16 + g * 12;
        const start = cmap.u32(record);
        if (codePoint >= start && codePoint <= cmap.u32(record + 4)) {
          glyphs.set(codePoint, cmap.u32(record + 8) + codePoint - start);
          break;
        }
      }
    }
    return glyphs;
  }

  const segCountX2 = cmap.u16(offset + 6);
  const endCodes = offset + 14;
  const startCodes = endCodes + segCountX2 + 2;
  const idDeltas = startCodes + segCountX2;
  const idRangeOffsets = idDeltas + segCountX2;
  for (const codePoint of codePoints) {
    glyphs.set(codePoint, 0);
    for (let s = 0; s < segCountX2 / 2; s++) {
      if (codePoint > cmap.u16(endCodes + s * 2)) continue;
      const start = cmap.u16(startCodes + s * 2);
      if (codePoint < start) break;
      const delta = cmap.i16(idDeltas + s * 2);
      const rangeOffset = cmap.u16(idRangeOffsets + s * 2);
      if (rangeOffset === 0) {
        glyphs.set(codePoint, (codePoint + delta) & 0xffff);
      } else {
        const glyph = cmap.u16(idRangeOffsets + s * 2 + rangeOffset + (codePoint - start) * 2);
        glyphs.set(codePoint, glyph === 0 ? 0 : (glyph + delta) & 0xffff);
      }
      break;
    }
  }
  return glyphs;
}
