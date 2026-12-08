"""Frame strips of rendered animations for a visual check: py -3.13 blender/tools/strips.py [coach ...]
-> blender/out/tmp/strips/<coach>.jpg (one row of 8 evenly spaced frames per animation)."""
import os
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refs import ORDER, OUT  # noqa: E402

FRAMES = os.path.join(OUT, "frames")


def main():
    names = sys.argv[1:] or ORDER
    dst = os.path.join(OUT, "tmp", "strips")
    os.makedirs(dst, exist_ok=True)
    for name in names:
        base = os.path.join(FRAMES, name)
        if not os.path.isdir(base):
            continue
        rows = []
        for anim in sorted(os.listdir(base)):
            files = sorted(f for f in os.listdir(os.path.join(base, anim)) if f.endswith(".png"))
            if not files:
                continue
            idx = [round(i * (len(files) - 1) / 7) for i in range(8)]
            ims = [Image.open(os.path.join(base, anim, files[i])).convert("RGB").resize((220, 220), Image.LANCZOS) for i in idx]
            row = Image.new("RGB", (220 * 8, 236), (255, 255, 255))
            d = ImageDraw.Draw(row)
            d.text((4, 2), "%s / %s (%d frames)" % (name, anim, len(files)), fill=(90, 60, 40))
            for i, im in enumerate(ims):
                row.paste(im, (220 * i, 16))
            rows.append(row)
        sheet = Image.new("RGB", (220 * 8, 236 * len(rows)), (255, 255, 255))
        for i, r in enumerate(rows):
            sheet.paste(r, (0, 236 * i))
        p = os.path.join(dst, name + ".jpg")
        sheet.save(p, quality=82)
        print(p)


if __name__ == "__main__":
    main()
