"""Draws the Tavern Deeds logo as 32x32 pixel art and writes the app's icons.

The gnome wears the game's crimson stepped hat and stands on a strip of the village's
grass with a gold coin, under the night sky, in the amber plank frame of the game's panels.

  python scripts/logo.py            (from web/)

Writes public/favicon.svg, public/icon-192.png, public/icon-512.png,
public/apple-touch-icon.png and ../brand/icon-1024.png.
"""
from pathlib import Path
from PIL import Image

N = 32
C = {
    'sky': '#141a33', 'sky2': '#1d2549', 'sky3': '#181f3f', 'star': '#ffd57a', 'dim': '#8c8fb8',
    'edge': '#1a110b', 'amber': '#ffb547', 'oak': '#7a5636', 'oak2': '#432d1b',
    'hat': '#e8574e', 'hat2': '#b8372f', 'brim': '#8f2a24',
    'face': '#f0c49a', 'eye': '#2a1e16', 'nose': '#e39a7a',
    'beard': '#f4f1ea', 'beard2': '#d9d4c8',
    'gold': '#ffd45c', 'gold2': '#f0a92e', 'gold3': '#a8661a', 'shine': '#fff3c4',
    'grass': '#5fae4a', 'grass2': '#3f8a3a', 'dirt': '#6b4a2e', 'dirt2': '#4f3520',
}

g = [[None] * N for _ in range(N)]


def put(x, y, c):
    if 0 <= x < N and 0 <= y < N:
        g[y][x] = c


def rect(x0, y0, w, h, c):
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            put(x, y, c)


# night sky, a little lighter towards the top
rect(0, 0, N, N, 'sky')
rect(2, 2, 28, 6, 'sky2')
rect(2, 8, 28, 6, 'sky3')
for x, y, c in [(5, 5, 'star'), (26, 5, 'star'), (8, 11, 'dim'), (23, 10, 'dim'), (4, 15, 'star'), (27, 15, 'dim'), (11, 3, 'dim'), (20, 3, 'dim')]:
    put(x, y, c)

# ground: grass over dirt, like the edge of the village's island
rect(2, 25, 28, 2, 'grass')
rect(2, 26, 28, 1, 'grass2')
rect(2, 27, 28, 3, 'dirt')
rect(2, 29, 28, 1, 'dirt2')

# hat: stepped, lit on the left like the game's voxels
for y, x0, w in [(4, 15, 2), (5, 15, 2), (6, 14, 4), (7, 14, 4), (8, 13, 6), (9, 13, 6), (10, 12, 8), (11, 12, 8), (12, 11, 10), (13, 11, 10)]:
    rect(x0, y, w, 1, 'hat')
    rect(x0 + w // 2, y, w - w // 2, 1, 'hat2')
rect(9, 14, 14, 1, 'brim')

# face
rect(11, 15, 10, 4, 'face')
rect(13, 16, 1, 1, 'eye')
rect(18, 16, 1, 1, 'eye')
rect(15, 17, 2, 2, 'nose')

# block beard
rect(10, 19, 12, 4, 'beard')
rect(17, 19, 5, 4, 'beard2')
rect(11, 23, 10, 1, 'beard')
rect(17, 23, 4, 1, 'beard2')
rect(12, 24, 8, 1, 'beard')
rect(17, 24, 3, 1, 'beard2')
rect(13, 25, 6, 1, 'beard2')

# gold coin resting on the grass, bottom right
coin = ['..ooo..', '.oGGGo.', 'oGsGGgo', 'oGGGGgo', 'oGGGggo', '.oggggo', '..ooo..']
for j, row in enumerate(coin):
    for i, ch in enumerate(row):
        c = {'o': 'gold3', 'G': 'gold', 'g': 'gold2', 's': 'shine'}.get(ch)
        if c:
            put(22 + i, 19 + j, c)
# a second coin on the left, half sunk in the grass
for i, ch in enumerate('.ooo.'):
    if ch == 'o':
        put(4 + i, 23, 'gold3')
rect(4, 24, 5, 1, 'gold')
put(4, 24, 'gold3'); put(8, 24, 'gold3'); put(5, 24, 'shine')

# amber plank frame: dark outer line, amber top, oak sides, dark bottom, cut corners
for i in range(N):
    put(i, 0, 'edge'); put(i, N - 1, 'edge'); put(0, i, 'edge'); put(N - 1, i, 'edge')
for i in range(1, N - 1):
    put(i, 1, 'amber'); put(1, i, 'oak'); put(N - 2, i, 'oak2'); put(i, N - 2, 'oak2')
put(1, 1, 'amber')
for x, y in [(0, 0), (1, 0), (0, 1), (N - 1, 0), (N - 2, 0), (N - 1, 1), (0, N - 1), (1, N - 1), (0, N - 2), (N - 1, N - 1), (N - 2, N - 1), (N - 1, N - 2)]:
    g[y][x] = None
for x, y in [(1, 1), (N - 2, 1), (1, N - 2), (N - 2, N - 2)]:
    g[y][x] = 'edge'

web = Path(__file__).resolve().parent.parent
brand = web.parent / 'brand'
brand.mkdir(exist_ok=True)

# SVG: one rect per horizontal run of a colour
runs = []
for y in range(N):
    x = 0
    while x < N:
        c = g[y][x]
        w = 1
        while x + w < N and g[y][x + w] == c:
            w += 1
        if c:
            runs.append(f'<rect x="{x}" y="{y}" width="{w}" height="1" fill="{C[c]}"/>')
        x += w
svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges">\n'
       '<!-- Tavern Deeds: a gnome in the crimson stepped hat with a gold coin, in the amber plank frame. Made by scripts/logo.py -->\n'
       + '\n'.join(runs) + '\n</svg>\n')
(web / 'public' / 'favicon.svg').write_text(svg, encoding='utf-8')
(brand / 'icon.svg').write_text(svg, encoding='utf-8')

img = Image.new('RGBA', (N, N), (0, 0, 0, 0))
for y in range(N):
    for x in range(N):
        if g[y][x]:
            h = C[g[y][x]].lstrip('#')
            img.putpixel((x, y), tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (255,))


def scaled(size, pad=0, bg=None):
    inner = size - 2 * pad
    k = inner // N
    big = img.resize((N * k, N * k), Image.NEAREST)
    out = Image.new('RGBA', (size, size), bg or (0, 0, 0, 0))
    off = (size - N * k) // 2
    out.alpha_composite(big, (off, off))
    return out


scaled(192).save(web / 'public' / 'icon-192.png')
scaled(512).save(web / 'public' / 'icon-512.png')
# iOS draws its own rounded corners and fills transparency with black: give it a full square
scaled(180, pad=0, bg=(20, 26, 51, 255)).save(web / 'public' / 'apple-touch-icon.png')
scaled(1024).save(brand / 'icon-1024.png')
print('wrote', len(runs), 'runs')
