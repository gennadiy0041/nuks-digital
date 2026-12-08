"""Quality checks (art bible §5) that can be measured:

  py -3.13 blender/tools/qa.py

- loops: frame 1 == last frame (seamless), and the step across the loop point is no bigger than the
  typical frame-to-frame step (no jerk); flashes: mean brightness must not pulse more than 2 times per second
  (the art bible allows < 3; we keep a margin);
- silhouettes at 128 px: blender/out/qa_128.png (all eight stills at 128 px, judged by eye);
- background: video corners equal #FFF6EA, and nothing touches the frame border in any frame (a wing or a
  prop cut by the edge shows as a hard line on the card; close-ups use soft edges, see anim/README.md);
- exercises seen from 2–3 m: frames shrunk to VIEW px (a ~13 cm video card on a tablet seen from 2.5 m spans
  ~3°, i.e. ~180 arc minutes, and 1 arc minute is the acuity limit), then the share of the card that visibly
  changes between poses; contact sheets in blender/out/tmp/distance/ for a look by eye.
Writes blender/out/qa.md.
"""
import re
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refs import NAMES, ORDER, OUT  # noqa: E402

FRAMES = os.path.join(OUT, "frames")
STILLS = os.path.join(OUT, "tmp", "stills")
CARD = np.array([255, 246, 234], dtype=np.float64)
VIEW = 180          # px across the card as seen from ~2.5 m (see the docstring)
VISIBLE = 24        # luminance step (0..255) that still reads at that size
MIN_POSE_SHARE = 3.0   # % of the card that must change between the most different poses
EXERCISE = re.compile(r"^[A-Z]{2}-[A-Z]{3}-\d\d$")


def distance_view(d):
    """Shrink the loop to VIEW px and measure how much of the card visibly changes.
    Returns (peak %: the pose most different from the first frame, swept %: union over the loop, tiles)."""
    files = sorted(f for f in os.listdir(d) if f.endswith(".png"))
    small = [Image.open(os.path.join(d, f)).convert("RGB").resize((VIEW, VIEW), Image.LANCZOS) for f in files[::2]]
    lum = [np.asarray(im.convert("L")).astype(np.float64) for im in small]
    diffs = [np.abs(l - lum[0]) > VISIBLE for l in lum]
    peak = max(float(m.mean()) for m in diffs) * 100
    swept = float(np.logical_or.reduce(diffs).mean()) * 100
    idx = [round(i * (len(small) - 1) / 6) for i in range(6)]
    return peak, swept, [small[i] for i in idx]


def distance_sheets(rows):
    """rows: [(label, tiles)] -> blender/out/tmp/distance/sheet_<n>.jpg, 8 exercises per sheet."""
    from PIL import ImageDraw
    dst = os.path.join(OUT, "tmp", "distance")
    os.makedirs(dst, exist_ok=True)
    for old in os.listdir(dst):
        os.remove(os.path.join(dst, old))
    for n in range(0, len(rows), 8):
        part = rows[n:n + 8]
        sheet = Image.new("RGB", (VIEW * 6, (VIEW + 16) * len(part)), (255, 255, 255))
        d = ImageDraw.Draw(sheet)
        for r, (label, tiles) in enumerate(part):
            y = r * (VIEW + 16)
            d.text((4, y + 2), label, fill=(90, 60, 40))
            for i, t in enumerate(tiles):
                sheet.paste(t, (VIEW * i, y + 16))
        sheet.save(os.path.join(dst, "sheet_%d.jpg" % (n // 8 + 1)), quality=85)


def load(p):
    return np.asarray(Image.open(p).convert("RGB")).astype(np.float64)


def check_anim(d):
    files = sorted(f for f in os.listdir(d) if f.endswith(".png"))
    if len(files) < 3:
        return None
    first, last = load(os.path.join(d, files[0])), load(os.path.join(d, files[-1]))
    loop_eq = float(np.abs(first - last).mean())
    steps = []
    lum = []
    prev = None
    edge_px = 0          # worst frame: pixels of the 2-px frame border that differ from the card colour
    for f in files:
        im = load(os.path.join(d, f))
        lum.append(im.mean())
        if prev is not None:
            steps.append(float(np.abs(im - prev).mean()))
        prev = im
        border = np.concatenate([im[:2].reshape(-1, 3), im[-2:].reshape(-1, 3), im[:, :2].reshape(-1, 3), im[:, -2:].reshape(-1, 3)])
        edge_px = max(edge_px, int((np.abs(border - CARD).max(axis=1) > 24).sum()))
    second = load(os.path.join(d, files[1]))
    across = float(np.abs(second - last).mean())   # last frame -> frame 2 when the video wraps (frame 1 == last)
    typical = float(np.percentile(steps, 90)) if steps else 0.0
    corner = first[:8, :8].reshape(-1, 3).mean(axis=0)
    # brightness pulses: count local maxima of the mean luminance per second
    l = np.array(lum)
    l = np.convolve(np.concatenate([l[-1:], l, l[:1]]), np.ones(3) / 3.0, mode="valid")   # ignore frame-level noise
    l = l - l.mean()
    peaks = int(((l[1:-1] > l[:-2]) & (l[1:-1] > l[2:]) & (np.abs(l[1:-1]) > 0.5)).sum())
    secs = len(files) / 24.0
    return {"frames": len(files), "loop_eq": loop_eq, "across": across, "typical": typical,
            "corner": corner, "flash_hz": peaks / secs, "edge_px": edge_px}


def main():
    lines = ["# QA (автоматические проверки)", "",
             "Край кадра — сколько пикселей 2-px рамки отличаются от цвета карточки в худшем кадре (0 — персонаж и реквизит "
             "не обрезаны краем, видео сливается с карточкой).", "",
             "| тренер | анимация | кадров | разница 1-го и последнего кадра | шаг через стык | типичный шаг (p90) | угол кадра | край кадра, px | пульсации яркости, Гц | итог |",
             "|---|---|---|---|---|---|---|---|---|---|"]
    ok = True
    for name in ORDER:
        base = os.path.join(FRAMES, name)
        if not os.path.isdir(base):
            continue
        for anim in sorted(os.listdir(base)):
            r = check_anim(os.path.join(base, anim))
            if not r:
                continue
            good = (r["loop_eq"] < 0.5 and r["across"] <= max(r["typical"] * 1.25, 0.6) and np.abs(r["corner"] - CARD).max() <= 2
                    and r["edge_px"] <= 4 and r["flash_hz"] <= 2)
            ok &= good
            lines.append("| %s | %s | %d | %.2f | %.2f | %.2f | #%02x%02x%02x | %d | %.1f | %s |" % (
                NAMES[name], anim, r["frames"], r["loop_eq"], r["across"], r["typical"], *[int(round(c)) for c in r["corner"]],
                r["edge_px"], r["flash_hz"], "ок" if good else "**проверить**"))
    # exercises as a child sees them from 2–3 m
    lines += ["", "Упражнения с 2–3 м: кадр уменьшен до %d px (карточка ~13 см на планшете с 2,5 м); "
              "доля карточки, которая заметно меняется между позами (порог — %.0f%%)." % (VIEW, MIN_POSE_SHARE), "",
              "| тренер | упражнение | смена позы, % карточки | охват движения за петлю, % | итог |", "|---|---|---|---|---|"]
    rows = []
    for name in ORDER:
        base = os.path.join(FRAMES, name)
        if not os.path.isdir(base):
            continue
        for anim in sorted(a for a in os.listdir(base) if EXERCISE.match(a)):
            peak, swept, tiles_ = distance_view(os.path.join(base, anim))
            good = peak >= MIN_POSE_SHARE
            ok &= good
            lines.append("| %s | %s | %.1f | %.1f | %s |" % (NAMES[name], anim, peak, swept, "ок" if good else "**проверить**"))
            rows.append(("%s / %s: %.1f%% / %.1f%%" % (name, anim, peak, swept), tiles_))
    distance_sheets(rows)
    # silhouettes at 128 px
    tiles = []
    for name in ORDER:
        p = os.path.join(STILLS, name + ".png")
        if os.path.exists(p):
            im = Image.open(p).convert("RGBA")
            bg = Image.new("RGBA", im.size, (255, 246, 234, 255))
            bg.alpha_composite(im)
            tiles.append(bg.convert("RGB").resize((128, 128), Image.LANCZOS))
    if tiles:
        sheet = Image.new("RGB", (128 * len(tiles), 128), (255, 255, 255))
        for i, t in enumerate(tiles):
            sheet.paste(t, (128 * i, 0))
        sheet.save(os.path.join(OUT, "qa_128.png"))
        lines += ["", "Силуэты на 128 px:", "", "![](qa_128.png)"]
    lines += ["", "Итог: " + ("все петли бесшовные, фон и края кадра — цвет карточки #FFF6EA, яркость пульсирует не чаще "
                              "2 раз в секунду, движения упражнений различимы с 2–3 м" if ok else "есть пункты «проверить»")]
    with open(os.path.join(OUT, "qa.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
