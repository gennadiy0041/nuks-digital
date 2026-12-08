"""Copy final assets into web/public/coaches/<coach>/ and update web/public/coaches/coaches.json.

  py -3.13 blender/tools/export.py [coach ...]        (default: all coaches that have a final still)

Per coach: still.png (1024, transparent), still.webp, avatar.webp (256, head and shoulders, transparent),
and for every rendered animation <key>.mp4 / <key>.webm / <key>.jpg (poster = first frame).
The manifest keeps its schema: name, still, stillSize, avatar, animations{key: {mp4, webm, poster,
durationSec, loop, mirrored, exerciseId}}, temporary (false once the Blender render replaces the cutout).
"""
import json
import os
import shutil
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refs import NAMES, ORDER, OUT, ROOT  # noqa: E402

WEB = os.path.join(ROOT, "web", "public", "coaches")
STILLS = os.path.join(OUT, "tmp", "stills")
VIDEO = os.path.join(OUT, "tmp", "video")
ANIM_ORDER = ["idle", "happy"]


def avatar(still_png, meta, dst):
    im = Image.open(still_png).convert("RGBA")
    cx, cy = meta["avatar_center"]
    r = meta["avatar_radius"] * 1.32          # head with ears plus the shoulders
    cy += r * 0.12
    box = (round(cx - r), round(cy - r), round(cx + r), round(cy + r))
    canvas = Image.new("RGBA", (box[2] - box[0], box[3] - box[1]), (0, 0, 0, 0))
    canvas.paste(im.crop((max(0, box[0]), max(0, box[1]), min(im.width, box[2]), min(im.height, box[3]))),
                 (max(0, -box[0]), max(0, -box[1])))
    canvas = canvas.resize((256, 256), Image.LANCZOS)
    canvas.save(dst, "WEBP", quality=90, method=6)


def export(name, manifest):
    still = os.path.join(STILLS, name + ".png")
    meta_p = os.path.join(STILLS, name + ".json")
    if not os.path.exists(still):
        print("skip", name, "(no final still)")
        return
    meta = json.load(open(meta_p, encoding="utf-8"))
    dst = os.path.join(WEB, name)
    os.makedirs(dst, exist_ok=True)
    shutil.copyfile(still, os.path.join(dst, "still.png"))
    im = Image.open(still).convert("RGBA")
    im.save(os.path.join(dst, "still.webp"), "WEBP", quality=90, method=6)
    avatar(still, meta, os.path.join(dst, "avatar.webp"))
    entry = manifest["coaches"].setdefault(name, {"name": NAMES[name]})
    entry["name"] = entry.get("name") or NAMES[name]
    entry["still"] = "/coaches/%s/still.webp" % name   # still.png (lossless master) sits next to it
    entry["stillSize"] = [im.width, im.height]
    entry["avatar"] = "/coaches/%s/avatar.webp" % name
    anims = {}
    vdir = os.path.join(VIDEO, name)
    keys = []
    if os.path.isdir(vdir):
        keys = sorted({f.rsplit(".", 1)[0] for f in os.listdir(vdir) if f.endswith(".json")},
                      key=lambda k: (ANIM_ORDER.index(k) if k in ANIM_ORDER else 9, k))
    for key in keys:
        vm = json.load(open(os.path.join(vdir, key + ".json"), encoding="utf-8"))
        for ext in ("mp4", "webm", "jpg"):
            shutil.copyfile(os.path.join(vdir, "%s.%s" % (key, ext)), os.path.join(dst, "%s.%s" % (key, ext)))
        anims[key] = {
            "mp4": "/coaches/%s/%s.mp4" % (name, key),
            "webm": "/coaches/%s/%s.webm" % (name, key),
            "poster": "/coaches/%s/%s.jpg" % (name, key),
            # length of the file (frames / fps, as video.duration reports it); the loop period is one frame shorter
            "durationSec": round(vm["frames"] / vm["fps"], 3),
            "loop": vm["loop"],
            "mirrored": vm["mirrored"],
            "exerciseId": vm.get("exerciseId"),
        }
    entry["animations"] = anims
    entry["temporary"] = False
    sizes = {f: os.path.getsize(os.path.join(dst, f)) // 1024 for f in sorted(os.listdir(dst))}
    print(name, "->", ", ".join("%s %dK" % kv for kv in sizes.items()))


def main():
    names = sys.argv[1:] or ORDER
    path = os.path.join(WEB, "coaches.json")
    manifest = json.load(open(path, encoding="utf-8"))
    for n in names:
        export(n, manifest)
    done = [n for n, e in manifest["coaches"].items() if not e.get("temporary")]
    manifest["source"] = ("Blender renders (blender/build.py): stills Cycles 1024px, animations EEVEE 720x720 24fps on #FFF6EA"
                          if len(done) == len(manifest["coaches"]) else
                          "mixed: Blender renders where temporary=false, cutouts from the reference sheet elsewhere")
    manifest["coaches"] = {k: manifest["coaches"][k] for k in ["bear", "monkey", "rabbit", "fox", "turtle", "hedgehog", "owl", "firefly"]
                           if k in manifest["coaches"]}
    with open(path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print("manifest:", path)


if __name__ == "__main__":
    main()
