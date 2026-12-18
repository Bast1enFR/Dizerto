export type RGBTuple = [number, number, number];
export type Palette4 = [RGBTuple, RGBTuple, RGBTuple, RGBTuple];

export const DEFAULT_PALETTE: Palette4 = [
  [0.98, 0.34, 0.48], // Rose corail chaud
  [0.52, 0.28, 0.96], // Violet électrique
  [0.14, 0.72, 0.92], // Cyan lumineux
  [0.04, 0.04, 0.09], // Fond nuit profond
];

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): RGBTuple {
  if (s === 0) return [l, l, l];
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue2rgb(p, q, h + 1 / 3), hue2rgb(p, q, h), hue2rgb(p, q, h - 1 / 3)];
}

function hueDistance(h1: number, h2: number): number {
  const d = Math.abs(h1 - h2);
  return Math.min(d, 1 - d);
}

function boostColor(r: number, g: number, b: number, minSat = 0.62, targetLum?: number): RGBTuple {
  const [h, s, l] = rgbToHsl(r, g, b);
  const sat = s < 0.08 ? 0.58 : Math.max(s, minSat);
  const hue = s < 0.08 ? 0.62 : h;
  const lum = targetLum !== undefined ? targetLum : Math.min(0.68, Math.max(0.36, l));
  return hslToRgb(hue, Math.min(0.95, sat), lum);
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}

export async function extractPaletteFromCover(url?: string | null): Promise<Palette4> {
  if (!url) return DEFAULT_PALETTE;
  try {
    const img = await loadImage(url);
    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return DEFAULT_PALETTE;

    ctx.drawImage(img, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;

    interface Bucket {
      r: number;
      g: number;
      b: number;
      h: number;
      s: number;
      l: number;
      score: number;
      count: number;
    }

    const buckets = new Map<string, Bucket>();

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 180) continue;
      const r = data[i] / 255;
      const g = data[i + 1] / 255;
      const b = data[i + 2] / 255;
      const [h, s, l] = rgbToHsl(r, g, b);

      // Ignore nearly pure white or pure black pixels
      if (l < 0.08 || l > 0.92) continue;

      const qr = Math.round(r * 10);
      const qg = Math.round(g * 10);
      const qb = Math.round(b * 10);
      const key = `${qr}-${qg}-${qb}`;
      const score = (s * 2.2 + 0.35) * (1 - Math.abs(l - 0.52) * 0.9);

      const existing = buckets.get(key);
      if (existing) {
        existing.r += r;
        existing.g += g;
        existing.b += b;
        existing.score += score;
        existing.count += 1;
      } else {
        buckets.set(key, { r, g, b, h, s, l, score, count: 1 });
      }
    }

    const sorted = Array.from(buckets.values())
      .map((b) => {
        const ar = b.r / b.count;
        const ag = b.g / b.count;
        const ab = b.b / b.count;
        const [h, s, l] = rgbToHsl(ar, ag, ab);
        return { r: ar, g: ag, b: ab, h, s, l, score: b.score };
      })
      .sort((a, b) => b.score - a.score);

    if (sorted.length === 0) {
      // Monochrome cover fallback: subtle cosmic blue/violet/amber
      return [
        [0.45, 0.58, 0.95],
        [0.72, 0.42, 0.94],
        [0.95, 0.56, 0.36],
        [0.03, 0.04, 0.08],
      ];
    }

    const c1Raw = sorted[0];
    const c1 = boostColor(c1Raw.r, c1Raw.g, c1Raw.b, 0.65, 0.55);

    const c2Raw =
      sorted.find((c) => hueDistance(c.h, c1Raw.h) > 0.14) ??
      sorted[Math.min(1, sorted.length - 1)];
    let c2 = boostColor(c2Raw.r, c2Raw.g, c2Raw.b, 0.60, 0.50);
    if (hueDistance(c2Raw.h, c1Raw.h) <= 0.06) {
      // Shift hue nicely for rich lava contrast
      const [h1, s1] = rgbToHsl(c1[0], c1[1], c1[2]);
      c2 = hslToRgb((h1 + 0.16) % 1, Math.max(0.68, s1), 0.52);
    }

    const c3Raw =
      sorted.find(
        (c) => hueDistance(c.h, c1Raw.h) > 0.12 && hueDistance(c.h, c2Raw.h) > 0.12
      ) ?? sorted[Math.min(2, sorted.length - 1)];
    let c3 = boostColor(c3Raw.r, c3Raw.g, c3Raw.b, 0.58, 0.46);
    if (
      hueDistance(c3Raw.h, c1Raw.h) <= 0.06 &&
      hueDistance(c3Raw.h, c2Raw.h) <= 0.06
    ) {
      const [h1, s1] = rgbToHsl(c1[0], c1[1], c1[2]);
      c3 = hslToRgb((h1 + 0.62) % 1, Math.max(0.62, s1), 0.46);
    }

    // Deep tinted background base derived from dominant hue
    const [hBase] = rgbToHsl(c1[0], c1[1], c1[2]);
    const bgBase = hslToRgb(hBase, 0.52, 0.055);

    return [c1, c2, c3, bgBase];
  } catch {
    return DEFAULT_PALETTE;
  }
}
