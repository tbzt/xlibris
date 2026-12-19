// Teinte « cuir » tirée de la couverture. Exige une image servie avec CORS.

const SAMPLE_SIZE = 32;

/** Couleur la plus présente, en favorisant les teintes vives. pixels : RVBA à plat. */
export function dominantColor(pixels) {
  const buckets = new Map();
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b, alpha] = pixels.slice(i, i + 4);
    if (alpha < 128) continue;
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bucket = buckets.get(key) ?? { r: 0, g: 0, b: 0, count: 0, weight: 0 };
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    bucket.count += 1;
    bucket.weight += 0.15 + (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    buckets.set(key, bucket);
  }
  if (!buckets.size) return null;
  const best = [...buckets.values()].reduce((a, b) => (b.weight > a.weight ? b : a));
  return [best.r, best.g, best.b].map((sum) => sum / best.count);
}

/** Désature et assombrit. La clarté maximale (27 %) garde le titre lisible (≥ 4,5:1). */
export function toLeather([red, green, blue]) {
  const [r, g, b] = [red / 255, green / 255, blue / 255];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const light = (max + min) / 2;
  let hue = 0;
  if (delta) {
    if (max === r) hue = ((g - b) / delta + 6) % 6;
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
  }
  const saturation = delta ? delta / (1 - Math.abs(2 * light - 1)) : 0;
  const s = Math.min(0.45, saturation * 0.6);
  const l = Math.min(0.27, Math.max(0.18, light * 0.6));

  const amplitude = s * Math.min(l, 1 - l);
  const channel = (n) => {
    const k = (n + hue * 2) % 12;
    const value = l - amplitude * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255).toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

/** Retourne une couleur #rrggbb, ou null si l'image est illisible (réseau, CORS). */
export async function leatherFromCover(url) {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = url;
  try {
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = SAMPLE_SIZE;
    canvas.height = SAMPLE_SIZE;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    const color = dominantColor(context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data);
    return color && toLeather(color);
  } catch {
    return null;
  }
}
