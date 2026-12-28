import { useEffect, useRef } from 'react';
import { PROFILES, useProfile } from '../utils/performance';
import type { Sky } from '../utils/weather';

interface Drop {
  x: number;
  y: number;
  z: number; // depth: far drops are slower, shorter and fainter
  p: number; // phase
}

/* Rain, snow, wind, lightning and hurricane, drawn on one canvas.
 * The clock takes part: the little cloud circling it rains or snows, and a hurricane turns around it. */
export function WeatherLayer({ sky, strength, lightning }: { sky: Sky; strength: number; lightning: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  const profile = useProfile();

  useEffect(() => {
    const { frameMs, particles } = PROFILES[profile];
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    let w = 0;
    let h = 0;
    const fit = () => {
      w = el.width = window.innerWidth;
      h = el.height = window.innerHeight;
    };
    fit();
    window.addEventListener('resize', fit);

    const make = (n: number): Drop[] => Array.from({ length: Math.round(n * particles) }, () => ({ x: Math.random() * w, y: Math.random() * h, z: 0.35 + Math.random() * 0.65, p: Math.random() * 6.28 }));
    const rainy = sky === 'rain' || sky === 'storm' || sky === 'hurricane';
    const level = strength / 100;
    const rain = make(rainy ? Math.round(80 + 620 * level) : 0);
    const snow = make(sky === 'snow' ? Math.round(60 + 440 * level) : 0);
    const gusts = make(sky === 'wind' ? 46 : sky === 'hurricane' ? 30 : 0);
    const swirl = make(sky === 'hurricane' ? 320 : 0);
    const fromCloud = make(sky === 'rain' || sky === 'storm' || sky === 'snow' ? 18 : 0);
    fromCloud.forEach((d) => (d.y = Math.random() * 120));
    const slant = sky === 'hurricane' ? 0.75 : sky === 'storm' ? 0.28 : 0.12;

    const flashes = lightning && (sky === 'rain' || sky === 'storm' || sky === 'hurricane') && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let nextFlash = 2500;
    let flash = 0;
    let bolt: [number, number][] = [];

    let frame = 0;
    let last = performance.now();
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const ms = now - last;
      if (ms < frameMs) return; // the performance profile sets how often it draws
      last = now;
      const t = Math.min(ms, 60) / 1000;
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = 'round';

      const ring = document.querySelector('[data-vyron-ring]')?.getBoundingClientRect();
      const cx = ring ? ring.x + ring.width / 2 : w / 2;
      const cy = ring ? ring.y + ring.height / 2 : h / 2;
      const radius = ring ? (ring.width * 178) / 376 : 178;

      // Rain in three depths, each one stroke.
      for (let layer = 0; layer < 3 && rain.length; layer++) {
        const z = 0.45 + layer * 0.27;
        ctx.strokeStyle = `rgba(190, 212, 245, ${0.16 + layer * 0.14})`;
        ctx.lineWidth = 0.6 + layer * 0.45;
        ctx.beginPath();
        for (let i = layer; i < rain.length; i += 3) {
          const d = rain[i];
          const speed = 900 * z * (0.9 + d.z * 0.25);
          d.y += speed * t;
          d.x += speed * slant * t;
          if (d.y > h) {
            d.y = -30;
            d.x = Math.random() * (w * (1 + slant)) - w * slant;
          }
          const len = 9 + 20 * z;
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - len * slant, d.y - len);
          // A small splash where a near drop lands.
          if (layer === 2 && d.y > h - 16) {
            ctx.moveTo(d.x - 4, h - 3);
            ctx.lineTo(d.x - 1, h - 8);
            ctx.moveTo(d.x + 4, h - 3);
            ctx.lineTo(d.x + 1, h - 8);
          }
        }
        ctx.stroke();
      }

      // Snow: soft flakes that sway as they sink.
      for (const d of snow) {
        d.p += t * (0.8 + d.z);
        d.y += (28 + 70 * d.z) * (0.7 + level * 0.6) * t;
        d.x += Math.sin(d.p) * 22 * t;
        if (d.y > h + 6) {
          d.y = -6;
          d.x = Math.random() * w;
        }
        ctx.fillStyle = `rgba(255, 255, 255, ${0.35 + d.z * 0.55})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, 0.8 + d.z * 2.4, 0, 6.29);
        ctx.fill();
      }

      // What falls from the cloud as it circles the clock (same place as the clock's seconds).
      if (fromCloud.length && ring) {
        const angle = ((Date.now() % 60000) / 1000 | 0) * (Math.PI / 30);
        const ox = cx + radius * Math.sin(angle);
        const oy = cy - radius * Math.cos(angle) + 8;
        ctx.strokeStyle = 'rgba(200, 222, 255, 0.85)';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 1.4;
        for (const d of fromCloud) {
          d.y = (d.y + (sky === 'snow' ? 45 : 190) * t) % 120;
          const x = ox + Math.sin(d.p) * 13;
          if (sky === 'snow') {
            ctx.beginPath();
            ctx.arc(x + Math.sin(d.y / 14 + d.p) * 4, oy + d.y, 1.6, 0, 6.29);
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.moveTo(x, oy + d.y);
            ctx.lineTo(x, oy + d.y + 8);
            ctx.stroke();
          }
        }
      }

      // Wind: long pale streaks.
      ctx.lineWidth = 1.2;
      for (const d of gusts) {
        d.x += (420 + 520 * d.z) * t;
        d.p += t * 3;
        if (d.x > w + 160) {
          d.x = -160;
          d.y = Math.random() * h;
        }
        ctx.strokeStyle = `rgba(215, 228, 240, ${0.1 + d.z * 0.24})`;
        ctx.beginPath();
        ctx.moveTo(d.x - 90 * d.z - 30, d.y);
        ctx.quadraticCurveTo(d.x - 40, d.y + Math.sin(d.p) * 14, d.x, d.y + Math.sin(d.p + 1) * 6);
        ctx.stroke();
      }

      // Hurricane: the whole clock becomes the eye of the storm.
      for (const d of swirl) {
        const r = radius * (0.55 + d.z * d.z * 1.9);
        d.p += (260 / r) * 2.4 * t;
        const arm = d.p + r / 70;
        ctx.strokeStyle = `rgba(205, 220, 240, ${0.55 - d.z * 0.38})`;
        ctx.lineWidth = 2.4 - d.z * 1.4;
        ctx.beginPath();
        ctx.arc(cx, cy, r, arm, arm + 0.22);
        ctx.stroke();
      }

      if (flashes) {
        nextFlash -= ms;
        if (nextFlash <= 0) {
          nextFlash = 4000 + Math.random() * 9000;
          flash = 1;
          let x = Math.random() * w;
          bolt = [[x, 0]];
          for (let y = 0; y < h * 0.65; y += 24 + Math.random() * 30) bolt.push([(x += (Math.random() - 0.5) * 60), y]);
        }
        if (flash > 0) {
          ctx.fillStyle = `rgba(200, 215, 255, ${flash * 0.22})`;
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = `rgba(245, 248, 255, ${flash})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          bolt.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.stroke();
          flash -= t * 3.5;
        }
      }
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', fit);
    };
  }, [sky, strength, lightning, profile]);

  return <canvas ref={canvas} aria-hidden="true" data-vyron-weather={sky} className="pointer-events-none fixed inset-0 z-20" />;
}
