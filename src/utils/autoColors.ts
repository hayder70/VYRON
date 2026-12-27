/** Clock colours that suit the desktop: taken from the wallpaper, kept readable. */
export interface ClockColors {
  digits: string;
  bg: string;
}

function toHex(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function toHsl(r: number, g: number, b: number) {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const h = max === R ? ((G - B) / d + 6) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return { h: h * 60, s: Math.min(1, s), l };
}

/** Bright digits on a deep ground, or the reverse over a light desktop. A grey desktop gets warm ivory. */
export function colorsFor(r: number, g: number, b: number, isLight: boolean): ClockColors {
  const { h, s } = toHsl(r, g, b);
  const grey = s < 0.14;
  const hue = grey ? 38 : h;
  return isLight
    ? { digits: toHex(hue, grey ? 0.2 : 0.65, 0.22), bg: toHex(hue, 0.35, 0.94) }
    : { digits: toHex(hue, grey ? 0.55 : 0.85, grey ? 0.86 : 0.72), bg: toHex(hue, grey ? 0.14 : 0.45, 0.08) };
}

export function hexColors(hex: string, isLight: boolean): ClockColors {
  const n = parseInt(hex.replace('#', ''), 16) || 0;
  return colorsFor((n >> 16) & 255, (n >> 8) & 255, n & 255, isLight);
}

/** The most colourful tone of a picture; resolves to nothing if it cannot be read. */
export function sampleImage(url: string): Promise<[number, number, number] | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 24;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, 24, 24);
        const { data } = ctx.getImageData(0, 0, 24, 24);
        let [r, g, b, total] = [0, 0, 0, 0];
        for (let i = 0; i < data.length; i += 4) {
          const c = toHsl(data[i], data[i + 1], data[i + 2]);
          // Vivid, mid-bright pixels speak for the picture; near black and white say little.
          const weight = 0.02 + c.s * c.s * (1 - Math.abs(c.l - 0.55) * 1.6 > 0 ? 1 - Math.abs(c.l - 0.55) * 1.6 : 0);
          r += data[i] * weight;
          g += data[i + 1] * weight;
          b += data[i + 2] * weight;
          total += weight;
        }
        resolve([r / total, g / total, b / total]);
      } catch {
        resolve(null); // a picture from another site that does not allow reading
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
