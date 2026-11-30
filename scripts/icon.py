# Generates the Cristis Runs icon set (SVG -> PNG via rsvg-convert).
import math, subprocess, pathlib
out = pathlib.Path('public'); (out/'icons').mkdir(parents=True, exist_ok=True)
PINE, TRACK, AMBER, WHITE = '#0f1d19', '#2a443d', '#f3b23c', '#ecf3ef'

def oval(cx, cy, w, h, sw):
    r = h/2; left = cx - w/2 + r; right = cx + w/2 - r; top = cy - r; bottom = cy + r
    d = f"M{cx},{bottom} H{right} A{r},{r} 0 0 0 {right},{top} H{left} A{r},{r} 0 0 0 {left},{bottom} H{cx}"
    length = 2*(right-left) + 2*math.pi*r
    return d, length

def mark(size=512, rounded=True, scale=1.0):
    c = size/2
    w, h, sw = 372*scale*size/512, 232*scale*size/512, 38*scale*size/512
    d, L = oval(c, c, w, h, sw)
    d2, _ = oval(c, c, w - 2*sw*0.62, h - 2*sw*0.62, 2)
    frac = 0.78
    rx = size*0.22 if rounded else 0
    tick = sw*0.85
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">
  <rect width="{size}" height="{size}" rx="{rx}" fill="{PINE}"/>
  <path d="{d}" fill="none" stroke="{TRACK}" stroke-width="{sw}"/>
  <path d="{d2}" fill="none" stroke="{TRACK}" stroke-width="{max(2, size/170)}" stroke-dasharray="{size/60} {size/34}"/>
  <path d="{d}" fill="none" stroke="{AMBER}" stroke-width="{sw}" stroke-linecap="round" stroke-dasharray="{L*frac} {L}"/>
  <line x1="{c}" x2="{c}" y1="{c + h/2 - tick}" y2="{c + h/2 + tick}" stroke="{WHITE}" stroke-width="{size/64}" stroke-linecap="round"/>
</svg>'''

def write(name, svg):
    (out/name).write_text(svg)

def png(svg_name, png_name, px):
    subprocess.run(['rsvg-convert', '-w', str(px), '-h', str(px), str(out/svg_name), '-o', str(out/png_name)], check=True)

write('favicon.svg', mark(512, True))
write('icons/icon.svg', mark(512, True))
write('icons/icon-maskable.svg', mark(512, False, 0.86))
write('icons/icon-full.svg', mark(512, False, 1.0))
png('icons/icon.svg', 'icons/icon-192.png', 192)
png('icons/icon.svg', 'icons/icon-512.png', 512)
png('icons/icon-maskable.svg', 'icons/icon-maskable-512.png', 512)
png('icons/icon-full.svg', 'apple-touch-icon.png', 180)

# Shortcut icons
plus = f'''<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><circle cx="48" cy="48" r="48" fill="{AMBER}"/><path d="M48 26v44M26 48h44" stroke="{PINE}" stroke-width="9" stroke-linecap="round"/></svg>'''
bars = f'''<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><circle cx="48" cy="48" r="48" fill="{PINE}"/><g fill="{AMBER}"><rect x="24" y="48" width="12" height="24" rx="3"/><rect x="42" y="30" width="12" height="42" rx="3"/><rect x="60" y="40" width="12" height="32" rx="3"/></g></svg>'''
write('icons/shortcut-add.svg', plus); write('icons/shortcut-stats.svg', bars)
png('icons/shortcut-add.svg', 'icons/shortcut-add-96.png', 96)
png('icons/shortcut-stats.svg', 'icons/shortcut-stats-96.png', 96)
print('icons ok')
