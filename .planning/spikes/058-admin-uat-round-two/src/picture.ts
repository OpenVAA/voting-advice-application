/** What is done to a picture. It is always drawn from the chosen file, so nothing gets worse by editing again, and all of it can be undone. */
export type Edits = {
  /** Quarter turns to the right. */
  turns: number;
  /** The part kept of the turned picture, as shares of its sides. */
  crop: Crop;
  /** The colour taken away, and how far from it a colour may be, 0 to 100. `inside`: also where the picture encloses it. */
  cut?: { color: RGB; reach: number; inside: boolean };
};
export type Crop = { x: number; y: number; w: number; h: number };
export type RGB = [number, number, number];
export const WHOLE: Crop = { x: 0, y: 0, w: 1, h: 1 };
export const UNTOUCHED: Edits = { turns: 0, crop: WHOLE };
const MAX_SIDE = 1600;

function sheet(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) });
  return [canvas, canvas.getContext('2d', { willReadFrequently: true })!];
}

export async function load(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** The turned picture, before it is cropped. */
export function turned(image: HTMLImageElement, turns: number, maxSide = MAX_SIDE): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
  const [w, h] = [image.naturalWidth * scale, image.naturalHeight * scale];
  const [canvas, ctx] = sheet(...((turns % 2 ? [h, w] : [w, h]) as [number, number]));
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((turns * Math.PI) / 2);
  ctx.drawImage(image, -w / 2, -h / 2, w, h);
  return canvas;
}

export function render(image: HTMLImageElement, { turns, crop, cut }: Edits): string {
  const full = turned(image, turns);
  if (cut) cutOut(full, cut);
  const [canvas, ctx] = sheet(full.width * crop.w, full.height * crop.h);
  ctx.drawImage(full, -Math.round(full.width * crop.x), -Math.round(full.height * crop.y));
  return canvas.toDataURL(cut || image.src.startsWith('data:image/png') ? 'image/png' : 'image/jpeg', 0.92);
}

/** A quarter turn to the right of the part kept. */
export const turnCrop = ({ x, y, w, h }: Crop): Crop => ({ x: 1 - y - h, y: x, w: h, h: w });

/** The commonest colour along the edges. */
export function edgeColor(canvas: HTMLCanvasElement): RGB {
  const { width: w, height: h } = canvas;
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, w, h);
  const counts = new Map<number, { n: number; color: RGB }>();
  const see = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    if (data[i + 3] < 128) return;
    const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
    const entry = counts.get(key) ?? { n: 0, color: [data[i], data[i + 1], data[i + 2]] };
    entry.n++;
    counts.set(key, entry);
  };
  for (let x = 0; x < w; x++) (see(x, 0), see(x, h - 1));
  for (let y = 0; y < h; y++) (see(0, y), see(w - 1, y));
  return [...counts.values()].sort((a, b) => b.n - a.n)[0]?.color ?? [255, 255, 255];
}

/** The smallest part that holds everything but the background. */
export function contentCrop(canvas: HTMLCanvasElement, cut: NonNullable<Edits['cut']>): Crop {
  const [copy, ctx] = sheet(canvas.width, canvas.height);
  ctx.drawImage(canvas, 0, 0);
  cutOut(copy, { ...cut, inside: false });
  const { width: w, height: h } = copy;
  const { data } = ctx.getImageData(0, 0, w, h);
  let [left, top, right, bottom] = [w, h, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] > 8) [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x + 1), Math.max(bottom, y + 1)];
  return right > left ? { x: left / w, y: top / h, w: (right - left) / w, h: (bottom - top) / h } : WHOLE;
}

/**
 * Makes the background transparent with smooth edges. A pixel on an edge is a mix of the background and the colour beside it: how much of each gives its opacity, and it gets the pure colour, so no pale rim is left on another background.
 */
export function cutOut(canvas: HTMLCanvasElement, { color, reach, inside }: NonNullable<Edits['cut']>): void {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.getImageData(0, 0, w, h);
  const from = image.data.slice();
  const to = image.data;
  const [r, g, b] = color;
  const limit = (reach / 100) * 220;
  const far = new Float32Array(w * h);
  for (let i = 0; i < far.length; i++) far[i] = from[i * 4 + 3] === 0 ? 0 : Math.hypot(from[i * 4] - r, from[i * 4 + 1] - g, from[i * 4 + 2] - b);
  const gone = new Uint8Array(w * h);
  if (inside) for (let i = 0; i < far.length; i++) gone[i] = far[i] <= limit ? 1 : 0;
  else {
    const queue: Array<number> = [];
    const take = (i: number) => {
      if (gone[i] || far[i] > limit) return;
      gone[i] = 1;
      queue.push(i);
    };
    for (let x = 0; x < w; x++) (take(x), take((h - 1) * w + x));
    for (let y = 0; y < h; y++) (take(y * w), take(y * w + w - 1));
    while (queue.length) {
      const i = queue.pop()!;
      const x = i % w;
      if (x > 0) take(i - 1);
      if (x < w - 1) take(i + 1);
      if (i >= w) take(i - w);
      if (i < w * (h - 1)) take(i + w);
    }
  }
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
      const share = ((from[p] - r) * f[0] + (from[p + 1] - g) * f[1] + (from[p + 2] - b) * f[2]) / (f[0] ** 2 + f[1] ** 2 + f[2] ** 2);
      if (share >= 0.97) continue;
      [to[p], to[p + 1], to[p + 2]] = [from[q], from[q + 1], from[q + 2]];
      to[p + 3] = Math.round(Math.max(0, share) * from[p + 3]);
    }
  ctx.putImageData(image, 0, 0);
}

/** A portrait lying on its side, as a phone may leave it. */
export function samplePortrait(color: string): string {
  const [canvas, ctx] = sheet(640, 480);
  ctx.translate(320, 240);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#e9e2d6';
  ctx.fillRect(-240, -320, 480, 640);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, -70, 95, 0, 7);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 260, 190, 215, 0, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#fff';
  for (const x of [-34, 34]) (ctx.beginPath(), ctx.arc(x, -85, 11, 0, 7), ctx.fill());
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(0, -60, 42, 0.4, 2.74);
  ctx.stroke();
  return canvas.toDataURL('image/png');
}
/** A logo with wide margins on a white ground, with white letters inside. */
export function sampleLogo(color: string, letters: string): string {
  const [canvas, ctx] = sheet(720, 480);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 720, 480);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(360, 210, 120, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 110px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letters, 360, 216);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(360, 372, 170, 12, 0, 0, 7);
  ctx.fill();
  return canvas.toDataURL('image/png');
}
