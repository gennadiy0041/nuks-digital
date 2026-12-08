"""Черепаха — tortoise with a teal-green domed carapace of raised hexagonal felt scutes, olive-yellow head,
neck and sturdy legs with pale toe pads, yellow beak, brown plastron."""
import math

import bmesh
from mathutils import Matrix, Vector

from lib import core as C
from lib import materials as M
from lib import parts as Pt
from lib import fuzz
from lib.surf import Surface
from characters.common import Character, look

NAME = "turtle"
HEIGHT = 0.193
SKIN = dict(fuzz_density=330000.0, fuzz_len=0.0009)

SHELL_C = Vector((0.0, 0.016, 0.036))
SHELL_R = Vector((0.097, 0.113, 0.163))
RIM_Z = 0.041


def _plate_dirs():
    """Scute centres as unit directions (character faces -Y): vertebral, costal and marginal rows."""
    dirs = []

    def d(az, el):
        a, e = math.radians(az), math.radians(el)
        return Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))).normalized()
    for y in (-0.5, 0.02, 0.52):            # three big vertebral scutes along the top
        dirs.append(Vector((0.0, y, 1.0)).normalized())
    for s in (1, -1):                        # costal scutes
        for az in (40, 90, 140):
            dirs.append(d(s * az, 36))
    for s in (1, -1):                        # smaller marginal scutes along the rim
        for az in range(14, 180, 26):
            dirs.append(d(s * az, 5))
    dirs.append(d(180, 5))
    dirs.append(d(0, 6))
    return dirs


def carapace(coll):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=6, radius=1.0)
    dirs = _plate_dirs()
    attr = bm.verts.layers.float.new("plate")
    dead = []
    for v in bm.verts:
        u = v.co.normalized()
        ds = sorted(((u - p).length for p in dirs))
        border = ds[1] - ds[0]
        groove = min(1.0, border / 0.07)
        plate = groove * groove * (3 - 2 * groove)
        bulge = 0.012 * plate + 0.004 * plate * max(0.0, 1.0 - ds[0] / 0.35)
        p = Vector((u.x * SHELL_R.x, u.y * SHELL_R.y, u.z * SHELL_R.z)) + SHELL_C
        n = Vector((u.x / SHELL_R.x, u.y / SHELL_R.y, u.z / SHELL_R.z)).normalized()
        # flare the rim outwards a little, lift the front edge for the neck
        if p.z < RIM_Z + 0.03:
            k = max(0.0, (RIM_Z + 0.03 - p.z) / 0.03)
            p += Vector((n.x, n.y, 0.0)) * (0.02 * k * k)
        v.co = p + n * bulge
        v[attr] = plate
        front_lift = 0.018 * max(0.0, -u.y - 0.55) / 0.45
        if p.z < RIM_Z + front_lift:
            dead.append(v)
    bmesh.ops.delete(bm, geom=dead, context='VERTS')
    # thicken the open bottom edge with a rounded lip
    edges = [e for e in bm.edges if e.is_boundary]
    ret = bmesh.ops.extrude_edge_only(bm, edges=edges)
    new_verts = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]
    for v in new_verts:
        n = Vector((v.co.x - SHELL_C.x, v.co.y - SHELL_C.y, 0.0)).normalized()
        v.co += -n * 0.012 + Vector((0, 0, 0.004))
        v[attr] = 0.6
    ob = C.obj_from_bm("turtle_shell", bm, coll)
    # copy the float layer into a mesh attribute for the shader
    me = ob.data
    return ob


def build(coll):
    ch = Character(NAME, coll, HEIGHT)
    rig = ch.rig
    skin = ch.color("skin")
    leg_c = ch.color("leg")

    # ---------------------------------------------------------------- shell, body, plastron
    shell = carapace(coll)
    M.assign(shell, M.shell("turtle.shell", ch.color("shell", "turtle.shell"), ch.color("groove", "turtle.groove")))
    fuzz.add(shell, ch.color("shell", "turtle.shell"), density=220000.0, length=0.001, seed=2, name="turtle_shell")
    ch.part(shell, "body")
    body = C.blob("turtle_body", (0.062, 0.08, 0.036), loc=(0.0, 0.014, 0.08), coll=coll)
    ch.felt(body, "body", "leg", **SKIN)
    plastron = C.blob("turtle_plastron", (0.066, 0.086, 0.018), loc=(0.0, 0.014, 0.05), coll=coll, lumps=0.0006, seed=3)
    ch.felt(plastron, "body", "plastron", fuzz_density=400000.0, fuzz_len=0.0012)

    # ---------------------------------------------------------------- neck and head
    neck_a = Vector((0.0, -0.07, 0.062))
    neck_b = Vector((0.0, -0.133, 0.122))
    neck = C.sweep("turtle_neck", [neck_a, (neck_a + neck_b) / 2 + Vector((0, 0.004, -0.004)), neck_b], [0.027, 0.025, 0.024],
                   sides=18, samples=10, coll=coll, cap_rings=5)
    C.lumpify(neck, 0.0008, 60.0, 4)
    ch.felt(neck, "neck", "head", palette_key="leg", mat="turtle.head", **SKIN)
    hc = Vector((0.0, -0.152, 0.151))
    head = C.meta("turtle_head", [
        {"type": "ELLIPSOID", "co": hc, "r": 0.043, "size": (1.08, 1.0, 0.96)},
        {"co": hc + Vector((0.0, -0.014, -0.016)), "r": 0.03},
    ], res=0.0012, coll=coll, lumps=0.0008, seed=5)
    ch.felt(head, "head", "head", palette_key="leg", mat="turtle.head", **SKIN)
    hs = Surface(head)
    bp, bn = hs.ray((0.0, -0.3, 0.14), (0, 1, 0))
    beak = C.meta("turtle_beak", [
        {"type": "ELLIPSOID", "co": bp + Vector((0, 0.006, 0.002)), "r": 0.014, "size": (1.25, 1.0, 0.85)},
        {"type": "ELLIPSOID", "co": bp + Vector((0, -0.006, -0.002)), "r": 0.009, "size": (1.0, 1.0, 0.85)},
        {"co": bp + Vector((0, -0.012, -0.006)), "r": 0.0045},
    ], res=0.0007, coll=coll, seed=7)
    ch.felt(beak, "head", "beak", fuzz_density=150000.0, fuzz_len=0.0008, sheen=0.4)
    mpts = [hs.ray((x, -0.3, z), (0, 1, 0), lift=0.0006)[0] for x, z in ((-0.032, 0.137), (-0.019, 0.129), (0.0, 0.1255), (0.019, 0.129), (0.032, 0.137))]
    ch.part(Pt.mouth(coll, "turtle_mouth", mpts, thick=0.0011), "head")
    for s, side in ((1, "L"), (-1, "R")):
        p, n = hs.ray((s * 0.021, -0.3, 0.16), (0, 1, 0))
        n = (n + Vector((0, -0.5, 0.05))).normalized()
        ch.eye(side, p - n * 0.0016, n, 0.0205, squash=1.12, iris_frac=0.74, sclera="#f0e2c8")
        bpts = [hs.ray((s * x, -0.3, z), (0, 1, 0), lift=0.0015)[0] for x, z in ((0.008, 0.1785), (0.019, 0.1795), (0.03, 0.1735))]
        ch.part(Pt.brow(coll, "turtle_brow.%s" % side, bpts, 0.0042, color=ch.color("brow", "turtle.brow")), "head")

    # ---------------------------------------------------------------- legs with pale toe pads
    legs = {}
    for s, side in ((1, "L"), (-1, "R")):
        for fb, (yy, upname, lowname) in (("front", (-0.058, "upper_arm", "forearm")), ("back", (0.074, "thigh", "shin"))):
            top = Vector((s * 0.061, yy * 1.1, 0.064))
            knee = Vector((s * 0.071, yy * 1.1 - 0.004, 0.032))
            foot = Vector((s * 0.073, yy * 1.1 - 0.006, 0.0))
            legs[(side, fb)] = (top, knee, foot, upname, lowname)
            up = C.sweep("turtle_%s_up.%s" % (fb, side), [top, knee], [0.026, 0.027], sides=18, samples=8, coll=coll, cap_rings=5)
            C.lumpify(up, 0.0009, 60.0, 10 + s)
            ch.felt(up, "%s.%s" % (upname, side), "leg", **SKIN)
            low = C.meta("turtle_%s_low%s" % (fb, side), [
                {"type": "CAPSULE", "co": (knee + foot) / 2 + Vector((0, 0, 0.004)), "r": 0.028, "size": 0.014, "rot": (0, 90, 0)},
                {"type": "ELLIPSOID", "co": foot + Vector((0, -0.004, 0.012)), "r": 0.03, "size": (1.05, 1.1, 0.6)},
            ], res=0.0012, coll=coll, lumps=0.0008, seed=12 + s)
            for v in low.data.vertices:
                v.co.z = max(v.co.z, 0.0)
            ch.felt(low, "%s.%s" % (lowname, side), "leg", **SKIN)
            ch.part(Pt.ball(coll, "turtle_%s_knee.%s" % (fb, side), knee, 0.0265, leg_c, "turtle.leg", **SKIN), "%s.%s" % (upname, side))
            for k, dx in enumerate((-0.016, 0.0, 0.016)):
                tp = foot + Vector((dx, -0.03 + abs(dx) * 0.3, 0.008))
                toe = C.blob("turtle_toe_%s%d.%s" % (fb, k, side), (0.0085, 0.008, 0.0078), loc=tp, coll=coll)
                for v in toe.data.vertices:
                    v.co.z = max(v.co.z, 0.0)
                ch.felt(toe, "%s.%s" % (lowname, side), "toe", fuzz_density=300000.0, fuzz_len=0.001)
    tail = C.sweep("turtle_tail", [(0.0, 0.1, 0.055), (0.0, 0.122, 0.042)], [0.011, 0.004], sides=12, samples=6, coll=coll)
    ch.felt(tail, "body", "leg", **SKIN)

    # ---------------------------------------------------------------- rig
    rig.bone("root", (0, 0, 0), (0, 0, 0.03))
    rig.bone("body", (0, 0.014, 0.04), (0, 0.014, 0.12), "root")
    rig.bone("neck", neck_a, neck_b, "body", inherit_scale='NONE')
    rig.bone("head", neck_b, neck_b + Vector((0, -0.02, 0.06)), "neck", inherit_scale='NONE')
    for (side, fb), (top, knee, foot, upname, lowname) in legs.items():
        rig.bone("%s.%s" % (upname, side), top, knee, "body", inherit_scale='NONE')
        rig.bone("%s.%s" % (lowname, side), knee, foot + Vector((0, 0, 0.012)), "%s.%s" % (upname, side))
    ch.define_eye_bones()
    rig.build()
    ch.attach_all()

    ch.poses["stand"] = {}
    ch.poses["sit"] = {"root": {"loc": [0.0, 0.03, 0.028]}, "body": {"fwd": -62},
                       "neck": {"fwd": 58}, "head": {"fwd": 8},
                       "upper_arm.L": {"fwd": 46, "out": -34}, "upper_arm.R": {"fwd": 46, "out": -34},
                       "forearm.L": {"fwd": 72}, "forearm.R": {"fwd": 72},
                       "thigh.L": {"fwd": 26, "out": 10}, "thigh.R": {"fwd": 26, "out": 10},
                       "shin.L": {"fwd": -8}, "shin.R": {"fwd": -8},
                       "eye.L": {"scale": [1.0, 0.55, 1.0]}, "eye.R": {"scale": [1.0, 0.55, 1.0]}}
    ch.poses["still"] = {
        "root": {"twist": 74},
        "neck": {"up": 10},
        "head": {"twist": -22, "up": 14, "out": -6},
        **look(-6, 16),
    }
    ch.head_bone = "head"
    ch.avatar_radius = 0.075
    ch.camera_dir = (0.0, -1.0, 0.1)
    hs.free()
    return ch
