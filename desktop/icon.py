# 依 icon.svg 的圖形畫成 icon.ico（放大 4 倍畫再縮小，邊緣才平滑）。python desktop/icon.py
import math, os
from PIL import Image, ImageDraw
S = 4; im = Image.new('RGBA', (512 * S, 512 * S)); d = ImageDraw.Draw(im)
q = lambda *p: [v * S for v in p]
def pie(cx, cy, r, a, b): return [((cx + r * math.cos(math.radians(t))) * S, (cy + r * math.sin(math.radians(t))) * S) for t in range(a, b + 1)]
def cub(p0, p1, p2, p3): return [tuple(S * ((1 - t) ** 3 * p0[i] + 3 * (1 - t) ** 2 * t * p1[i] + 3 * (1 - t) * t * t * p2[i] + t ** 3 * p3[i]) for i in (0, 1)) for t in [k / 40 for k in range(41)]]
W = '#f4f1e8'
d.rounded_rectangle(q(0, 0, 512, 512), 96 * S, fill='#2e2f33')
d.polygon([(104 * S, 208 * S), (360 * S, 208 * S)] + pie(260, 292, 100, 0, 90) + pie(204, 292, 100, 90, 180), fill=W)
d.polygon([(124 * S, 226 * S), (340 * S, 226 * S), (340 * S, 250 * S)] + cub((340, 250), (300, 276), (270, 240), (232, 256)) + cub((232, 256), (194, 272), (162, 274), (124, 254)), fill='#9dbb6a')
d.polygon(pie(386, 276, 56, -90, 90) + pie(386, 276, 32, -90, 90)[::-1], fill=W)
d.rectangle(q(356, 220, 386, 244), fill=W); d.rectangle(q(350, 308, 386, 332), fill=W)
d.polygon(q(212, 236, 372, 76, 402, 106, 242, 266, 200, 278), fill='#e8a04c'); d.polygon(q(212, 236, 242, 266, 200, 278), fill='#3a2b20')
im.resize((256, 256), Image.LANCZOS).save(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'icon.ico'), sizes=[(n, n) for n in (16, 24, 32, 48, 64, 128, 256)])
