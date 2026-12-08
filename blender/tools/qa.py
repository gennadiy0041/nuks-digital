"""Quality checks (art bible §5) that can be measured:

  py -3.13 blender/tools/qa.py

- loops: frame 1 == last frame (seamless), and the step across the loop point is no bigger than the
  typical frame-to-frame step (no jerk); flashes: mean brightness must not pulse > 3 times per second;
- silhouettes at 128 px: blender/out/qa_128.png (all eight stills at 128 px, judged by eye);
- background: video corners equal #FFF6EA.
Writes blender/out/qa.md.
"""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refs import NAMES, ORDER, OUT  # noqa: E402

FRAMES = os.path.join(OUT, "frames")
STILLS = os.path.join(OUT, "tmp", "stills")
CARD = np.array([255, 246, 234], dtype=np.float64)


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
    for f in files:
        im = load(os.path.join(d, f))
        lum.append(im.mean())
        if prev is not None:
            steps.append(float(np.abs(im - prev).mean()))
        prev = im
    second = load(os.path.join(d, files[1]))
    across = float(np.abs(second - last).mean())   # last frame -> frame 2 when the video wraps (frame 1 == last)
    typical = float(np.percentile(steps, 90)) if steps else 0.0
    corner = first[:8, :8].reshape(-1, 3).mean(axis=0)
    # brightness pulses: count local maxima of the mean luminance per second
    l = np.array(lum)
    l = l - l.mean()
    peaks = int(((l[1:-1] > l[:-2]) & (l[1:-1] > l[2:]) & (np.abs(l[1:-1]) > 0.5)).sum())
    secs = len(files) / 24.0
    return {"frames": len(files), "loop_eq": loop_eq, "across": across, "typical": typical,
            "corner": corner, "flash_hz": peaks / secs}


def main():
    lines = ["# QA (автоматические проверки)", "", "| тренер | анимация | кадров | разница 1-го и последнего кадра | шаг через стык | типичный шаг (p90) | угол кадра | пульсации яркости, Гц | итог |",
             "|---|---|---|---|---|---|---|---|---|"]
    ok = True
    for name in ORDER:
        base = os.path.join(FRAMES, name)
        if not os.path.isdir(base):
            continue
        for anim in sorted(os.listdir(base)):
            r = check_anim(os.path.join(base, anim))
            if not r:
                continue
            good = r["loop_eq"] < 0.5 and r["across"] <= max(r["typical"] * 1.25, 0.6) and np.abs(r["corner"] - CARD).max() <= 2 and r["flash_hz"] <= 3
            ok &= good
            lines.append("| %s | %s | %d | %.2f | %.2f | %.2f | #%02x%02x%02x | %.1f | %s |" % (
                NAMES[name], anim, r["frames"], r["loop_eq"], r["across"], r["typical"], *[int(round(c)) for c in r["corner"]],
                r["flash_hz"], "ок" if good else "**проверить**"))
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
    lines += ["", "Итог: " + ("все петли бесшовные, фон #FFF6EA, без мигания" if ok else "есть пункты «проверить»")]
    with open(os.path.join(OUT, "qa.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
