"""VYRON's own anime-style sceneries (no characters, nothing copied). Draws them and saves JPGs.
Run: python3 scripts/anime_art.py  (needs playwright and Chrome)."""
import math, pathlib, random
from playwright.sync_api import sync_playwright

W, H = 1920, 1080
OUT = pathlib.Path(__file__).resolve().parent.parent / 'src/assets/images'
R = random.Random(7)


def grad(i, stops):
    return f'<linearGradient id="{i}" x1="0" y1="0" x2="0" y2="1">' + ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops) + '</linearGradient>'


def circle(x, y, r, c, o=1.0, extra=''):
    return f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r:.1f}" fill="{c}" opacity="{o:.2f}" {extra}/>'


def stars(n, bottom):
    return ''.join(circle(R.uniform(0, W), R.uniform(0, bottom), R.choice([0.8, 1, 1.4, 2.2]), '#fff', R.uniform(0.25, 0.9)) for _ in range(n))


def ridge(base, amp, color, step=120):
    pts = [(x, base - R.uniform(0, amp)) for x in range(0, W + step, step)]
    d = f'M0 {H} L0 {pts[0][1]:.0f} ' + ' '.join(f'Q{x - step / 2:.0f} {y - amp * 0.35:.0f} {x} {y:.0f}' for x, y in pts[1:])
    return f'<path d="{d} L{W} {H} Z" fill="{color}"/>'


def branch(x, y, angle, length, width, depth, out, tips):
    x2, y2 = x + math.cos(angle) * length, y + math.sin(angle) * length
    out.append(f'<path d="M{x:.0f} {y:.0f} Q{(x + x2) / 2 + R.uniform(-30, 30):.0f} {(y + y2) / 2 + R.uniform(-30, 30):.0f} {x2:.0f} {y2:.0f}" stroke="#160d1c" stroke-width="{width:.1f}" fill="none" stroke-linecap="round"/>')
    if depth:
        for turn in (-0.55, 0.4):
            branch(x2, y2, angle + turn + R.uniform(-0.2, 0.2), length * 0.74, width * 0.62, depth - 1, out, tips)
    if depth < 3:
        tips.append((x2, y2))


def blossoms(tips):
    s = ''
    for x, y in tips:
        for _ in range(26):
            s += circle(x + R.gauss(0, 34), y + R.gauss(0, 24), R.uniform(5, 13), R.choice(['#ff9ec4', '#ffc4da', '#f277ad', '#ffdbe8']), R.uniform(0.55, 0.95))
    return s


def petals(n):
    return ''.join(f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="{R.uniform(6, 11):.0f}" ry="{R.uniform(3, 5):.0f}" transform="rotate({R.uniform(0, 180):.0f} {x:.0f} {y:.0f})" fill="#ffb7d3" opacity="{R.uniform(0.4, 0.9):.2f}"/>'
                   for x, y in ((R.uniform(0, W), R.uniform(120, H)) for _ in range(n)))


def sakura():
    wood, tips = [], []
    branch(-40, 130, 0.15, 250, 46, 4, wood, tips)
    branch(W + 40, 40, math.pi - 0.45, 190, 30, 3, wood, tips)
    moon = circle(1440, 300, 260, '#ffe9f2', 0.08) + circle(1440, 300, 190, '#ffe9f2', 0.14) + circle(1440, 300, 130, '#fff4f7')
    return (grad('s', [(0, '#0d0b24'), (0.55, '#33205a'), (1, '#8a3f7a')]), f'<rect width="{W}" height="{H}" fill="url(#s)"/>' + stars(260, 700) + moon
            + ridge(860, 130, '#3a2158') + ridge(940, 90, '#261640') + ridge(1030, 60, '#130c24') + ''.join(wood) + blossoms(tips) + petals(130))


def neon_city():
    body = f'<rect width="{W}" height="{H}" fill="url(#s)"/>' + stars(90, 400) + circle(360, 250, 92, '#bdf4ff') + circle(392, 228, 84, '#101238', 0.92)
    for layer, (color, low, high, glow) in enumerate([('#2a1d55', 260, 500, 0.35), ('#1a1238', 180, 420, 0.6), ('#0b0819', 110, 300, 0.9)]):
        x = -20
        while x < W:
            w, h = R.randint(80, 190), R.randint(low, high)
            top = 900 - h
            body += f'<rect x="{x}" y="{top}" width="{w}" height="{h + 180}" fill="{color}"/>'
            for wy in range(top + 18, 880, 30):
                for wx in range(x + 12, x + w - 18, 24):
                    if R.random() < 0.2 + layer * 0.05:
                        body += f'<rect x="{wx}" y="{wy}" width="10" height="14" fill="{R.choice(["#ffd27a", "#7ae7ff", "#ff6fb5"])}" opacity="{glow}"/>'
            if layer == 1 and R.random() < 0.45:
                body += f'<rect x="{x + 14}" y="{top + 40}" width="16" height="{R.randint(80, 170)}" rx="6" fill="{R.choice(["#ff4fa3", "#36e0ff", "#a678ff"])}" filter="url(#g)"/>'
            x += w + R.randint(4, 30)
    body += f'<rect y="900" width="{W}" height="180" fill="#090717"/>'
    for _ in range(170):
        body += f'<rect x="{R.uniform(0, W):.0f}" y="{R.uniform(910, 1070):.0f}" width="{R.uniform(20, 130):.0f}" height="2.5" fill="{R.choice(["#ff4fa3", "#36e0ff", "#a678ff", "#ffd27a"])}" opacity="{R.uniform(0.15, 0.6):.2f}"/>'
    for _ in range(520):
        x, y = R.uniform(0, W), R.uniform(0, H)
        body += f'<path d="M{x:.0f} {y:.0f} l-10 34" stroke="#cfe8ff" stroke-width="1.2" opacity="{R.uniform(0.06, 0.22):.2f}"/>'
    return (grad('s', [(0, '#070a24'), (0.6, '#2b1a5e'), (1, '#a0357f')]) + '<filter id="g" x="-200%" y="-50%" width="500%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>', body)


def cloud(cx, cy, size):
    lumps = [(cx + R.gauss(0, size), cy - abs(R.gauss(0, size * 0.38)), R.uniform(size * 0.25, size * 0.55)) for _ in range(34)]
    return (''.join(circle(x, y + 22, r, '#b9d8f5') for x, y, r in lumps) + ''.join(circle(x, y, r, '#f4faff') for x, y, r in lumps)
            + ''.join(circle(x - r * 0.18, y - r * 0.22, r * 0.62, '#fff') for x, y, r in lumps))


def summer():
    body = f'<rect width="{W}" height="{H}" fill="url(#s)"/>' + cloud(1480, 640, 170) + cloud(330, 720, 140) + cloud(980, 240, 45)
    body += ridge(880, 110, '#4f9d69', 240) + ridge(970, 80, '#2f7a52', 200) + ridge(1060, 70, '#1d5a3e', 160)
    for x in (200, 560):
        body += f'<path d="M{x} 1080 V560 M{x - 55} 600 H{x + 55} M{x - 38} 640 H{x + 38}" stroke="#16324a" stroke-width="12" fill="none"/>'
    for y in (600, 640):
        body += f'<path d="M-20 {y - 40} Q200 {y + 40} 200 {y} Q380 {y + 70} 560 {y} Q1100 {y + 130} 1940 {y - 90}" stroke="#16324a" stroke-width="2.5" fill="none" opacity=".75"/>'
    for _ in range(9):
        x, y = R.uniform(700, 1300), R.uniform(300, 470)
        body += f'<path d="M{x:.0f} {y:.0f} q9 -9 18 0 q9 -9 18 0" stroke="#173a63" stroke-width="3" fill="none"/>'
    return (grad('s', [(0, '#1d5fbf'), (0.55, '#57a8ee'), (1, '#cfeeff')]), body)


def torii():
    gate = '<path d="M770 560 Q960 590 1150 560 L1140 598 Q960 625 780 598 Z M815 645 H1105 V672 H815 Z M850 598 H884 L872 860 H838 Z M1036 598 H1070 L1082 860 H1048 Z M946 605 H974 V646 H946 Z"'
    body = f'<rect width="{W}" height="{H}" fill="url(#s)"/>' + circle(1470, 640, 300, '#ffd9a0', 0.16) + circle(1470, 660, 185, '#ffe2ae')
    body += '<g transform="translate(-330 0)"><path d="M120 800 Q560 640 760 430 Q800 395 840 430 Q1010 640 1400 800 Z" fill="#6c3a72" opacity=".75"/><path d="M706 486 Q760 430 760 430 Q800 395 840 430 L900 500 L852 486 L820 515 L790 478 L755 505 Z" fill="#ffe9dd" opacity=".8"/></g>'
    body += ridge(800, 60, '#3b2150', 160) + f'<rect y="795" width="{W}" height="285" fill="url(#w)"/>'
    for _ in range(230):
        x = R.gauss(1470, 230)
        body += f'<rect x="{x:.0f}" y="{R.uniform(805, 1075):.0f}" width="{R.uniform(14, 90):.0f}" height="3" fill="#ffd39a" opacity="{R.uniform(0.1, 0.55):.2f}"/>'
    body += f'<g transform="translate(510 0)">{gate} fill="#2a0f22"/><g transform="translate(0 1720) scale(1 -1)" opacity=".3">{gate} fill="#2a0f22"/></g></g>'
    for _ in range(14):
        x, y = R.uniform(150, 1750), R.uniform(150, 380)
        body += f'<path d="M{x:.0f} {y:.0f} q10 -10 20 0 q10 -10 20 0" stroke="#2a0f22" stroke-width="3" fill="none" opacity=".7"/>'
    return (grad('s', [(0, '#2b1c55'), (0.45, '#a8467a'), (0.75, '#ff9466'), (1, '#ffc27d')]) + grad('w', [(0, '#c4607a'), (0.4, '#5a2b63'), (1, '#1c1136')]), body)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    page = b.new_page(viewport={'width': W, 'height': H})
    for name, scene in (('sakura', sakura), ('neon', neon_city), ('summer', summer), ('torii', torii)):
        R.seed(len(name) * 101)
        defs, body = scene()
        page.set_content(f'<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}"><defs>{defs}</defs>{body}</svg>')
        page.screenshot(path=str(OUT / f'vyron_anime_{name}.jpg'), type='jpeg', quality=86)
    b.close()
