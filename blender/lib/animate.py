"""Data-driven animation: key poses from blender/anim/*.json -> keyframes -> EEVEE frames -> MP4/WebM/poster.

JSON (see blender/anim/README.md):
  {"id", "title", "duration" (s), "loop": true, "mirrored": bool, "base": "stand",
   "keys": [{"t": 0.0, "pose": {bone: {fwd/up/out/twist/rx/ry/rz/loc/loc_h/scale}}}, ..., {"t": D, "same_as": 0}],
   "blinks": [t, ...], "framing": "card" | "motion", "props": [...],
   "chars": {"<coach>": {...overrides of the same fields for that coach...}}}
Poses of mirrored animations are written for the CHILD's body (R = child's right) and mirrored here:
the coach faces the child, so the child's right hand is the coach's left paw, on the right of the screen.
The loop is seamless: the key at t = duration equals the first key and the rendered range is
frames 1..duration*fps+1, i.e. the first frame equals the last frame.
"""
import json
import math
import os
import subprocess
import time

import bpy
from mathutils import Vector

from . import core, fuzz, studio
from . import materials as M
from .rig import fix_quaternion_continuity, merge, mirror_pose

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ANIM_DIR = os.path.join(HERE, "anim")
OUT = os.path.join(HERE, "out")


def log(*a):
    print("[anim]", *a, flush=True)


def load_spec(anim_id, coach):
    with open(os.path.join(ANIM_DIR, anim_id + ".json"), encoding="utf-8") as f:
        spec = json.load(f)
    over = spec.get("chars", {}).get(coach)
    if over:
        spec = dict(spec)
        spec.update(over)
    return spec


def resolve(spec, ch):
    """List of (frame, pose) with base merged, loc_h converted and mirroring applied."""
    fps = spec.get("fps", 24)
    base = ch.poses.get(spec.get("base", "stand"), {})
    keys = spec["keys"]
    extra = spec.get("extra", [])
    out = []
    poses = []
    for i, k in enumerate(keys):
        if "same_as" in k:
            pose = poses[k["same_as"]]
            out.append((1 + round(k["t"] * fps), pose))
            poses.append(pose)
            continue
        else:
            pose = k.get("pose", {})
            if isinstance(pose, str):
                pose = ch.poses[pose]
            pose = merge(base, pose)
            if i < len(extra) and extra[i]:
                pose = merge(pose, extra[i])
            for b, sp in pose.items():
                if "loc_h" in sp:
                    sp["loc"] = [v * ch.height for v in sp.pop("loc_h")]
            ik = k.get("ik") or (ch.poses.get(k["pose"] + "_ik") if isinstance(k.get("pose"), str) else None)
            if ik:
                ik = {b: dict(v) for b, v in ik.items()}
            if spec.get("mirrored"):
                pose = mirror_pose(pose)
                if ik:
                    from .rig import mirror_name
                    ik = {mirror_name(b): dict(v, to=mirror_name(v["to"]) if isinstance(v["to"], str) else [-v["to"][0], v["to"][1], v["to"][2]])
                          for b, v in ik.items()}
            if ik:
                pose = dict(pose)
                pose["__ik__"] = ik
        poses.append(pose)
        out.append((1 + round(k["t"] * fps), pose))
    return out


def frame_bones_of(spec):
    fb = spec.get("frame_bones")
    if not fb:
        return None
    if spec.get("mirrored"):
        from .rig import mirror_name
        fb = [mirror_name(b) for b in fb]
    return set(fb)


def pose_apply(ch, pose):
    """Apply a resolved pose, then solve its IK targets (if any)."""
    ik = pose.get("__ik__")
    ch.rig.apply({b: v for b, v in pose.items() if b != "__ik__"})
    if ik:
        ch.rig.solve_ik(ik, ch.points)


def key_blinks(ch, spec, fps):
    rig = ch.rig
    eyes = [b for b in ("eye.L", "eye.R") if b in rig.obj.pose.bones]
    if not eyes:
        return
    for tb in spec.get("blinks", []):
        f = 1 + round(tb * fps)
        for frame, s in ((f - 2, 1.0), (f, 0.1), (f + 1, 0.1), (f + 3, 1.0)):
            for e in eyes:
                pb = rig.obj.pose.bones[e]
                pb.scale = (1.0, s, 1.0)
                pb.keyframe_insert("scale", frame=frame, group=e)


def key_osc(ch, spec, keyed):
    """Oscillators: {"bone", "channel", "amp", "freq", "phase", "offset"} -> sine keys every 1/8 period.
    freq * duration must be an integer so the loop closes."""
    fps = spec.get("fps", 24)
    last = keyed[-1][0]
    rig = ch.rig
    for o in spec.get("osc", []):
        bone = o["bone"]
        if bone not in rig.obj.pose.bones:
            continue
        pb = rig.obj.pose.bones[bone]
        step = max(1.0, fps / (o["freq"] * 8.0))
        f = 1.0
        while f <= last + 0.01:
            t = (f - 1) / fps
            v = o.get("offset", 0.0) + o["amp"] * math.sin(2 * math.pi * (o["freq"] * t + o.get("phase", 0.0)))
            spec_b = {o["channel"]: v}
            spec_b.update(o.get("static", {}))
            pb.rotation_quaternion = rig._rot(bone, spec_b)
            pb.keyframe_insert("rotation_quaternion", frame=round(f), group=bone)
            f += step


def bake_keys(ch, keyed, spec):
    rig = ch.rig
    rig.obj.animation_data_create()
    osc_bones = {o["bone"] for o in spec.get("osc", [])}
    bones = [pb.name for pb in rig.obj.pose.bones if pb.name not in osc_bones]
    for frame, pose in keyed:
        pose_apply(ch, pose)
        rig.key(frame, bones=bones)
    act = rig.obj.animation_data.action
    key_osc(ch, spec, keyed)
    fix_quaternion_continuity(act)
    key_blinks(ch, spec, spec.get("fps", 24))
    # eased keys (auto-clamped Bezier): the loop point is a held pose, so the repeated frame is invisible
    for fc in act.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = 'BEZIER'
            kp.handle_left_type = 'AUTO_CLAMPED'
            kp.handle_right_type = 'AUTO_CLAMPED'
        fc.update()
    return act


def shadow_follow(ch, shadow, keyed, radius, opt=None):
    """Key the contact shadow under the root: it follows the root on the floor and fades when airborne.
    opt (spec "shadow"): offset [x, y] from the root (m), scale [x, y], z of the floor it lies on (a mat),
    rest_height of the root above that floor (a lying body is not «airborne»)."""
    rig = ch.rig
    opt = opt or {}
    off = opt.get("offset", (0.0, 0.0))
    sx, sy = opt.get("scale", (1.0, 1.0))
    z = opt.get("z", 0.0004)
    z0 = opt.get("rest_height", 0.0)
    for frame, pose in keyed:
        pose_apply(ch, pose)
        p = rig.obj.matrix_world @ rig.obj.pose.bones["root"].head
        hop = max(0.0, p.z - z0)
        k = max(0.45, 1.0 - hop / (ch.height * 0.45))
        shadow.location = (p.x + off[0], p.y + off[1], z)
        shadow.scale = (radius * (0.8 + 0.2 * k) * sx, radius * 0.8 * (0.8 + 0.2 * k) * sy, 1.0)
        shadow.keyframe_insert("location", frame=frame)
        shadow.keyframe_insert("scale", frame=frame)


def motion_points(ch, coll, keyed, frame_z=None, frame_bones=None):
    """Points of the visible parts over all key poses (optionally only parts on `frame_bones`: close-ups)."""
    objs = list(coll.all_objects)
    if frame_bones:
        objs = [o for o in objs if o.parent_bone in frame_bones]
    pts = []
    for frame, pose in keyed:
        pose_apply(ch, pose)
        pts.append(studio.visible_points(objs))
    import numpy as np
    p = np.concatenate(pts)
    if frame_z:
        lo, hi = frame_z[0] * ch.height, frame_z[1] * ch.height * 1.3
        p = p[(p[:, 2] >= lo) & (p[:, 2] <= hi)]
    return p


def card_points(ch, coll):
    """Framing shared by idle/happy: the stand pose with headroom for raised paws and hops."""
    import numpy as np
    ch.rig.apply(ch.poses.get("stand", {}))
    p = studio.visible_points(list(coll.all_objects))
    lo = p.min(axis=0)
    hi = p.max(axis=0)
    h = hi[2] - lo[2]
    w = max(hi[0] - lo[0], h * getattr(ch, "card_width", 0.62))   # wider for coaches whose wings go out sideways
    cx = (hi[0] + lo[0]) / 2
    cy = (hi[1] + lo[1]) / 2
    box = []
    for x in (cx - w * 0.62, cx + w * 0.62):
        for y in (lo[1], hi[1]):
            for z in (min(lo[2], 0.0), hi[2] + h * 0.16):
                box.append((x, y, z))
    return np.concatenate([p, np.array(box)])


def encode(frames_dir, n, out_base, fps):
    os.makedirs(os.path.dirname(out_base), exist_ok=True)
    src = os.path.join(frames_dir, "%04d.png")
    common = ["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(fps), "-start_number", "1", "-i", src, "-frames:v", str(n)]
    subprocess.run(common + ["-c:v", "libx264", "-preset", "slow", "-crf", "20", "-pix_fmt", "yuv420p",
                             "-movflags", "+faststart", "-an", out_base + ".mp4"], check=True)
    subprocess.run(common + ["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "34", "-pix_fmt", "yuv420p", "-row-mt", "1",
                             "-deadline", "good", "-cpu-used", "2", "-an", out_base + ".webm"], check=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", os.path.join(frames_dir, "0001.png"), "-q:v", "3",
                    out_base + ".jpg"], check=True)


def add_props(spec, ch, coll):
    """Simple felt props an exercise needs (table, tape line, ball)."""
    made = {}
    for p in spec.get("props", []):
        kind = p["type"]
        if kind == "table":
            top_z = p["height"] * ch.height
            y = p.get("y", -0.08)
            top = core.blob("prop_table_top", (p["width"] / 2, p["depth"] / 2, 0.008), loc=(0, y, top_z - 0.008),
                            shape=core.superellipsoid_shape(0.25), coll=coll)
            M.assign(top, M.wood("table_wood", "#c99a5e"))
            for sx in (1, -1):
                for sy in (1, -1):
                    leg = core.sweep("prop_table_leg", [(sx * (p["width"] / 2 - 0.012), y + sy * (p["depth"] / 2 - 0.012), top_z - 0.012),
                                                        (sx * (p["width"] / 2 - 0.014), y + sy * (p["depth"] / 2 - 0.014), 0.0)],
                                     0.006, sides=10, samples=4, coll=coll)
                    M.assign(leg, M.wood("table_wood", "#c99a5e"))
            made["table"] = top
        elif kind == "marker":
            # felt marker held in a paw: built at the paw tip in the rest pose, then rigidly attached to the bone
            from mathutils import Vector as _V
            for side, col in (("L", p.get("color_l", "#4f8fc0")), ("R", p.get("color_r", "#d9534f"))):
                bone = ch.rig.obj.data.bones["hand." + side]
                tip = _V(bone.tail_local)
                d = (_V(bone.tail_local) - _V(bone.head_local)).normalized()
                # the nib sits just past the paw tip (the IK target), so what it draws follows the keyed path
                body = core.sweep("prop_marker_%s" % side, [tip - d * 0.022, tip + d * 0.004], [0.0042, 0.0042], sides=12, samples=4,
                                  coll=coll, cap_rings=2)
                M.assign(body, M.felt("prop_marker_" + side, col, bump=0.1, fibre=0.3))
                ch.rig.attach(body, "hand." + side)
                nib = core.blob("prop_nib_%s" % side, (0.0022, 0.0022, 0.0022), loc=tip + d * 0.0062, coll=coll)
                M.assign(nib, M.flat("prop_nib", "#3b3b3b"))
                ch.rig.attach(nib, "hand." + side)
        elif kind == "mat":
            # soft exercise mat on the floor
            t = p.get("thickness", 0.012)
            mo = core.blob("prop_mat", (p["width"] / 2, p["depth"] / 2, t / 2), loc=(p.get("x", 0.0), p.get("y", 0.0), t / 2),
                           shape=core.superellipsoid_shape(0.12), coll=coll)
            M.assign(mo, M.felt("prop_mat", p.get("color", "#8fb3c4"), bump=0.15, fibre=0.25))
            made["mat"] = mo
        elif kind == "paper":
            top_z = p["height"] * ch.height
            sheet = core.blob("prop_paper", (p["width"] / 2, p["depth"] / 2, 0.0008), loc=(0, p.get("y", -0.08), top_z + 0.0008),
                              shape=core.superellipsoid_shape(0.15), coll=coll)
            M.assign(sheet, M.flat("prop_paper", "#fbf6ee", rough=0.95))
        elif kind == "ball":
            # felt ball flying along keyed positions (metres, armature space; mirrored with the poses)
            r = p.get("radius", 0.03)
            ball = core.blob("prop_ball", (r, r, r), coll=coll, lumps=0.0004, seed=3)
            stripe = [((0, 0, 0), (r * 1.2, r * 1.2, r * 0.28))]
            M.assign(ball, M.felt("prop_ball", p.get("color", "#e2a83a"), regions=[(p.get("stripe", "#5f8fb0"), stripe)]))
            fps = spec.get("fps", 24)
            for t, loc in p["keys"]:
                x, y, z = loc
                if spec.get("mirrored"):
                    x = -x
                ball.location = (x, y, z)
                ball.rotation_euler = (t * 4.0, t * 1.5, 0.0)
                ball.keyframe_insert("location", frame=1 + round(t * fps))
                ball.keyframe_insert("rotation_euler", frame=1 + round(t * fps))
            made["ball"] = ball
        elif kind == "tape":
            # painter's tape line on the floor; its cross marks slide backwards (treadmill) for walking in place
            bm_len = p.get("length", 1.2)
            w = p.get("width", 0.012)
            top = core.blob("prop_tape", (w / 2, bm_len / 2, 0.0006), loc=(0, p.get("y", 0.0), 0.0006),
                            shape=core.superellipsoid_shape(0.2), coll=coll)
            M.assign(top, M.felt("tape", p.get("color", "#e9c26a"), bump=0.1, fibre=0.3))
            made["tape"] = top
            step = p.get("marks", 0.0)
            if step:
                marks = []
                n = int(bm_len / step)
                for i in range(-n // 2 - 2, n // 2 + 1):
                    mk = core.blob("prop_mark%d" % i, (w * 0.75, 0.0022, 0.0009), loc=(0, i * step, 0.0012), coll=coll)
                    marks.append(mk)
                mo = core.join("prop_marks", marks, coll)
                M.assign(mo, M.felt("tape_mark", "#b9873e", bump=0.1, fibre=0.3))
                dur = spec["duration"]
                fps = spec.get("fps", 24)
                mo.location = (0, 0, 0)
                mo.keyframe_insert("location", frame=1)
                mo.location = (0, p.get("speed", 0.03) * dur, 0)
                mo.keyframe_insert("location", frame=1 + round(dur * fps))
                for fc in mo.animation_data.action.fcurves:
                    for kp in fc.keyframe_points:
                        kp.interpolation = 'LINEAR'
                made["marks"] = mo
    return made


def _grid_material(name, paper, line, cell, width):
    """Squared paper in the board's local XZ plane: thin lines every `cell` metres."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.95
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    masks = []
    for axis in ("X", "Z"):
        m = nt.nodes.new("ShaderNodeMath")
        m.operation = 'PINGPONG'           # distance to the nearest line, 0..cell/2
        m.inputs[1].default_value = cell / 2
        nt.links.new(sep.outputs[axis], m.inputs[0])
        lt = nt.nodes.new("ShaderNodeMath")
        lt.operation = 'LESS_THAN'
        nt.links.new(m.outputs[0], lt.inputs[0])
        lt.inputs[1].default_value = width / 2
        masks.append(lt)
    mx = nt.nodes.new("ShaderNodeMath")
    mx.operation = 'MAXIMUM'
    nt.links.new(masks[0].outputs[0], mx.inputs[0])
    nt.links.new(masks[1].outputs[0], mx.inputs[1])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = 'RGBA'
    nt.links.new(mx.outputs[0], mix.inputs["Factor"])
    mix.inputs["A"].default_value = core.lin(paper)
    mix.inputs["B"].default_value = core.lin(line)
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    return mat


def add_dictation(spec, coll, made):
    """Grid board + a line that grows along `steps` (cells: "u", "d", "l", "r"), keyed in its material:
    the visible length follows `times` (seconds at each corner), then the line fades out and resets
    before the loop point, so frame 1 (only the start dot) equals the last frame."""
    import bmesh
    d = spec.get("dictation")
    if not d:
        return
    fps = spec.get("fps", 24)
    b = d["board"]
    cell = b["cell"]
    cx, cy, cz = b["center"]
    w, h = b["size"]
    # board: thin felt-framed panel facing the viewer (−Y), squared paper in front
    frame = core.blob("prop_board_frame", (w / 2 + 0.008, 0.006, h / 2 + 0.008), loc=(cx, cy + 0.004, cz),
                      shape=core.superellipsoid_shape(0.12), coll=coll)
    M.assign(frame, M.wood("board_wood", "#c99a5e"))
    bm = bmesh.new()
    for x, z in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)):
        bm.verts.new((x, 0.0, z))
    bm.faces.new(bm.verts)
    me = bpy.data.meshes.new("prop_board_paper")
    bm.to_mesh(me)
    bm.free()
    paper = bpy.data.objects.new("prop_board_paper", me)
    paper.location = (cx, cy - 0.0025, cz)
    coll.objects.link(paper)
    paper.data.materials.append(_grid_material("prop_grid", "#fbf6ee", "#a9c4dc", cell, 0.0009))
    # legs so the board stands on the floor
    for sx in (-1, 1):
        leg = core.sweep("prop_board_leg", [(cx + sx * w * 0.38, cy + 0.006, cz - h / 2), (cx + sx * w * 0.42, cy + 0.006, 0.0)],
                         0.0045, sides=10, samples=4, coll=coll)
        M.assign(leg, M.wood("board_wood", "#c99a5e"))
    # the path: start dot + polyline in board coordinates (x right, z up), origin at d["start"] (cells from centre)
    sx0, sz0 = d["start"]
    pts = [(sx0 * cell, sz0 * cell)]
    for st in d["steps"]:
        x, z = pts[-1]
        dx, dz = {"r": (cell, 0), "l": (-cell, 0), "u": (0, cell), "d": (0, -cell)}[st]
        pts.append((x + dx, z + dz))
    lw = d.get("width", 0.0042) / 2
    y = cy - 0.0034
    bm = bmesh.new()
    lay = bm.verts.layers.float.new("s")
    for k in range(len(pts) - 1):
        (x0, z0), (x1, z1) = pts[k], pts[k + 1]
        tx, tz = (x1 - x0) / cell, (z1 - z0) / cell        # unit direction (axis-aligned)
        nx, nz = -tz, tx
        # square caps: extend each segment by half the width, so corners close
        a = (x0 - tx * lw, z0 - tz * lw)
        c = (x1 + tx * lw, z1 + tz * lw)
        sa = k - lw / cell
        sc = k + 1 + lw / cell
        quad = []
        for (px, pz), sv in ((a, sa), (c, sc)):
            for sign in (1, -1):
                v = bm.verts.new((cx + px + nx * lw * sign, y - 0.0002 * (k % 2), cz + pz + nz * lw * sign))
                v[lay] = sv
                quad.append(v)
        bm.faces.new((quad[0], quad[1], quad[3], quad[2]))
    me = bpy.data.meshes.new("prop_dictation_line")
    bm.to_mesh(me)
    bm.free()
    line = bpy.data.objects.new("prop_dictation_line", me)
    coll.objects.link(line)
    # line material: colour where s < head, times fade; head and fade are keyed
    mat = bpy.data.materials.new("prop_dictation_ink")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = core.lin(d.get("color", "#2f5e8e"))
    bsdf.inputs["Roughness"].default_value = 0.9
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "s"
    head = nt.nodes.new("ShaderNodeValue")
    head.name = "head"
    fade = nt.nodes.new("ShaderNodeValue")
    fade.name = "fade"
    lt = nt.nodes.new("ShaderNodeMath")
    lt.operation = 'LESS_THAN'
    nt.links.new(attr.outputs["Fac"], lt.inputs[0])
    nt.links.new(head.outputs[0], lt.inputs[1])
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = 'MULTIPLY'
    nt.links.new(lt.outputs[0], mul.inputs[0])
    nt.links.new(fade.outputs[0], mul.inputs[1])
    mx = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(mul.outputs[0], mx.inputs["Fac"])
    nt.links.new(tr.outputs[0], mx.inputs[1])
    nt.links.new(bsdf.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs[0])
    mat.surface_render_method = 'BLENDED'
    line.data.materials.append(mat)
    # start dot (always visible)
    dot = core.blob("prop_dictation_dot", (lw * 1.6, 0.0012, lw * 1.6), loc=(cx + pts[0][0], y - 0.0004, cz + pts[0][1]), coll=coll)
    M.assign(dot, M.flat("prop_dictation_dot", d.get("color", "#2f5e8e")))
    # keys: head = number of cells drawn (linear between corners), fade 1 -> 0 at the end, reset while invisible
    times = d["times"]                      # len(steps) + 1 times: start of the first stroke ... end of the last
    last = 1 + round(spec["duration"] * fps)
    kh = [(1, 0.0), (1 + round(times[0] * fps), 0.0)]
    for k in range(1, len(times)):
        kh.append((1 + round(times[k] * fps), float(k)))
    f_fade0 = 1 + round(d["fade"][0] * fps)
    f_fade1 = 1 + round(d["fade"][1] * fps)
    kh.append((f_fade1 + 1, float(len(times) - 1)))
    kh.append((f_fade1 + 2, 0.0))
    kh.append((last, 0.0))
    for f, v in kh:
        head.outputs[0].default_value = v + 0.0001 if v > 0 else 0.0
        head.outputs[0].keyframe_insert("default_value", frame=f)
    for f, v in ((1, 1.0), (f_fade0, 1.0), (f_fade1, 0.0), (f_fade1 + 2, 0.0), (f_fade1 + 3, 1.0), (last, 1.0)):
        fade.outputs[0].default_value = v
        fade.outputs[0].keyframe_insert("default_value", frame=f)
    act = nt.animation_data.action
    for fc in act.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = 'LINEAR'
    made["dictation"] = line


def add_traces(spec, ch, coll, last):
    """Felt-pen lines under the markers (props: {"type": "marker", "trace": true} + a paper sheet): the nib path
    over the whole loop, already on the paper at frame 1, so the shape to draw reads from across the room and
    the paws trace over it. Needs the baked action, so it runs after bake_keys."""
    import bmesh
    props = spec.get("props", [])
    paper = next((p for p in props if p["type"] == "paper"), None)
    marker = next((p for p in props if p["type"] == "marker" and p.get("trace")), None)
    if not (paper and marker):
        return
    sc = bpy.context.scene
    z = paper["height"] * ch.height + 0.0019
    w = marker.get("trace_width", 0.0034) / 2
    paper_rgb = core.hex_rgb("#fbf6ee")
    for side, col in (("L", marker.get("color_l", "#4f8fc0")), ("R", marker.get("color_r", "#d9534f"))):
        nib = bpy.data.objects["prop_nib_%s" % side]
        # the blob's vertices carry its position (object origin at the armature origin): follow the nib's centre
        centre = sum((v.co for v in nib.data.vertices), Vector()) / max(1, len(nib.data.vertices))
        pts = []
        for f in range(1, last):            # frame `last` repeats frame 1
            sc.frame_set(f)
            p = nib.matrix_world @ centre
            pts.append(Vector((p.x, p.y, z)))
        n = len(pts)
        bm = bmesh.new()
        ring = []
        for i in range(n):
            t = pts[(i + 1) % n] - pts[i - 1]
            t.z = 0.0
            t = t.normalized() if t.length > 1e-9 else Vector((1.0, 0.0, 0.0))
            s = Vector((-t.y, t.x, 0.0))
            ring.append((bm.verts.new(pts[i] + s * w), bm.verts.new(pts[i] - s * w)))
        for i in range(n):
            a, b = ring[i], ring[(i + 1) % n]
            bm.faces.new((a[0], a[1], b[1], b[0]))
        me = bpy.data.meshes.new("prop_trace_" + side)
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new("prop_trace_" + side, me)
        coll.objects.link(ob)
        ink = "#%02x%02x%02x" % tuple(int(round((c * 0.8 + q * 0.2) * 255)) for c, q in zip(core.hex_rgb(col), paper_rgb))
        M.assign(ob, M.flat("prop_trace_" + side, ink, rough=0.95))
    sc.frame_set(1)


def stage(spec, ch, coll, cam, keyed):
    """Props and camera for an animation. Framing: idle/happy/wave/explain share the 'card' frame; exercises fit
    their whole motion (props excluded unless `frame_props`, e.g. the dictation board)."""
    if spec.get("framing", "card") == "card":
        pts = card_points(ch, coll)
    else:
        pts = motion_points(ch, coll, keyed, spec.get("frame_z"), frame_bones_of(spec))
    made = add_props(spec, ch, coll)
    add_dictation(spec, coll, made)
    if spec.get("frame_props"):
        import numpy as np
        pts = np.concatenate([pts, studio.visible_points([o for o in coll.all_objects if o.name.startswith("prop_board")])])
    studio.frame(cam, pts, direction=spec.get("camera_dir", (0.0, -1.0, 0.12)), fill=spec.get("fill", 0.9))
    return made


def run(args):
    """Render one or more animations of one coach in a single Blender session.
    The scene is built once (EEVEE compiles its shaders once, ~2 min); between animations only the
    action, the shadow keys and the props are cleared — no scene reset (that crashes Blender)."""
    import characters
    if len(args.names) < 2:
        raise SystemExit("usage: anim <coach> <anim_id> [<anim_id> ...]")
    name = args.names[0]
    anims = args.names[1:]
    t_all = time.time()
    sc = core.reset()
    fuzz.DENSITY_SCALE = 0.4
    studio.build('anim')
    cam = studio.camera(lens=85.0)
    coll = core.collection(name)
    ch = characters.load(name).build(coll)
    studio.eevee_anim(sc, res=args.res or 720, samples=args.samples or 32)
    shadow = studio.blob_shadow(radius=0.5 * ch.height)
    for anim_id in anims:
        t0 = time.time()
        spec = load_spec(anim_id, name)
        fps = spec.get("fps", 24)
        sc.render.fps = fps
        # clean the previous animation
        if ch.rig.obj.animation_data:
            ch.rig.obj.animation_data_clear()
        if shadow.animation_data:
            shadow.animation_data_clear()
        for ob in [o for o in bpy.data.objects if o.name.startswith("prop_")]:
            bpy.data.objects.remove(ob)
        ch.rig.apply({})
        keyed = resolve(spec, ch)
        last = keyed[-1][0]
        stage(spec, ch, coll, cam, keyed)
        bake_keys(ch, keyed, spec)
        shadow_follow(ch, shadow, keyed, spec.get("shadow_r", 0.5) * ch.height, spec.get("shadow"))
        add_traces(spec, ch, coll, last)
        sc.frame_start = 1
        sc.frame_end = last
        if args.frames:
            a, b = (int(x) for x in args.frames.split("-"))
            sc.frame_start, sc.frame_end = a, b
        out_dir = os.path.join(OUT, "frames", name, anim_id)
        os.makedirs(out_dir, exist_ok=True)
        for f in os.listdir(out_dir):
            if f.endswith(".png"):
                os.remove(os.path.join(out_dir, f))
        if os.path.exists(os.path.join(out_dir, SOFT_MARK)):
            os.remove(os.path.join(out_dir, SOFT_MARK))
        sc.render.filepath = os.path.join(out_dir, "")
        sc.render.use_file_extension = True
        log("render %s/%s frames %d-%d" % (name, anim_id, sc.frame_start, sc.frame_end))
        bpy.ops.render.render(animation=True)
        log("rendered %s/%s in %.0fs" % (name, anim_id, time.time() - t0))
        if args.save_blend:
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "tmp", "%s_%s.blend" % (name, anim_id)))
        if not args.no_encode and not args.frames:
            finish(name, anim_id, spec, out_dir, last)
    log("all done in %.0fs" % (time.time() - t_all))


SOFT_MARK = "softened.txt"


def soften_frames(frames_dir, feather):
    """Close-ups fill the frame edge to edge; fade the outer `feather` (share of the width) into the card colour
    so the video still melts into the kid card (#FFF6EA) like the full-figure loops. Runs once per render
    (a marker file keeps it from being applied twice)."""
    import numpy as np
    mark = os.path.join(frames_dir, SOFT_MARK)
    if os.path.exists(mark):
        return
    files = sorted(f for f in os.listdir(frames_dir) if f.endswith(".png"))
    if not files:
        return
    mask = None
    card = np.array(core.hex_rgb(studio.CARD_BG), dtype=np.float32)
    for f in files:
        p = os.path.join(frames_dir, f)
        img = bpy.data.images.load(p)
        img.colorspace_settings.name = 'Non-Color'          # raw 8-bit sRGB values, no transform
        w, h = img.size
        if mask is None:
            fx = np.minimum(np.arange(w), np.arange(w)[::-1]).astype(np.float32)
            fy = np.minimum(np.arange(h), np.arange(h)[::-1]).astype(np.float32)
            t = np.clip(np.minimum(fx[None, :], fy[:, None]) / (feather * w), 0.0, 1.0)
            mask = (t * t * (3.0 - 2.0 * t))[..., None]
        px = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        px = px.reshape(h, w, 4)
        px[..., :3] = px[..., :3] * mask + card * (1.0 - mask)
        px[..., 3] = 1.0
        img.pixels.foreach_set(px.ravel())
        img.filepath_raw = p
        img.file_format = 'PNG'
        img.save()
        bpy.data.images.remove(img)
    with open(mark, "w") as fh:
        fh.write("feather %.3f\n" % feather)


def finish(name, anim_id, spec, out_dir, last):
    """Soft edges (if the spec asks for them), encode MP4/WebM/poster and write the meta JSON."""
    fps = spec.get("fps", 24)
    if spec.get("soft_edges"):
        soften_frames(out_dir, spec["soft_edges"])
    base = os.path.join(OUT, "tmp", "video", name, anim_id)
    encode(out_dir, last, base, fps)
    meta = {"durationSec": round((last - 1) / fps, 3), "frames": last, "fps": fps, "loop": spec.get("loop", True),
            "mirrored": bool(spec.get("mirrored")), "exerciseId": spec.get("exerciseId"), "title": spec.get("title")}
    with open(base + ".json", "w", encoding="utf-8") as fh:
        json.dump(meta, fh, ensure_ascii=False, indent=1)
    log("encoded", base)


def reencode(args):
    """Re-encode already rendered frames, e.g. to add soft edges to a loop rendered without them:
    encode <coach> <anim_id> ... (frames softened once keep their edges; a new feather needs a re-render)."""
    name = args.names[0]
    for anim_id in args.names[1:]:
        spec = load_spec(anim_id, name)
        out_dir = os.path.join(OUT, "frames", name, anim_id)
        last = len([f for f in os.listdir(out_dir) if f.endswith(".png")])
        finish(name, anim_id, spec, out_dir, last)


def posecheck(args):
    """Quick look at every key pose of an animation: Cycles 360 px per key + contact sheet (no EEVEE compile)."""
    import characters
    name, anim_id = args.names[0], args.names[1]
    sc = core.reset()
    fuzz.DENSITY_SCALE = 0.25
    studio.build('anim')
    cam = studio.camera(lens=85.0)
    coll = core.collection(name)
    ch = characters.load(name).build(coll)
    spec = load_spec(anim_id, name)
    keyed = resolve(spec, ch)
    stage(spec, ch, coll, cam, keyed)
    studio.cycles_still(sc, res=args.res or 360, samples=args.samples or 24, transparent=False)
    bgn = next(n for n in sc.world.node_tree.nodes if n.type == "BACKGROUND")
    bgn.inputs["Color"].default_value = core.lin("#FFF6EA")
    out_dir = os.path.join(OUT, "tmp", "poses", name + "_" + anim_id)
    os.makedirs(out_dir, exist_ok=True)
    for f in os.listdir(out_dir):
        if f.startswith("k") and f.endswith(".png"):
            os.remove(os.path.join(out_dir, f))
    paths = []
    for i, (frame, pose) in enumerate(keyed):
        pose_apply(ch, pose)
        sc.render.filepath = os.path.join(out_dir, "k%02d_f%03d.png" % (i, frame))
        bpy.ops.render.render(write_still=True)
        paths.append(sc.render.filepath)
    log("poses written to", out_dir)
    subprocess.run(["py", "-3.13", os.path.join(HERE, "tools", "sheet.py"), out_dir], check=True)
