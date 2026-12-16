import { describe, expect, it } from 'vitest';
import { decodeCaptionBytes } from './decodeCaptionBytes';
import { parseCaptions } from './parseCaptions';

/**
 * Caption files arrive as bytes in whatever encoding their author's tool wrote: UTF-8 with or without a BOM, the
 * windows-1252 of older Finnish SRT files, or UTF-16LE.
 */
const TEXT = '1\n00:00:01,000 --> 00:00:02,000\näöå ÄÖÅ\n';

function utf8(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

/** Windows-1252 bytes of a string made of ASCII and Latin-1 letters, which share their code points. */
function windows1252(value: string): Uint8Array {
  return Uint8Array.from([...value].map((char) => char.charCodeAt(0)));
}

function utf16le(value: string, bom = true): Uint8Array {
  const bytes = new Uint8Array((bom ? 2 : 0) + value.length * 2);
  let offset = 0;
  if (bom) {
    bytes[0] = 0xff;
    bytes[1] = 0xfe;
    offset = 2;
  }
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    bytes[offset + i * 2] = code & 0xff;
    bytes[offset + i * 2 + 1] = code >> 8;
  }
  return bytes;
}

describe('decodeCaptionBytes', () => {
  it('decodes UTF-8 without a BOM', () => {
    expect(decodeCaptionBytes(utf8(TEXT))).toBe(TEXT);
  });

  it('decodes UTF-8 with a BOM and strips it', () => {
    expect(decodeCaptionBytes(Uint8Array.from([0xef, 0xbb, 0xbf, ...utf8(TEXT)]))).toBe(TEXT);
  });

  it('decodes the windows-1252 bytes of äöå', () => {
    expect(decodeCaptionBytes(Uint8Array.from([0xe4, 0xf6, 0xe5]))).toBe('äöå');
  });

  it('decodes a whole windows-1252 SRT file into a cue with the right letters', () => {
    const decoded = decodeCaptionBytes(windows1252(TEXT));
    expect(decoded).toBe(TEXT);
    expect(parseCaptions(decoded).cues).toHaveLength(1);
  });

  it('decodes windows-1252 punctuation outside Latin-1', () => {
    expect(decodeCaptionBytes(Uint8Array.from([0x96, 0x20, 0x85]))).toBe('– …');
  });

  it('decodes UTF-16LE with a BOM and strips it', () => {
    expect(decodeCaptionBytes(utf16le(TEXT))).toBe(TEXT);
  });

  it('accepts an ArrayBuffer', () => {
    expect(decodeCaptionBytes(utf8(TEXT).buffer as ArrayBuffer)).toBe(TEXT);
  });

  it('decodes an empty file to an empty string', () => {
    expect(decodeCaptionBytes(new Uint8Array())).toBe('');
  });
});
