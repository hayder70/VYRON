"""VYRON's calm sceneries: layered, hazy, painted by code (nothing copied, no characters).
Run: python3 scripts/calm_art.py  (needs playwright and Chrome)."""
import base64, pathlib
from playwright.sync_api import sync_playwright

OUT = pathlib.Path(__file__).resolve().parent.parent / 'src/assets/images'
JS = r"""
(name) => {
const W = 1920, H = 1080;
const c = document.createElement('canvas'); c.width = W; c.height = H;
const g = c.getContext('2d');
let seed = [...name].reduce((s, ch) => s * 31 + ch.charCodeAt(0), 7) % 2147483647;
const R = (a = 1, b = 0) => { seed = seed * 48271 % 2147483647; return b + (seed / 2147483647) * (a - b); };
const lin = (y0, y1, stops) => { const l = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, col]) => l.addColorStop(o, col)); return l; };
const sky = (stops, h = H) => { g.fillStyle = lin(0, h, stops); g.fillRect(0, 0, W, h); };
const glow = (x, y, r, rgb, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(0.45, `rgba(${rgb},${a * 0.35})`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
const dot = (x, y, r, col, blur = 0) => { g.filter = blur ? `blur(${blur}px)` : 'none'; g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.filter = 'none'; };
const stars = (n, bottom) => { for (let i = 0; i < n; i++) { const big = R() > 0.97; dot(R(W), R(bottom) * R(1, 0.45), big ? R(2.2, 1.4) : R(1.2, 0.35), `rgba(255,255,255,${R(0.9, 0.2)})`); if (big) glow(R(W), R(bottom * 0.7), 14, '210,225,255', 0.35); } };
// A mountain line by midpoint displacement: the same rock at every scale.
const profile = (y0, y1, rough, peaks = []) => {
  let pts = [[0, y0], ...peaks, [W, y1]];
  for (let amp = rough, i = 0; i < 8; i++, amp *= 0.54) pts = pts.flatMap((p, j) => j ? [[(p[0] + pts[j - 1][0]) / 2, (p[1] + pts[j - 1][1]) / 2 + R(amp, -amp)], p] : [p]);
  return pts;
};
const land = (pts, fill, bottom = H) => { g.fillStyle = fill; g.beginPath(); g.moveTo(0, bottom); pts.forEach(([x, y]) => g.lineTo(x, y)); g.lineTo(W, bottom); g.fill(); };
const mist = (y, h, rgb, a) => { g.fillStyle = lin(y - h, y + h, [[0, `rgba(${rgb},0)`], [0.5, `rgba(${rgb},${a})`], [1, `rgba(${rgb},0)`]]); g.fillRect(0, y - h, W, h * 2); };
const pine = (x, base, h, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x, base - h); for (let i = 1; i <= 7; i++) { const y = base - h + h * i / 7, w = h * 0.23 * i / 7 * R(1.15, 0.85); g.lineTo(x + w, y); g.lineTo(x + w * 0.35, y - h * 0.035); } for (let i = 7; i >= 1; i--) { const y = base - h + h * i / 7, w = h * 0.23 * i / 7 * R(1.15, 0.85); g.lineTo(x - w * 0.35, y - h * 0.035); g.lineTo(x - w, y); } g.fill(); };
// Still water: the picture above the shore, turned over, broken into soft strips.
const water = (shore, tint, a) => {
  const top = document.createElement('canvas'); top.width = W; top.height = shore; top.getContext('2d').drawImage(c, 0, 0);
  for (let y = shore; y < H; y += 3) { const d = (y - shore) / (H - shore); g.drawImage(top, 0, Math.max(0, shore - (y - shore) * 1.15 - 3), W, 3, Math.sin(y * 0.19) * d * 9 + R(3, -3) * d - 16, y, W + 32, 3.6); }
  g.fillStyle = lin(shore, H, [[0, `rgba(${tint},${a * 0.45})`], [1, `rgba(${tint},${a})`]]); g.fillRect(0, shore, W, H - shore);
  for (let i = 0; i < 260; i++) { const y = R(H, shore + 6); g.fillStyle = `rgba(255,255,255,${R(0.07, 0.015)})`; g.fillRect(R(W), y, R(160, 30), 1.4); }
};
const branch = (x, y, ang, len, w, depth, tips) => {
  const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
  g.strokeStyle = '#140b1c'; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + x2) / 2 + R(34, -34), (y + y2) / 2 + R(34, -34), x2, y2); g.stroke();
  if (depth) { branch(x2, y2, ang - 0.5 + R(0.2, -0.2), len * 0.76, w * 0.6, depth - 1, tips); branch(x2, y2, ang + 0.36 + R(0.2, -0.2), len * 0.72, w * 0.6, depth - 1, tips); }
  if (depth < 3) tips.push([x2, y2], [(x + x2) / 2, (y + y2) / 2]);
};
const flower = (x, y, r, col) => { g.save(); g.translate(x, y); g.rotate(R(6.3)); g.fillStyle = col; for (let i = 0; i < 5; i++) { g.rotate(Math.PI * 0.4); g.beginPath(); g.ellipse(0, -r * 0.55, r * 0.42, r * 0.6, 0, 0, 7); g.fill(); } g.restore(); dot(x, y, r * 0.18, '#ffd9a8'); };

if (name === 'moonlake') {
  sky([[0, '#070b1f'], [0.45, '#14275a'], [0.72, '#3d5c94']], 760); stars(520, 620);
  glow(1450, 250, 620, '170,200,255', 0.34); glow(1450, 250, 170, '225,235,255', 0.75); dot(1450, 250, 74, '#f4f7ff');
  dot(1428, 232, 15, 'rgba(180,195,230,0.35)', 4); dot(1470, 275, 22, 'rgba(180,195,230,0.28)', 5);
  land(profile(620, 560, 60, [[260, 430], [560, 640], [900, 700], [1330, 520], [1640, 600]]), lin(430, 760, [[0, '#2f4a7e'], [1, '#4a6698']]), 760); mist(700, 90, '150,180,230', 0.45);
  land(profile(640, 690, 45, [[420, 720], [760, 590], [1160, 730]]), '#1c2f5c', 760); mist(735, 60, '130,165,220', 0.4);
  land(profile(690, 700, 18, [[360, 748], [960, 766], [1500, 742]]), '#0d1836', 768);
  for (let i = 0; i < 130; i++) { const left = i % 2, x = left ? R(520) : R(W, 1500); pine(x, 772, R(130, 34), '#081028'); }
  water(768, '8,16,44', 0.72);
  g.filter = 'blur(2px)'; for (let i = 0; i < 90; i++) { const d = R(); g.fillStyle = `rgba(225,236,255,${R(0.4, 0.08)})`; g.fillRect(1450 + R(90, -90) * (0.4 + d), 776 + d * 290, R(60, 8), 2.4); } g.filter = 'none';
}
if (name === 'sakurapond') {
  sky([[0, '#1a1438'], [0.36, '#4b2f66'], [0.6, '#b0628c'], [0.72, '#f2a98f']], 760); stars(130, 300);
  glow(1180, 700, 640, '255,196,160', 0.55); dot(1180, 690, 92, '#ffe3c4');
  land(profile(640, 610, 40, [[420, 540], [800, 700], [1500, 590]]), '#8d5383', 760); mist(690, 90, '255,190,180', 0.4);
  land(profile(690, 670, 34, [[300, 720], [640, 640], [1020, 735], [1420, 690]]), '#553265', 760); mist(740, 55, '240,160,170', 0.35);
  land(profile(712, 718, 14, [[500, 752], [1100, 760], [1600, 738]]), '#2b1a40', 768);
  water(768, '34,18,58', 0.6);
  const tips = []; branch(-60, 80, 0.2, 270, 44, 4, tips); branch(-40, 250, -0.05, 150, 20, 3, tips);
  for (const [x, y] of tips) for (let i = 0; i < 30; i++) flower(x + R(52, -52) * R(1, 0.3), y + R(38, -38) * R(1, 0.3), R(12, 5), ['#ffc9dd', '#ffaecb', '#ffe4ee', '#e98fb6'][Math.floor(R(4))]);
  for (let i = 0; i < 46; i++) { const x = R(W), y = R(H, 180); g.save(); g.translate(x, y); g.rotate(R(3.2)); g.filter = R() > 0.8 ? 'blur(4px)' : 'none'; g.fillStyle = `rgba(255,190,214,${R(0.85, 0.35)})`; g.beginPath(); g.ellipse(0, 0, R(11, 5), R(5, 2.5), 0, 0, 7); g.fill(); g.restore(); }
}
if (name === 'aurora') {
  sky([[0, '#030817'], [0.6, '#0b2742'], [1, '#16475a']], 820); stars(620, 680);
  g.globalCompositeOperation = 'lighter';
  for (const [y0, rgb, a, amp, f] of [[330, '60,255,170', 0.2, 90, 0.0042], [250, '70,190,255', 0.12, 70, 0.0031], [420, '150,110,255', 0.09, 60, 0.005]]) {
    for (let x = -20; x < W + 20; x += 5) { const y = y0 + Math.sin(x * f + y0) * amp + Math.sin(x * f * 2.7) * amp * 0.35, h = 190 + 110 * Math.sin(x * 0.013 + y0) + R(40); const k = a * (0.55 + 0.45 * Math.sin(x * 0.021 + y0 * 2));
      g.fillStyle = lin(y - h, y + 34, [[0, `rgba(${rgb},0)`], [0.82, `rgba(${rgb},${k})`], [1, `rgba(${rgb},0)`]]); g.filter = 'blur(7px)'; g.fillRect(x, y - h, 7, h + 34); g.filter = 'none'; } }
  g.globalCompositeOperation = 'source-over';
  land(profile(700, 660, 55, [[360, 560], [700, 720], [1230, 520], [1620, 700]]), lin(520, 820, [[0, '#2a5670'], [1, '#12304a']]), 900); mist(760, 70, '110,200,200', 0.28);
  for (let row = 0; row < 3; row++) { const base = 830 + row * 100; const col = ['#0c2334', '#071726', '#030b14'][row]; land(profile(base - 20, base - 10, 14, [[640, base + 14], [1280, base + 8]]), col); for (let i = 0; i < 120; i++) { const x = R(W), edge = Math.abs(x - 960) / 960; pine(x, base + R(16), R(70, 34) * (0.55 + edge) + row * 14, col); } }
}
if (name === 'cloudsea') {
  sky([[0, '#2c3f78'], [0.38, '#7b77ad'], [0.6, '#e6a6a4'], [0.72, '#ffd2a6']]);
  glow(520, 690, 720, '255,214,160', 0.7); dot(520, 700, 76, '#fff3d8');
  const puffs = (y, col, lit, n, r) => {
    for (let i = 0; i < n * 2.2; i++) { const x = R(W + 200, -200), py = y + R(70, -18) + Math.sin(x * 0.006 + y) * 26, rx = R(r * 1.5, r * 0.45), ry = rx * R(0.55, 0.36);
      for (const [dy, fill] of [[-ry * 0.3, lit], [ry * 0.2, col]]) { g.filter = 'blur(13px)'; g.fillStyle = fill; g.beginPath(); g.ellipse(x, py + dy, rx, ry, 0, 0, 7); g.fill(); } g.filter = 'none'; }
    g.fillStyle = lin(y + 10, y + 100, [[0, col + '00'], [1, col]]); g.fillRect(0, y + 10, W, H - y);
  };
  land(profile(720, 690, 26, [[1180, 660], [1420, 450], [1640, 660]]), '#77699c'); puffs(742, '#b58fb0', '#f5c3b4', 90, 88);
  land(profile(860, 850, 20, [[120, 800], [330, 610], [560, 860]]), '#4a477c'); puffs(842, '#8f7aab', '#e9b4b6', 80, 108);
  land(profile(980, 930, 30, [[1500, 930], [1740, 700], [1880, 820]]), '#2c2f5c'); puffs(948, '#5d5990', '#b792b0', 70, 128); puffs(1060, '#3a3b6c', '#7a6c9e', 50, 130);
  g.strokeStyle = 'rgba(40,35,75,0.7)'; g.lineWidth = 2.6; for (let i = 0; i < 7; i++) { const x = R(1100, 720), y = R(330, 210), s = R(13, 7); g.beginPath(); g.moveTo(x - s, y); g.quadraticCurveTo(x - s / 2, y - s * 0.7, x, y); g.quadraticCurveTo(x + s / 2, y - s * 0.7, x + s, y); g.stroke(); }
}
if (name === 'starhill') {
  sky([[0, '#05061a'], [0.55, '#171a48'], [0.85, '#3d3570'], [1, '#7a558c']]); stars(900, 900);
  g.save(); g.translate(1000, 330); g.rotate(-0.55);
  for (let i = 0; i < 130; i++) dot(R(1200, -1200), R(90, -90) * R(1, 0.2), R(120, 30), `rgba(${R() > 0.5 ? '150,140,255' : '255,170,220'},${R(0.05, 0.012)})`, 40);
  for (let i = 0; i < 2600; i++) dot(R(1200, -1200), R(150, -150) * R() , R(1.1, 0.2), `rgba(235,235,255,${R(0.75, 0.1)})`);
  g.restore(); glow(1500, 1010, 560, '255,160,150', 0.3);
  land(profile(900, 860, 24, [[520, 950], [1100, 900]]), '#1b1b42');
  land(profile(990, 800, 8, [[500, 1000], [1000, 950], [1500, 778], [1760, 790]]), '#080a1c');
  const tips = []; g.strokeStyle = '#080a1c'; branch(1560, 800, -Math.PI / 2, 92, 26, 4, tips);
  for (const [x, y] of tips) for (let i = 0; i < 40; i++) dot(x + R(34, -34), y + R(26, -26), R(12, 4), '#080a1c');
  for (let i = 0; i < 900; i++) { const x = R(W), y = R(H, 985); g.strokeStyle = '#04050f'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + 40); g.quadraticCurveTo(x + R(6, -6), y + 14, x + R(14, -14), y); g.stroke(); }
  for (let i = 0; i < 40; i++) { const x = R(W), y = R(1040, 860); glow(x, y, R(16, 8), '255,224,140', 0.5); dot(x, y, 1.8, '#ffefb0'); }
}
// A fine grain keeps the soft colours from banding.
const d = g.getImageData(0, 0, W, H); for (let i = 0; i < d.data.length; i += 4) { const n = R(3.5, -3.5); d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } g.putImageData(d, 0, 0);
return c.toDataURL('image/jpeg', 0.9);
}
"""

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    page = b.new_page()
    for name in ('moonlake', 'sakurapond', 'aurora', 'cloudsea', 'starhill'):
        data = page.evaluate(JS, name)
        (OUT / f'vyron_calm_{name}.jpg').write_bytes(base64.b64decode(data.split(',')[1]))
    b.close()
