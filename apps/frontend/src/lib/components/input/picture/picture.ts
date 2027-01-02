/**
 * What the `image` kind's tools do to a picture: turn it, keep a part of it, and make one colour of it transparent. A picture is always drawn anew from the file it came from, so editing it again does not make it worse, and every edit can be taken back.
 */

/** What is done to a picture. */
export type PictureEdits = {
  /** Quarter turns to the left, 0 to 3. */
  turns: number;
  /** The part kept of the turned picture. */
  crop: PictureCrop;
  /** The colour made transparent. */
  background?: PictureBackground;
};

/** A part of a picture, as shares of its sides. */
export type PictureCrop = { x: number; y: number; w: number; h: number };

/** A colour made transparent. */
export type PictureBackground = {
  color: PictureColor;
  /** How far from the colour a colour may be, 0 to 100. */
  tolerance: number;
  /** Whether the colour also goes where the picture encloses it, or only where it reaches from the edges. */
  enclosed: boolean;
};

/** Red, green and blue, each 0 to 255. */
export type PictureColor = [number, number, number];

/** The tools an `image` input offers for its picture. */
export type PictureTool = 'rotate' | 'crop' | 'background';

/** The crop that keeps the whole picture. */
export const WHOLE_PICTURE: PictureCrop = { x: 0, y: 0, w: 1, h: 1 };
/** The edits of a picture nothing is done to. */
export const NO_EDITS: PictureEdits = { turns: 0, crop: WHOLE_PICTURE };

/** The `tolerance` of the background a picture gets when it is first taken away. */
export const DEFAULT_TOLERANCE = 12;

/** The longest side of an edited picture, in pixels. */
const MAX_SIDE = 1600;
/** The longest side of the picture an editor shows and measures. */
export const PREVIEW_SIDE = 800;
const JPEG_QUALITY = 0.92;

/**
 * Draw a picture with its edits.
 * @param image - The picture as it was chosen.
 * @param edits - The edits.
 * @param type - The file type of the picture as it was chosen. A picture with a transparent colour is a PNG, and so is one that was a PNG, WebP or GIF; any other is a JPEG.
 * @returns The edited picture and its file type.
 */
export async function renderPicture(
  image: HTMLImageElement,
  { turns, crop, background }: PictureEdits,
  type: string
): Promise<{ blob: Blob; type: string }> {
  const full = turnedPicture(image, turns);
  if (background) removeBackground(full, background);
  const [canvas, ctx] = sheet(full.width * crop.w, full.height * crop.h);
  ctx.drawImage(full, -Math.round(full.width * crop.x), -Math.round(full.height * crop.y));
  const outType = background || type !== 'image/jpeg' ? 'image/png' : 'image/jpeg';
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, outType, JPEG_QUALITY));
  if (!blob) throw new Error('The picture could not be drawn.');
  return { blob, type: outType };
}

/**
 * Draw a picture turned, before it is cropped.
 * @param image - The picture.
 * @param turns - Quarter turns to the left.
 * @param maxSide - The longest side of the result.
 */
export function turnedPicture(image: HTMLImageElement, turns: number, maxSide = MAX_SIDE): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
  const [w, h] = [image.naturalWidth * scale, image.naturalHeight * scale];
  const [canvas, ctx] = turns % 2 ? sheet(h, w) : sheet(w, h);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((-turns * Math.PI) / 2);
  ctx.drawImage(image, -w / 2, -h / 2, w, h);
  return canvas;
}

/**
 * Make a colour of a picture transparent, with smooth edges. A pixel on an edge is a mix of the colour and the one beside it: the share of each gives its opacity, and it gets the pure colour beside it, so that no pale rim is left on another background.
 * @param canvas - The picture, which is changed.
 * @param background - The colour.
 */
export function removeBackground(canvas: HTMLCanvasElement, { color, tolerance, enclosed }: PictureBackground): void {
  const { width: w, height: h } = canvas;
  const ctx = contextOf(canvas);
  const image = ctx.getImageData(0, 0, w, h);
  const from = image.data.slice();
  const to = image.data;
  const [r, g, b] = color;
  const limit = (tolerance / 100) * 220;
  const far = new Float32Array(w * h);
  for (let i = 0; i < far.length; i++)
    far[i] = from[i * 4 + 3] === 0 ? 0 : Math.hypot(from[i * 4] - r, from[i * 4 + 1] - g, from[i * 4 + 2] - b);
  const gone = enclosed ? far.map((distance) => (distance <= limit ? 1 : 0)) : reachedFromEdges(far, limit, w, h);

  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (gone[i]) {
        to[i * 4 + 3] = 0;
        continue;
      }
      let edge = false;
      let pure = i;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) continue;
          const j = i + dy * w + dx;
          if (gone[j]) edge = true;
          else if (far[j] > far[pure]) pure = j;
        }
      if (!edge || pure === i) continue;
      const [p, q] = [i * 4, pure * 4];
      const f = [from[q] - r, from[q + 1] - g, from[q + 2] - b];
      const share =
        ((from[p] - r) * f[0] + (from[p + 1] - g) * f[1] + (from[p + 2] - b) * f[2]) /
        (f[0] ** 2 + f[1] ** 2 + f[2] ** 2);
      if (share >= 0.97) continue;
      to[p] = from[q];
      to[p + 1] = from[q + 1];
      to[p + 2] = from[q + 2];
      to[p + 3] = Math.round(Math.max(0, share) * from[p + 3]);
    }
  ctx.putImageData(image, 0, 0);
}

/** The pixels within `limit` of the colour that are joined to an edge of the picture, as 1. */
function reachedFromEdges(far: Float32Array, limit: number, w: number, h: number): ArrayLike<number> {
  const gone = new Uint8Array(w * h);
  const queue: Array<number> = [];
  function take(i: number): void {
    if (gone[i] || far[i] > limit) return;
    gone[i] = 1;
    queue.push(i);
  }
  for (let x = 0; x < w; x++) {
    take(x);
    take((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    take(y * w);
    take(y * w + w - 1);
  }
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % w;
    if (x > 0) take(i - 1);
    if (x < w - 1) take(i + 1);
    if (i >= w) take(i - w);
    if (i < w * (h - 1)) take(i + w);
  }
  return gone;
}

/**
 * The edits after one more quarter turn to the left.
 * @param edits - The edits so far.
 */
export function turnLeft(edits: PictureEdits): PictureEdits {
  return { ...edits, turns: (edits.turns + 1) % 4, crop: turnCrop(edits.crop) };
}

/**
 * The part kept, after a quarter turn to the left of the picture.
 * @param crop - The part kept before the turn.
 */
export function turnCrop({ x, y, w, h }: PictureCrop): PictureCrop {
  return { x: y, y: 1 - x - w, w: h, h: w };
}

/**
 * Whether the edits leave the picture as it is.
 * @param edits - The edits.
 */
export function isUntouched({ turns, crop, background }: PictureEdits): boolean {
  return turns % 4 === 0 && !background && crop.x === 0 && crop.y === 0 && crop.w === 1 && crop.h === 1;
}

/**
 * Find the smallest part of a picture that holds everything but its background.
 * @param canvas - The picture, which is not changed.
 * @param background - The background.
 * @returns The part, or the whole picture when all of it is background.
 */
export function contentCrop(canvas: HTMLCanvasElement, background: PictureBackground): PictureCrop {
  const [copy, ctx] = sheet(canvas.width, canvas.height);
  ctx.drawImage(canvas, 0, 0);
  removeBackground(copy, { ...background, enclosed: false });
  const { width: w, height: h } = copy;
  const { data } = ctx.getImageData(0, 0, w, h);
  let [left, top, right, bottom] = [w, h, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] > 8) {
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x + 1);
        bottom = Math.max(bottom, y + 1);
      }
  return right > left ? { x: left / w, y: top / h, w: (right - left) / w, h: (bottom - top) / h } : WHOLE_PICTURE;
}

/**
 * Find the commonest colour along the edges of a picture, which is taken as its background.
 * @param canvas - The picture.
 */
export function edgeColor(canvas: HTMLCanvasElement): PictureColor {
  const { width: w, height: h } = canvas;
  const { data } = contextOf(canvas).getImageData(0, 0, w, h);
  const counts = new Map<number, { n: number; color: PictureColor }>();
  function see(x: number, y: number): void {
    const i = (y * w + x) * 4;
    if (data[i + 3] < 128) return;
    const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
    const entry = counts.get(key) ?? { n: 0, color: [data[i], data[i + 1], data[i + 2]] };
    entry.n++;
    counts.set(key, entry);
  }
  for (let x = 0; x < w; x++) {
    see(x, 0);
    see(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    see(0, y);
    see(w - 1, y);
  }
  return [...counts.values()].sort((a, b) => b.n - a.n)[0]?.color ?? [255, 255, 255];
}

/**
 * A colour as the hex text of a colour field, `#rrggbb`.
 * @param color - The colour.
 */
export function hexOf(color: PictureColor): string {
  return `#${color.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * The colour a hex text names.
 * @param hex - The text, `#rrggbb`.
 */
export function colorOf(hex: string): PictureColor {
  const value = parseInt(hex.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

/**
 * Load a picture for drawing.
 * @param url - The picture's address. One of another origin must be served with CORS headers.
 */
export async function loadPicture(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = url;
  await image.decode();
  return image;
}

/**
 * Read a file into a data URL.
 * @param blob - The file.
 * @throws The reader's error when the file cannot be read.
 */
export function dataUrlOf(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(`${reader.result}`);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function sheet(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = Object.assign(document.createElement('canvas'), {
    width: Math.max(1, Math.round(width)),
    height: Math.max(1, Math.round(height))
  });
  return [canvas, contextOf(canvas)];
}

function contextOf(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  return canvas.getContext('2d', { willReadFrequently: true })!;
}
