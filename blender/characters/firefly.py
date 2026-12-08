"""Светлячок — flying teal felt firefly: round head with antennae and a rosy cheek, translucent veined
wings with a pale rim, a warm softly glowing segmented lantern (steady light, no blinking), six thin legs."""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

from lib import core as C
from lib import materials as M
from lib import parts as Pt
from lib.core import link
from lib.palette import col_as
from lib.surf import Surface
from characters.common import Character, look

NAME = "firefly"
HEIGHT = 0.2
FUR = dict(fuzz_density=380000.0, fuzz_len=0.0008)
LIFT = 0.12   # hovering height of the body


def wing_mesh(coll, name, length, width, attach, direction, up):
    """Flat elliptical wing membrane (polar grid) with a 'rim' attribute (1 at the edge)."""
    bm = bmesh.new()
    rim = bm.verts.layers.float.new("rim")
    rings, segs = 10, 40
    centre = bm.verts.new((0.0, length * 0.5, 0.0))
    centre[rim] = 0.0
    grid = []
    for i in range(1, rings + 1):
        r = i / rings
        ring = []
        for j in range(segs):
            a = 2 * math.pi * j / segs
            x = math.cos(a) * width * 0.5 * r
            y = length * 0.5 + math.sin(a) * length * 0.5 * r
            # narrower towards the root
            x *= 0.55 + 0.45 * min(1.0, y / (length * 0.45))
            v = bm.verts.new((x, y, 0.0015 * (1 - r) * math.cos(a * 2)))
            v[rim] = r
            ring.append(v)
        grid.append(ring)
    for j in range(segs):
        bm.faces.new((centre, grid[0][j], grid[0][(j + 1) % segs]))
    for i in range(rings - 1):
        for j in range(segs):
            j1 = (j + 1) % segs
            bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j1], grid[i][j1]))
    ob = C.obj_from_bm(name, bm, coll)
    C.apply_matrix(ob, C.orient_matrix(attach, direction, up=up))
    return ob


def build(coll):
    ch = Character(NAME, coll, HEIGHT)
    rig = ch.rig
    teal = ch.color("head", "firefly.head")
    z0 = LIFT

    # ---------------------------------------------------------------- head
    hc = Vector((0.0, -0.034, z0 + 0.03))
    head = C.blob("firefly_head", (0.037, 0.034, 0.034), loc=hc, coll=coll, lumps=0.0007, seed=1)
    blush = col_as(NAME, "blush", "firefly.head")
    cheeks = [((s * 0.027, -0.05, z0 + 0.02), (0.0075, 0.02, 0.006)) for s in (1, -1)]
    ch.felt(head, "head", "head", regions=[("#9c8f78", cheeks)], **FUR)
    hs = Surface(head)
    mpts = [hs.ray((x, -0.3, z), (0, 1, 0), lift=0.0005)[0] for x, z in ((-0.017, z0 + 0.02), (-0.009, z0 + 0.0135), (0.0, z0 + 0.012), (0.009, z0 + 0.0135), (0.017, z0 + 0.02))]
    ch.part(Pt.mouth(coll, "firefly_mouth", mpts, thick=0.0011), "head")
    np_, nn = hs.ray((0.0, -0.3, z0 + 0.03), (0, 1, 0))
    snout = C.blob("firefly_snout", (0.009, 0.006, 0.007), loc=np_ + nn * 0.001, coll=coll)
    ch.felt(snout, "head", "head", **FUR)
    for s, side in ((1, "L"), (-1, "R")):
        p, n = hs.ray((s * 0.017, -0.3, z0 + 0.036), (0, 1, 0))
        n = (n + Vector((0, -0.5, 0.05))).normalized()
        ch.eye(side, p - n * 0.001, n, 0.0165, squash=1.12, iris_frac=0.78, sclera="#efe4d2")
        bpts = [hs.ray((s * x, -0.3, z), (0, 1, 0), lift=0.0013)[0] for x, z in ((0.009, z0 + 0.0545), (0.019, z0 + 0.0565), (0.029, z0 + 0.0515))]
        ch.part(Pt.brow(coll, "firefly_brow.%s" % side, bpts, 0.0032, color="#2f3b37", mat="firefly_brow"), "head")
    antennae = {}
    for s, side in ((1, "L"), (-1, "R")):
        a = hs.snap((s * 0.012, -0.036, z0 + 0.065))[0]
        mid = a + Vector((s * 0.01, -0.006, 0.03))
        tip = a + Vector((s * 0.026, -0.016, 0.052))
        antennae[side] = (a, tip)
        st = C.sweep("firefly_antenna.%s" % side, [a - Vector((0, 0, 0.004)), mid, tip], 0.0024, sides=10, samples=16, coll=coll, cap_rings=2)
        ch.felt(st, "antenna.%s" % side, "antenna", palette_key="body", mat="firefly.limb", fuzz_density=0.0)
        knob = C.blob("firefly_knob.%s" % side, (0.0062, 0.0055, 0.0055), loc=tip, coll=coll)
        ch.felt(knob, "antenna.%s" % side, "antenna", palette_key="body", mat="firefly.limb", fuzz_density=0.0)

    # ---------------------------------------------------------------- thorax and glowing lantern
    thorax = C.blob("firefly_thorax", (0.029, 0.03, 0.028), loc=(0.0, 0.012, z0 + 0.004), coll=coll, lumps=0.0007, seed=2)
    ch.felt(thorax, "body", "body", **FUR)
    path = [Vector((0.0, 0.026, z0 - 0.004)), Vector((0.0, 0.056, z0 - 0.024)), Vector((0.0, 0.088, z0 - 0.05)), Vector((0.0, 0.108, z0 - 0.072))]
    lantern = C.sweep("firefly_lantern", path, lambda t: 0.034 * math.sin(math.pi * (0.12 + 0.88 * t)) ** 0.6 + 0.004,
                      sides=28, samples=40, coll=coll, cap_rings=6)
    M.assign(lantern, M.glow("firefly.glow", "#ee8a22", strength=0.95, segments=6.0))
    ch.part(lantern, "abdomen")
    ld = bpy.data.lights.new("firefly_light", 'POINT')
    ld.energy = 0.45
    ld.color = (1.0, 0.72, 0.38)
    ld.shadow_soft_size = 0.03
    light = bpy.data.objects.new("firefly_light", ld)
    light.location = (0.0, 0.075, z0 - 0.02)
    link(light, coll)
    ch.part(light, "abdomen")

    # ---------------------------------------------------------------- wings (two pairs) and legs
    wings = {}
    for s, side in ((1, "L"), (-1, "R")):
        for k, (ln, wd, ang, tilt) in enumerate(((0.095, 0.046, 32, 58), (0.082, 0.04, 62, 36))):
            att = Vector((s * 0.01, 0.012, z0 + 0.026))
            d = Vector((s * math.sin(math.radians(ang)) * 0.6, math.cos(math.radians(ang)) * 0.55, math.sin(math.radians(tilt)))).normalized()
            up = Vector((s * 1.0, -0.4, 0.2))
            w = wing_mesh(coll, "firefly_wing%d.%s" % (k, side), ln, wd, att, d, up)
            M.assign(w, M.wing("firefly.wing", ch.color("wing", "firefly.wing"), alpha=0.68))
            w.visible_shadow = False
            ch.part(w, "wing%d.%s" % (k, side))
            wings[(k, side)] = (att, att + d * ln)
    legs = {}
    for s, side in ((1, "L"), (-1, "R")):
        for k, dy in enumerate((-0.012, 0.004, 0.02)):
            hip = Vector((s * 0.014, 0.012 + dy, z0 - 0.016))
            knee = hip + Vector((s * 0.012, -0.008 + dy * 0.3, -0.012))
            foot = knee + Vector((s * 0.002, -0.006 + dy * 0.4, -0.018))
            legs[(k, side)] = (hip, foot)
            lg = C.sweep("firefly_leg%d.%s" % (k, side), [hip, knee, foot], [0.0032, 0.003, 0.0034], sides=10, samples=14, coll=coll, cap_rings=2)
            ch.felt(lg, "leg%d.%s" % (k, side), "leg", palette_key="body", mat="firefly.limb", fuzz_density=0.0)

    # ---------------------------------------------------------------- rig
    rig.bone("root", (0, 0, 0), (0, 0, 0.03))
    rig.bone("body", (0, 0.012, z0 - 0.02), (0, 0.012, z0 + 0.02), "root")
    rig.bone("head", (0, -0.012, z0 + 0.012), (0, -0.034, z0 + 0.07), "body", inherit_scale='NONE')
    rig.bone("abdomen", path[0], path[-1], "body", inherit_scale='NONE')
    for s, side in ((1, "L"), (-1, "R")):
        a, tip = antennae[side]
        rig.bone("antenna.%s" % side, a, tip, "head")
        for k in range(2):
            att, end = wings[(k, side)]
            rig.bone("wing%d.%s" % (k, side), att, end, "body", inherit_scale='NONE')
        for k in range(3):
            hip, foot = legs[(k, side)]
            rig.bone("leg%d.%s" % (k, side), hip, foot, "body", inherit_scale='NONE')
    ch.define_eye_bones()
    rig.build()
    ch.attach_all()

    ch.poses["still"] = {
        "root": {"twist": -58},
        "body": {"fwd": 6},
        "head": {"twist": 10, "out": -6},
        **look(-10, 4),
    }
    ch.avatar_radius = 0.06
    ch.avatar_offset = (0.0, -0.01, -0.005)
    ch.camera_dir = (0.0, -1.0, 0.08)
    hs.free()
    return ch
