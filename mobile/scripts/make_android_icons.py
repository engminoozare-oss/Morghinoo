#!/usr/bin/env python3
"""آیکن‌ها و صفحه‌ی شروع اندروید را از آیکن‌های خود مرغینو (پوشه‌ی icons) می‌سازد.

اجرا:  python3 mobile/scripts/make_android_icons.py
"""
import os
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
RES = os.path.join(ROOT, 'mobile', 'android', 'app', 'src', 'main', 'res')

maskable = Image.open(os.path.join(ROOT, 'icons', 'icon-maskable-512.png')).convert('RGBA')
icon = Image.open(os.path.join(ROOT, 'icons', 'icon-512.png')).convert('RGBA')

CREAM = (246, 242, 234, 255)   # همان background_color مانیفست
DENSITIES = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}


def resized(img, size):
    return img.resize((size, size), Image.LANCZOS)


def round_icon(size):
    im = resized(maskable, size)
    mask = Image.new('L', (size * 4, size * 4), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(im, (0, 0), mask.resize((size, size), Image.LANCZOS))
    return out


for name, f in DENSITIES.items():
    d = os.path.join(RES, 'mipmap-' + name)
    os.makedirs(d, exist_ok=True)
    legacy = int(48 * f)
    fg = int(108 * f)
    resized(icon, legacy).save(os.path.join(d, 'ic_launcher.png'))
    round_icon(legacy).save(os.path.join(d, 'ic_launcher_round.png'))
    # آیکن maskable تمام‌قد است و مرغ در ناحیه‌ی امن وسط قرار دارد
    resized(maskable, fg).save(os.path.join(d, 'ic_launcher_foreground.png'))

# صفحه‌ی شروع: زمینه‌ی کرم و آیکن در وسط
for root, _dirs, files in os.walk(RES):
    for fn in files:
        if fn != 'splash.png':
            continue
        p = os.path.join(root, fn)
        w, h = Image.open(p).size
        out = Image.new('RGBA', (w, h), CREAM)
        s = int(min(w, h) * 0.32)
        ic = resized(icon, s)
        out.paste(ic, ((w - s) // 2, (h - s) // 2), ic)
        out.convert('RGB').save(p)

print('android icons + splash ready')
