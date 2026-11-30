# Source images for `npx @capacitor/assets generate --android` (app icon, adaptive icon, splash).
import math, subprocess, pathlib
PINE, TRACK, AMBER, WHITE = '#0f1d19', '#2a443d', '#f3b23c', '#ecf3ef'
out = pathlib.Path('assets'); out.mkdir(exist_ok=True)

def mark(size, width_ratio, bg=True):
    c = size / 2
    w = size * width_ratio
    h = w * 232 / 372
    sw = w * 38 / 372
    r = h / 2
    left, right, top, bottom = c - w / 2 + r, c + w / 2 - r, c - r, c + r
    d = f"M{c},{bottom} H{right} A{r},{r} 0 0 0 {right},{top} H{left} A{r},{r} 0 0 0 {left},{bottom} H{c}"
    L = 2 * (right - left) + 2 * math.pi * r
    r2 = r - sw * 0.62
    d2 = f"M{c},{c + r2} H{right} A{r2},{r2} 0 0 0 {right},{c - r2} H{left} A{r2},{r2} 0 0 0 {left},{c + r2} H{c}"
    tick = sw * 0.85
    rect = f'<rect width="{size}" height="{size}" fill="{PINE}"/>' if bg else ''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">{rect}
<path d="{d}" fill="none" stroke="{TRACK}" stroke-width="{sw}"/>
<path d="{d2}" fill="none" stroke="{TRACK}" stroke-width="{max(2, w / 135)}" stroke-dasharray="{w / 45} {w / 26}"/>
<path d="{d}" fill="none" stroke="{AMBER}" stroke-width="{sw}" stroke-linecap="round" stroke-dasharray="{L * 0.78} {L}"/>
<line x1="{c}" x2="{c}" y1="{bottom - tick}" y2="{bottom + tick}" stroke="{WHITE}" stroke-width="{w / 46}" stroke-linecap="round"/></svg>'''

def png(name, svg, px):
    p = out / (name + '.svg'); p.write_text(svg)
    subprocess.run(['rsvg-convert', '-w', str(px), '-h', str(px), str(p), '-o', str(out / (name + '.png'))], check=True)
    p.unlink()

png('icon-only', mark(1024, 0.727), 1024)
png('icon-foreground', mark(1024, 0.76, bg=False), 1024)
png('icon-background', f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="{PINE}"/></svg>', 1024)
png('splash', mark(2732, 0.22), 2732)
png('splash-dark', mark(2732, 0.22), 2732)
print('ok')
