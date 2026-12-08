"""Measure material colours on the reference sheet and write blender/palette.json.

Run: py -3.13 blender/tools/palette.py
Each colour is the mean sRGB colour of a small box (sheet pixels, 1072x711) lying fully inside the
material. A debug overlay with the boxes is saved to blender/out/palette_regions.png.
"""
import json
import os
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refs import BLENDER_DIR, OUT, SHEET  # noqa: E402

# key: (left, top, right, bottom) on the sheet
REGIONS = {
    "studio": {
        "bg": (1000, 640, 1060, 700),
        "bg_top": (480, 10, 540, 40),
    },
    "bear": {
        "fur": (40, 520, 80, 560),
        "fur_head": (120, 405, 140, 428),
        "muzzle": (165, 425, 190, 438),
        "nose": (180, 389, 195, 401, "dark"),
        "ear_inner": (86, 376, 95, 388),
        "brow": (126, 372, 140, 383, "dark"),
        "denim": (110, 610, 140, 640),
        "pocket": (150, 555, 190, 580),
        "button": (131, 512, 136, 520),
        "foot": (75, 675, 120, 690),
    },
    "monkey": {
        "fur": (108, 262, 122, 278),
        "fur_head": (125, 115, 135, 130),
        "face": (140, 108, 150, 118),
        "ear": (90, 140, 105, 158),
        "nose": (197, 113, 203, 117),
        "vest": (160, 215, 175, 240),
        "button": (186, 203, 190, 206),
        "hand": (120, 300, 132, 315),
        "foot": (130, 325, 155, 335),
        "tail": (35, 255, 42, 275),
        "brow": (145, 86, 163, 97, "dark"),
    },
    "rabbit": {
        "fur": (352, 285, 368, 300),
        "fur_head": (412, 110, 424, 118),
        "muzzle": (440, 152, 450, 158),
        "chest": (428, 225, 440, 240),
        "ear_inner": (345, 30, 355, 60),
        "nose": (440, 141, 445, 145),
        "scarf": (410, 186, 430, 196),
        "tail": (325, 295, 335, 315),
        "paw": (380, 328, 395, 336),
        "brow": (392, 115, 404, 126, "dark"),
    },
    "turtle": {
        "shell": (600, 160, 645, 185),
        "groove": (650, 197, 652, 200),
        "skin": (735, 215, 750, 225),
        "leg": (650, 310, 670, 325),
        "beak": (748, 186, 756, 192),
        "toe": (660, 335, 668, 340),
        "plastron": (690, 300, 705, 310),
        "brow": (704, 168, 716, 186, "dark"),
    },
    "fox": {
        "fur": (925, 62, 940, 72),
        "fur_body": (870, 230, 885, 245),
        "cream": (890, 180, 910, 200),
        "legs": (880, 280, 890, 300),
        "ear_inner": (838, 40, 848, 55),
        "ear_tip": (832, 25, 836, 40),
        "nose": (962, 109, 976, 120, "dark"),
        "tail": (1035, 260, 1050, 285),
        "tail_tip": (930, 300, 960, 320),
        "brow": (890, 74, 912, 88, "dark"),
    },
    "hedgehog": {
        "body": (440, 600, 460, 620),
        "face": (470, 545, 480, 555),
        "spikes": (330, 540, 345, 555),
        "arm": (415, 590, 425, 605),
        "foot": (400, 678, 415, 686),
        "ear": (400, 508, 406, 516),
        "nose": (506, 483, 518, 495, "dark"),
        "brow": (432, 484, 446, 502, "dark"),
    },
    "owl": {
        "face": (640, 500, 660, 515),
        "chest": (690, 590, 710, 610),
        "rim": (600, 470, 612, 490),
        "wing": (600, 600, 620, 625),
        "wing_dark": (590, 560, 605, 575),
        "beak": (698, 482, 706, 492),
        "feet": (640, 670, 655, 678),
        "talon": (643, 680, 652, 690, "dark"),
        "brow": (638, 452, 648, 458),
    },
    "firefly": {
        "head": (872, 470, 885, 480),
        "body": (898, 522, 912, 538, "light"),
        "glow": (950, 555, 965, 570),
        "glow_edge": (930, 580, 940, 590),
        "wing": (950, 470, 970, 485),
        "antenna": (817, 432, 829, 443, "dark"),
        "blush": (880, 503, 886, 508),
    },
}


def mean_hex(im, box):
    mode = box[4] if len(box) > 4 else "mean"
    crop = im.crop(box[:4])
    px = list(crop.getdata())
    if mode in ("dark", "light"):
        # thin features: average only the darkest / lightest 35 % of the box
        px.sort(key=lambda p: p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11, reverse=(mode == "light"))
        px = px[: max(1, int(len(px) * 0.35))]
    n = len(px)
    r = sum(p[0] for p in px) / n
    g = sum(p[1] for p in px) / n
    b = sum(p[2] for p in px) / n
    return "#%02x%02x%02x" % (round(r), round(g), round(b))


def main():
    im = Image.open(SHEET).convert("RGB")
    pal = {"_source": "assets/references/characters_sheet.png", "_method": "mean sRGB of a box inside the material (blender/tools/palette.py)"}
    for ch, regs in REGIONS.items():
        pal[ch] = {k: mean_hex(im, box) for k, box in regs.items()}
    path = os.path.join(BLENDER_DIR, "palette.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(pal, f, ensure_ascii=False, indent=2)
        f.write("\n")
    # overlay for checking the sample boxes
    os.makedirs(OUT, exist_ok=True)
    big = im.resize((im.width * 2, im.height * 2), Image.LANCZOS)
    d = ImageDraw.Draw(big)
    for ch, regs in REGIONS.items():
        for k, box in regs.items():
            l, t, r, b = box[:4]
            d.rectangle((l * 2, t * 2, r * 2, b * 2), outline=(255, 0, 255), width=2)
            d.text((r * 2 + 3, t * 2 - 2), k, fill=(120, 0, 120))
    big.save(os.path.join(OUT, "palette_regions.png"), optimize=True)
    print(json.dumps(pal, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
