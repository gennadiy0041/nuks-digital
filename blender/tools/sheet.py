"""Contact sheet of key-pose renders: py -3.13 blender/tools/sheet.py <dir>  -> <dir>/sheet.jpg"""
import os
import sys

from PIL import Image, ImageDraw


def main(d):
    files = sorted(f for f in os.listdir(d) if f.startswith("k") and f.endswith(".png"))
    ims = [Image.open(os.path.join(d, f)).convert("RGB") for f in files]
    if not ims:
        return
    w, h = ims[0].size
    cols = min(5, len(ims))
    rows = (len(ims) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * w, rows * h), (255, 255, 255))
    dr = ImageDraw.Draw(sheet)
    for i, (f, im) in enumerate(zip(files, ims)):
        x, y = (i % cols) * w, (i // cols) * h
        sheet.paste(im, (x, y))
        dr.text((x + 6, y + 4), f[:-4], fill=(80, 50, 30))
    sheet.save(os.path.join(d, "sheet.jpg"), quality=85)
    print(os.path.join(d, "sheet.jpg"))


if __name__ == "__main__":
    main(sys.argv[1])
