"""NUKS Digital felt coaches — reproducible Blender build.

Run in the background (one render at a time):
  "%BLENDER_PATH%" -b -P blender/build.py -- gpu
  "%BLENDER_PATH%" -b -P blender/build.py -- still bear [monkey ...|all] [--preview] [--samples 256] [--res 1024]
  "%BLENDER_PATH%" -b -P blender/build.py -- anim bear idle [happy NX-MOT-01 ...|all] [--res 720] [--samples 32]
  "%BLENDER_PATH%" -b -P blender/build.py -- poses bear NX-MOT-01   (key poses, Cycles 360 px, contact sheet)
  "%BLENDER_PATH%" -b -P blender/build.py -- encode monkey NX-FIN-01 (soft edges + MP4/WebM/poster from rendered frames)
  "%BLENDER_PATH%" -b -P blender/build.py -- blend bear          (save blender/out/tmp/bear.blend to inspect)
Post-processing runs with Python 3.13 + Pillow (blender/tools/*.py) and ffmpeg; `still`/`anim` call them.
"""
import argparse
import glob
import json
import os
import shutil
import subprocess
import sys
import time

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

from lib import core, studio  # noqa: E402
from lib import fuzz  # noqa: E402
from lib import palette as PAL  # noqa: E402
import characters  # noqa: E402

OUT = os.path.join(HERE, "out")
TMP = os.path.join(OUT, "tmp")
FRAMES = os.path.join(OUT, "frames")
WEB = os.path.join(ROOT, "web", "public", "coaches")


def log(*a):
    print("[build]", *a, flush=True)


def py313(script, *args):
    cmd = ["py", "-3.13", os.path.join(HERE, "tools", script)] + [str(a) for a in args]
    log("run", " ".join(cmd))
    subprocess.run(cmd, check=True)


def scene_for(name, mode):
    sc = core.reset()
    studio.build(mode)
    cam = studio.camera(lens=85.0)
    coll = core.collection(name)
    mod = characters.load(name)
    t = time.time()
    ch = mod.build(coll)
    log("built %s in %.1fs: %d objects" % (name, time.time() - t, len(coll.all_objects)))
    return sc, cam, coll, ch


def index_pass(sc, out_dir, stem):
    """Material index pass (for colour calibration): every registered material gets a pass index."""
    mapping = {}
    i = 1
    for mat in bpy.data.materials:
        if mat.name in PAL.REGISTRY:
            mat.pass_index = i
            mapping[i] = mat.name
            i += 1
    vl = sc.view_layers[0]
    vl.use_pass_material_index = True
    sc.use_nodes = True
    nt = sc.node_tree
    nt.nodes.clear()
    rl = nt.nodes.new("CompositorNodeRLayers")
    comp = nt.nodes.new("CompositorNodeComposite")
    nt.links.new(rl.outputs["Image"], comp.inputs["Image"])
    nt.links.new(rl.outputs["Alpha"], comp.inputs["Alpha"])
    div = nt.nodes.new("CompositorNodeMath")
    div.operation = 'DIVIDE'
    div.inputs[1].default_value = 255.0
    nt.links.new(rl.outputs["IndexMA"], div.inputs[0])
    fo = nt.nodes.new("CompositorNodeOutputFile")
    fo.base_path = out_dir
    fo.format.file_format = 'PNG'
    fo.format.color_mode = 'BW'
    fo.format.color_depth = '16'
    fo.file_slots[0].path = stem + "_idx_"
    nt.links.new(div.outputs[0], fo.inputs[0])
    return {str(k): v for k, v in mapping.items()}


def still(name, args):
    sc, cam, coll, ch = scene_for(name, 'still')
    ch.rig.apply(ch.poses["still"])
    pts = studio.visible_points(list(coll.all_objects))
    target, dist = studio.frame(cam, pts, direction=ch.camera_dir, fill=args.fill)
    res = args.res or (512 if args.preview else 1024)
    samples = args.samples or (48 if args.preview else 256)
    dev = studio.cycles_still(sc, res=res, samples=samples)
    log("device", dev, "res", res, "samples", samples)
    out_dir = os.path.join(TMP, "stills")
    os.makedirs(out_dir, exist_ok=True)
    stem = name + ("_preview" if args.preview else "")
    for f in glob.glob(os.path.join(out_dir, stem + "_idx_*.png")):
        os.remove(f)
    mapping = index_pass(sc, out_dir, stem)
    sc.render.filepath = os.path.join(out_dir, stem + ".png")
    t = time.time()
    bpy.ops.render.render(write_still=True)
    log("rendered %s in %.1fs" % (stem, time.time() - t))
    idx = sorted(glob.glob(os.path.join(out_dir, stem + "_idx_*.png")))
    if idx:
        shutil.move(idx[-1], os.path.join(out_dir, stem + "_idx.png"))
    # avatar crop: head-and-shoulders circle in pixels
    pb = ch.rig.obj.pose.bones[ch.head_bone]
    mw = ch.rig.obj.matrix_world
    hc = (mw @ pb.head + mw @ pb.tail) / 2 + core.Vector(ch.avatar_offset)
    px, py, _ = studio.project(cam, hc, res)
    right = cam.matrix_world.to_3x3() @ core.Vector((1, 0, 0))
    ex, ey, _ = studio.project(cam, hc + right * ch.avatar_radius, res)
    meta = {"res": res, "avatar_center": [px, py], "avatar_radius": abs(ex - px), "materials": mapping,
            "palette_keys": {m: list(PAL.REGISTRY[m]) for m in mapping.values()}}
    with open(os.path.join(out_dir, stem + ".json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    if args.save_blend:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TMP, name + ".blend"))


def blend(name, args):
    sc, cam, coll, ch = scene_for(name, 'still')
    ch.rig.apply(ch.poses["still"])
    pts = studio.visible_points(list(coll.all_objects))
    studio.frame(cam, pts, direction=ch.camera_dir, fill=0.86)
    studio.cycles_still(sc, res=1024, samples=128)
    os.makedirs(TMP, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TMP, name + ".blend"))


def gpu(args):
    prefs = bpy.context.preferences.addons['cycles'].preferences
    dev = studio.enable_gpu()
    log("Blender", bpy.app.version_string)
    log("Cycles compute device type:", prefs.compute_device_type, "->", dev)
    for d in prefs.devices:
        log("  device:", d.name, d.type, "use" if d.use else "-")


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser(prog="build.py")
    ap.add_argument("cmd", choices=["gpu", "still", "anim", "blend", "poses", "encode"])
    ap.add_argument("names", nargs="*")
    ap.add_argument("--preview", action="store_true")
    ap.add_argument("--samples", type=int, default=0)
    ap.add_argument("--res", type=int, default=0)
    ap.add_argument("--fill", type=float, default=0.86)
    ap.add_argument("--save-blend", action="store_true")
    ap.add_argument("--frames", default="")
    ap.add_argument("--no-encode", action="store_true")
    args = ap.parse_args(argv)
    if args.cmd == "gpu":
        return gpu(args)
    if args.cmd == "anim":
        from lib import animate
        return animate.run(args)
    if args.cmd == "poses":
        from lib import animate
        return animate.posecheck(args)
    if args.cmd == "encode":
        from lib import animate
        return animate.reencode(args)
    names = characters.ALL if (not args.names or args.names == ["all"]) else args.names
    if len(names) > 1:
        # one Blender process per coach: resetting the scene inside one session can crash Blender
        rest = [a for a in argv[1:] if a not in names and a != "all"]
        for n in names:
            cmd = [bpy.app.binary_path, "-b", "-P", os.path.abspath(__file__), "--", args.cmd, n] + rest
            log("spawn", n)
            subprocess.run(cmd, check=True)
        return
    for n in names:
        if args.cmd == "still":
            still(n, args)
        elif args.cmd == "blend":
            blend(n, args)


if __name__ == "__main__":
    main()
