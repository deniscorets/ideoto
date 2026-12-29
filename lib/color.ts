type Rgb = [number, number, number];
export type Hsv = { h: number; s: number; v: number };

const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const hexOf = (rgb: Rgb) => "#" + rgb.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");
const light = (hex: string) => {
  const [r, g, b] = rgbOf(hex).map((x) => (x / 255 <= 0.04045 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a: string, b: string) {
  const x = light(a), y = light(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** The nearest shade, darker or lighter, that stands out enough against the other colour. */
function shade(hex: string, to: 0 | 255, against: string, least: number) {
  const from = rgbOf(hex);
  for (let part = 0; part < 1; part += 0.02) {
    const next = hexOf(from.map((x) => x + (to - x) * part) as Rgb);
    if (contrast(next, against) >= least) return next;
  }
  return to ? "#ffffff" : "#000000";
}
const ink = (fill: string) => (contrast(fill, "#ffffff") >= 3 ? "#ffffff" : shade(fill, 0, fill, 6));

export const isHex = (color: string) => /^#[0-9a-f]{6}$/.test(color);
/** "#1F7BFF", "1f7bff" and "17f" are all colours. */
export function readHex(text: string) {
  const t = text.trim().replace(/^#/, "").toLowerCase(), full = t.length === 3 ? [...t].map((c) => c + c).join("") : t;
  return isHex("#" + full) ? "#" + full : undefined;
}

const known = new Map<string, { fill: string; ink: string; tone: string }>();
/** Any colour made usable in both themes: never lost on the background, with readable text of its own shade. */
export function shadesOf(hex: string) {
  let found = known.get(hex);
  if (!found) {
    const day = shade(hex, 0, "#ffffff", 1.35), night = shade(hex, 255, "#1d1f23", 1.7);
    found = { fill: `light-dark(${day}, ${night})`, ink: `light-dark(${ink(day)}, ${ink(night)})`, tone: `light-dark(${shade(hex, 0, "#eef1f6", 4.5)}, ${shade(hex, 255, "#343840", 4.5)})` };
    if (known.size > 500) known.clear();
    known.set(hex, found);
  }
  return found;
}

export function toHsv(hex: string): Hsv {
  const [r, g, b] = rgbOf(hex), most = Math.max(r, g, b), d = most - Math.min(r, g, b);
  const h = !d ? 0 : most === r ? ((g - b) / d + 6) % 6 : most === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: most ? d / most : 0, v: most / 255 };
}
export function fromHsv({ h, s, v }: Hsv) {
  const part = (n: number) => { const k = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); };
  return hexOf([part(5), part(3), part(1)]);
}
