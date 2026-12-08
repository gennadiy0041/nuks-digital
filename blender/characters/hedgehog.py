"""Ёжик — pear-shaped cream felt hedgehog with terracotta leaf-shaped felt spines on the crown and back,
pointy snout with a black bead nose, small round ear, pinkish-tan paws."""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

from lib import core as C
from lib import materials as M
from lib import parts as Pt
from lib import fuzz
from lib.surf import Surface
from characters.common import Character, look

NAME = "hedgehog"
HEIGHT = 0.258
FUR = dict(fuzz_density=1300000.0, fuzz_len=0.0016)
PAW = dict(fuzz_density=500000.0, fuzz_len=0.001)


def spines(coll, name, surf, centre, rows, rng, flow_up=False):
    """Felt leaf spines laid in overlapping rows on the back of a part; returns one joined object."""
    objs = []
    for (el, n, az0, az1, ln, wd) in rows:
        for i in range(n):
            az = math.radians(az0 + (az1 - az0) * (i + 0.5 * (rng.random() - 0.5)) / max(1, n - 1))
            e = math.radians(el + rng.uniform(-4, 4))
            d = Vector((math.sin(az) * math.cos(e), -math.cos(az) * math.cos(e), math.sin(e)))
            hit, nrm = surf.ray(centre + d * 0.3, -d)
            if hit is None:
                continue
            # spines flow away from the face: backwards and down (crown ones up and back)
            flow = Vector((0.0, 1.0, -0.3)) if not flow_up else Vector((0.0, 0.8, 0.8))
            flow = (flow - nrm * flow.dot(nrm)).normalized()
            direction = (nrm * 0.5 + flow * 0.85).normalized()
            L = ln * rng.uniform(0.88, 1.12)
            W = wd * rng.uniform(0.9, 1.1)
            lf = C.leaf("%s_%d" % (name, len(objs)), L, W, 0.0045, curl=0.12, cup=0.1, tip=0.95, base=0.55, coll=coll)
            m = C.orient_matrix(hit - direction * 0.006, direction, up=nrm, roll=rng.uniform(-12, 12))
            C.apply_matrix(lf, m)
            C.set_attr_float(lf, "leafrand", rng.random())
            objs.append(lf)
    return C.join(name, objs, coll)


def build(coll):
    ch = Character(NAME, coll, HEIGHT)
    rig = ch.rig
    rng = random.Random(7)
    face_c = ch.color("face", "hedgehog.face")

    # ---------------------------------------------------------------- body (pear) and head with snout
    body = C.meta("hedgehog_body", [
        {"type": "ELLIPSOID", "co": (0.0, 0.002, 0.076), "r": 0.06, "size": (1.0, 0.95, 1.12)},
        {"type": "ELLIPSOID", "co": (0.0, 0.0, 0.122), "r": 0.05, "size": (0.95, 0.92, 1.0)},
    ], res=0.0014, coll=coll, lumps=0.001, seed=2)
    ch.felt(body, "torso", "body", **FUR)
    head = C.meta("hedgehog_head", [
        {"type": "ELLIPSOID", "co": (0.0, -0.004, 0.172), "r": 0.047, "size": (1.0, 1.0, 1.02)},
        {"type": "CAPSULE", "co": (0.0, -0.05, 0.186), "r": 0.017, "size": 0.022, "rot": (0, 0, 90)},
        {"co": (0.0, -0.078, 0.19), "r": 0.0095},
    ], res=0.0011, coll=coll, lumps=0.0008, seed=3)
    ch.felt(head, "head", "head", palette_key="body", mat="hedgehog.head", regions=[(face_c, [((0.0, -0.06, 0.185), (0.03, 0.04, 0.03))])], **FUR)
    hs = Surface(head)
    bs = Surface(body)
    np_, nn = hs.ray((0.0, -0.3, 0.19), (0, 1, 0))
    nose = C.blob("hedgehog_nose", (0.0085, 0.008, 0.0082), loc=np_ + Vector((0, -0.002, 0.0)), coll=coll)
    M.assign(nose, M.bead("hedgehog_nose_bead", ch.color("nose", "hedgehog.nose"), rough=0.25))
    ch.part(nose, "head")
    mpts = [hs.ray((x, -0.3, z), (0, 1, 0), lift=0.0005)[0] for x, z in ((-0.024, 0.172), (-0.013, 0.1655), (0.0, 0.164), (0.013, 0.1655), (0.024, 0.172))]
    ch.part(Pt.mouth(coll, "hedgehog_mouth", mpts, thick=0.001), "head")
    for s, side in ((1, "L"), (-1, "R")):
        p, n = hs.ray((s * 0.019, -0.3, 0.191), (0, 1, 0))
        n = (n + Vector((s * 0.1, -0.5, 0))).normalized()
        ch.eye(side, p - n * 0.001, n, 0.0158, squash=1.18, iris_frac=0.78, sclera="#f2e6d2")
        bpts = [hs.ray((s * x, -0.3, z), (0, 1, 0), lift=0.0014)[0] for x, z in ((0.009, 0.2035), (0.019, 0.2075), (0.03, 0.2045))]
        ch.part(Pt.brow(coll, "hedgehog_brow.%s" % side, bpts, 0.0036, color=ch.color("brow", "hedgehog.brow")), "head")
        ep, en = hs.snap((s * 0.042, 0.002, 0.19))
        ear = C.blob("hedgehog_ear.%s" % side, (0.012, 0.012, 0.005), coll=coll)
        facing = (en * 0.6 + Vector((0, -1, 0)) * 0.4).normalized()
        C.apply_matrix(ear, C.orient_matrix(ep + en * 0.004, Vector((0, 0, 1)) - facing * facing.z, up=facing))
        ch.felt(ear, "head", "ear", **PAW)

    # ---------------------------------------------------------------- spines
    back_rows = [(66, 9, 90, 270, 0.078, 0.032), (46, 12, 62, 298, 0.084, 0.034), (24, 13, 56, 304, 0.086, 0.034),
                 (2, 13, 56, 304, 0.082, 0.033), (-20, 12, 66, 294, 0.072, 0.03), (-42, 9, 90, 270, 0.058, 0.026)]
    sp_body = spines(coll, "hedgehog_spines_body", bs, Vector((0.0, 0.0, 0.1)), back_rows, rng)
    M.assign(sp_body, M.leaf_felt("hedgehog.spikes", ch.color("spikes", "hedgehog.spikes")))
    fuzz.add(sp_body, ch.color("spikes", "hedgehog.spikes"), density=260000.0, length=0.0009, seed=4, name="hedgehog_spikes")
    ch.part(sp_body, "torso")
    crown_rows = [(80, 7, 55, 305, 0.068, 0.029), (58, 9, 56, 304, 0.074, 0.031), (34, 8, 66, 294, 0.072, 0.03)]
    sp_head = spines(coll, "hedgehog_spines_head", hs, Vector((0.0, 0.004, 0.172)), crown_rows, rng, flow_up=True)
    M.assign(sp_head, M.leaf_felt("hedgehog.spikes", ch.color("spikes", "hedgehog.spikes")))
    ch.part(sp_head, "head")

    # ---------------------------------------------------------------- arms (bent onto the belly) and feet
    arms = {}
    for s, side in ((1, "L"), (-1, "R")):
        sh = Vector((s * 0.048, -0.02, 0.118))
        el = Vector((s * 0.054, -0.036, 0.094))
        wr = Vector((s * 0.042, -0.054, 0.082))
        arms[side] = (sh, el, wr)
        ch.part(Pt.limb(coll, "hedgehog_arm.%s" % side, [sh, el], [0.0115, 0.011], ch.color("arm"), "hedgehog.arm", seed=10 + s, **PAW), "upper_arm.%s" % side)
        ch.part(Pt.limb(coll, "hedgehog_forearm.%s" % side, [el, wr], [0.0108, 0.0102], ch.color("arm"), "hedgehog.arm", seed=12 + s, **PAW), "forearm.%s" % side)
        ch.part(Pt.ball(coll, "hedgehog_elbow.%s" % side, el, 0.011, ch.color("arm"), "hedgehog.arm", **PAW), "upper_arm.%s" % side)
        hand = C.meta("hedgehog_hand%s" % side, [
            {"type": "ELLIPSOID", "co": wr + Vector((s * -0.005, -0.005, -0.004)), "r": 0.011, "size": (1.0, 0.8, 1.1)},
        ] + [{"co": wr + Vector((s * -0.012, -0.006 + dy, -0.008)), "r": 0.0038} for dy in (-0.004, 0.0, 0.004)], res=0.0007, coll=coll, seed=14 + s)
        ch.felt(hand, "hand.%s" % side, "arm", **PAW)
    legs = {}
    for s, side in ((1, "L"), (-1, "R")):
        hip = Vector((s * 0.026, -0.006, 0.03))
        ank = Vector((s * 0.028, -0.012, 0.01))
        legs[side] = (hip, ank)
        leg = C.sweep("hedgehog_leg.%s" % side, [hip, ank], [0.012, 0.011], sides=14, samples=5, coll=coll)
        ch.felt(leg, "shin.%s" % side, "foot", **PAW)
        fc = Vector((s * 0.03, -0.022, 0.0))
        foot = C.meta("hedgehog_foot%s" % side, [
            {"type": "ELLIPSOID", "co": fc + Vector((0, 0.004, 0.008)), "r": 0.014, "size": (1.05, 1.5, 0.62)},
        ] + [{"co": fc + Vector((dx, -0.018, 0.0045)), "r": 0.0045} for dx in (-0.0075, 0.0, 0.0075)], res=0.0008, coll=coll, seed=18 + s)
        for v in foot.data.vertices:
            v.co.z = max(v.co.z, 0.0)
        ch.felt(foot, "foot.%s" % side, "foot", **PAW)

    # ---------------------------------------------------------------- rig
    rig.bone("root", (0, 0, 0), (0, 0, 0.03))
    rig.bone("torso", (0, 0, 0.03), (0, 0, 0.15), "root")
    rig.bone("head", (0, 0, 0.15), (0, 0, 0.22), "torso", inherit_scale='NONE')
    for s, side in ((1, "L"), (-1, "R")):
        sh, el, wr = arms[side]
        rig.bone("upper_arm.%s" % side, sh, el, "torso", inherit_scale='NONE')
        rig.bone("forearm.%s" % side, el, wr, "upper_arm.%s" % side)
        rig.bone("hand.%s" % side, wr, wr + Vector((s * -0.012, -0.006, -0.008)), "forearm.%s" % side)
        hip, ank = legs[side]
        rig.bone("shin.%s" % side, hip, ank, "torso", inherit_scale='NONE')
        rig.bone("foot.%s" % side, ank, Vector((s * 0.03, -0.045, 0.004)), "shin.%s" % side)
    ch.define_eye_bones()
    rig.build()
    ch.attach_all()

    ch.poses["still"] = {
        "root": {"twist": 32},
        "head": {"twist": 10, "out": -6, "fwd": -10},
        **look(16, 12),
    }
    ch.avatar_radius = 0.07
    ch.avatar_offset = (0.0, 0.0, -0.01)
    hs.free()
    bs.free()
    return ch
