"""Comparison sheets "reference | render" (run with py -3.13).

  py -3.13 blender/tools/compare.py one bear [--preview] [--tag iter1]   -> blender/out/compare/bear_iter1.jpg
  py -3.13 blender/tools/compare.py all [--preview]                    -> blender/out/compare_all.png

The render (transparent PNG) is composited over the studio background colour of the sheet so both
halves are judged on the same backdrop; both are scaled to the same height.
"""
import argparse
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refs import BOXES, NAMES, ORDER, OUT, SHEET  # noqa: E402

BG = (250, 218, 185)  # palette.json studio.bg (#fadab9)
STILLS = os.path.join(OUT, "tmp", "stills")


def font(size):
    for f in ("C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf"):
        if os.path.exists(f):
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


def ref_crop(name):
    im = Image.open(SHEET).convert("RGB")
    return im.crop(BOXES[name])


def render_img(name, preview=False):
    stem = name + ("_preview" if preview else "")
    p = os.path.join(STILLS, stem + ".png")
    if not os.path.exists(p):
        return None
    rgba = Image.open(p).convert("RGBA")
    bbox = rgba.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    bg = Image.new("RGBA", rgba.size, BG + (255,))
    bg.alpha_composite(rgba)
    img = bg.convert("RGB")
    if bbox:
        l, t, r, b = bbox
        pad = int(0.04 * max(r - l, b - t))
        img = img.crop((max(0, l - pad), max(0, t - pad), min(img.width, r + pad), min(img.height, b + pad)))
    return img


def pair(name, h, preview=False):
    ref = ref_crop(name)
    ren = render_img(name, preview)
    ref = ref.resize((round(ref.width * h / ref.height), h), Image.LANCZOS)
    if ren is None:
        ren = Image.new("RGB", (h * 3 // 4, h), (230, 230, 230))
    else:
        ren = ren.resize((round(ren.width * h / ren.height), h), Image.LANCZOS)
    gap = max(6, h // 60)
    out = Image.new("RGB", (ref.width + ren.width + gap, h + h // 9), (255, 255, 255))
    out.paste(ref, (0, h // 9))
    out.paste(ren, (ref.width + gap, h // 9))
    d = ImageDraw.Draw(out)
    f = font(max(12, h // 20))
    d.text((6, 2), "%s — референс" % NAMES[name], fill=(60, 40, 30), font=f)
    d.text((ref.width + gap + 6, 2), "рендер Blender", fill=(60, 40, 30), font=f)
    return out


def one(name, preview, tag):
    os.makedirs(os.path.join(OUT, "compare"), exist_ok=True)
    img = pair(name, 640, preview)
    path = os.path.join(OUT, "compare", "%s_%s.jpg" % (name, tag))
    img.save(path, quality=86)
    print(path)


def all_sheet(preview):
    tiles = [pair(n, 420, preview) for n in ORDER]
    cols = 4
    h = max(t.height for t in tiles)
    pad = 24
    rows = [tiles[i:i + cols] for i in range(0, len(tiles), cols)]
    widths = [sum(t.width for t in r) + pad * (len(r) + 1) for r in rows]
    sheet = Image.new("RGB", (max(widths), len(rows) * (h + pad) + pad + 50), (255, 255, 255))
    d = ImageDraw.Draw(sheet)
    d.text((pad, 10), "NUKS Digital — 8 зверушек: референс | рендер Blender (Cycles)", fill=(60, 40, 30), font=font(28))
    for ri, r in enumerate(rows):
        x = pad + (sheet.width - widths[ri]) // 2
        y = 50 + pad + ri * (h + pad)
        for t in r:
            sheet.paste(t, (x, y))
            x += t.width + pad
    path = os.path.join(OUT, "compare_all.png")
    sheet.save(path, optimize=True)
    print(path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["one", "all"])
    ap.add_argument("name", nargs="?")
    ap.add_argument("--preview", action="store_true")
    ap.add_argument("--tag", default="latest")
    a = ap.parse_args()
    if a.mode == "one":
        one(a.name, a.preview, a.tag)
    else:
        all_sheet(a.preview)


if __name__ == "__main__":
    main()
