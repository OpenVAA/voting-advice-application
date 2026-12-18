/**
 * Decode the bytes of a caption file into text, whatever encoding its author's tool wrote.
 *
 * - A UTF-16 byte-order mark (little- or big-endian) selects that encoding.
 * - Otherwise the bytes are read as UTF-8, with a UTF-8 byte-order mark stripped.
 * - Bytes that are not valid UTF-8 are read as windows-1252, the encoding of many older SRT files.
 *
 * @param bytes - The file's bytes.
 * @returns The file's text without a byte-order mark.
 */
export function decodeCaptionBytes(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (view[0] === 0xff && view[1] === 0xfe) return new TextDecoder('utf-16le').decode(view);
  if (view[0] === 0xfe && view[1] === 0xff) return new TextDecoder('utf-16be').decode(view);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(view);
  } catch {
    return new TextDecoder('windows-1252').decode(view);
  }
}
