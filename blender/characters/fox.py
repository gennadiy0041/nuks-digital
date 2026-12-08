"""Лиса — sitting red-orange felt fox: cream cheeks, chest bib and tail tip, dark legs and ear tips,
big bushy tail wrapped around the front paws. Modelled sitting (as on the sheet); the tail has three
segments on bones so it can swing behind when she stands up."""
import math

from mathutils import Matrix, Vector

from lib import core as C
from lib import materials as M
from lib import parts as Pt
from lib.palette import col_as
from lib.surf import Surface
from characters.common import Character, look

NAME = "fox"
HEIGHT = 0.336
FUR = dict(fuzz_density=1300000.0, fuzz_len=0.0014)
DARK = dict(fuzz_density=900000.0, fuzz_len=0.0014)


def build(coll):
    ch = Character(NAME, coll, HEIGHT)
    rig = ch.rig
    cream = col_as(NAME, "cream", "fox.tail_tip")
    dark = ch.color("legs", "fox.legs")

    # ---------------------------------------------------------------- head with a pointed snout
    hc = Vector((0.0, 0.0, 0.238))
    head = C.meta("fox_head", [
        {"type": "ELLIPSOID", "co": hc, "r": 0.048, "size": (1.12, 1.06, 0.96)},
        {"type": "ELLIPSOID", "co": (0.0, -0.054, 0.226), "r": 0.02, "size": (1.25, 2.0, 1.0)},
        {"co": (0.0, -0.085, 0.226), "r": 0.0118},
        {"co": (0.034, -0.02, 0.221), "r": 0.029},
        {"co": (-0.034, -0.02, 0.221), "r": 0.029},
    ], res=0.0011, coll=coll, lumps=0.0007, seed=1)
    face_regions = [(cream, [((0.036, -0.04, 0.214), (0.036, 0.04, 0.018)), ((-0.036, -0.04, 0.214), (0.036, 0.04, 0.018)),
                             ((0.0, -0.065, 0.212), (0.025, 0.06, 0.012))])]
    ch.felt(head, "head", "fur", regions=face_regions, **FUR)
    hs = Surface(head)
    np_, nn = hs.ray((0.0, -0.2, 0.229), (0, 1, 0))
    nose = C.blob("fox_nose", (0.0105, 0.0085, 0.0078), loc=np_ + Vector((0, 0.002, 0.001)), coll=coll)
    M.assign(nose, M.bead("fox_nose_bead", ch.color("nose", "fox.nose"), rough=0.3))
    ch.part(nose, "head")
    mpts = [hs.ray((x, -0.2, z), (0, 1, 0), lift=0.0005)[0] for x, z in ((-0.027, 0.2165), (-0.014, 0.211), (0.0, 0.2115), (0.007, 0.2145))]
    ch.part(Pt.mouth(coll, "fox_mouth", mpts, thick=0.0009), "head")
    for s, side in ((1, "L"), (-1, "R")):
        p, n = hs.ray((s * 0.022, -0.2, 0.246), (0, 1, 0))
        n = (n + Vector((0, -0.4, 0.1))).normalized()
        ch.eye(side, p - n * 0.001, n, 0.02, squash=0.95, iris_frac=0.72, sclera="#f2e6d4")
        bpts = [hs.ray((s * x, -0.2, z), (0, 1, 0), lift=0.0015)[0] for x, z in ((0.008, 0.2635), (0.022, 0.2665), (0.037, 0.2595))]
        ch.part(Pt.brow(coll, "fox_brow.%s" % side, bpts, 0.004, color=ch.color("brow", "fox.brow")), "head")
        # cheek fluff: pointed cream tufts sticking out sideways
        for k, (dz, ln, ang) in enumerate(((0.004, 0.036, -6), (-0.008, 0.03, -24), (-0.018, 0.024, -40))):
            cp, cn = hs.snap((s * 0.06, -0.022, 0.222 + dz))
            t = C.leaf("fox_cheek%d.%s" % (k, side), ln, 0.022, 0.007, curl=-0.2, tip=1.3, base=0.4, coll=coll)
            d = Vector((s * 1.0, -0.25, math.tan(math.radians(ang))))
            C.apply_matrix(t, C.orient_matrix(cp - cn * 0.006, d, up=(0, -1, 0.3)))
            ch.felt(t, "head", "cheek", palette_key="cream", **FUR)
        # big triangular ears: orange back, dark tip, cream inside
        base = hs.snap((s * 0.032, 0.004, 0.276))[0]
        axis = Vector((s * 0.42, 0.06, 1.0)).normalized()
        front = Vector((s * 0.2, -1, 0.0)).normalized()
        front = (front - axis * front.dot(axis)).normalized()
        m = C.orient_matrix(base - axis * 0.006, axis, up=front)
        ear = C.leaf("fox_ear.%s" % side, 0.084, 0.054, 0.011, curl=0.05, cup=-0.18, tip=0.85, base=0.35, coll=coll)
        C.apply_matrix(ear, m)
        tip_pos = m @ Vector((0, 0.082, 0))
        rim = [(tuple(tip_pos), (0.026, 0.026, 0.04))] + [(tuple(m @ Vector((sx * 0.024, 0.04, -0.004))), (0.009, 0.05, 0.012)) for sx in (1, -1)]
        ch.felt(ear, "head", "ear", palette_key="fur", mat="fox.ear%s" % side, regions=[(col_as(NAME, "ear_tip", "fox.legs"), rim)], **FUR)
        inner = C.leaf("fox_ear_in.%s" % side, 0.064, 0.036, 0.004, cup=-0.2, tip=0.85, base=0.35, coll=coll)
        C.apply_matrix(inner, m @ Matrix.Translation((0, 0.004, 0.0052)))
        ch.felt(inner, "head", "ear_inner", fuzz_density=600000.0, fuzz_len=0.0016)

    # ---------------------------------------------------------------- body (sitting) with chest bib
    body = C.meta("fox_body", [
        {"type": "ELLIPSOID", "co": (0.0, 0.012, 0.1), "r": 0.042, "size": (1.0, 1.12, 1.55)},
        {"type": "ELLIPSOID", "co": (0.0, -0.01, 0.152), "r": 0.032, "size": (1.05, 1.0, 1.25)},
        {"co": (0.0, 0.0, 0.196), "r": 0.024},
        {"co": (0.0, 0.025, 0.045), "r": 0.04},
    ], res=0.0013, coll=coll, lumps=0.0009, seed=3)
    bib = [((0.0, -0.04, 0.15), (0.026, 0.03, 0.06)), ((0.0, -0.03, 0.198), (0.024, 0.03, 0.022))]
    ch.felt(body, "torso", "body", palette_key="tail", mat="fox.body", regions=[(cream, bib)], **FUR)
    # chest fluff tufts (cream felt petals hanging down)
    bs = Surface(body)
    for k, (x, z, ln) in enumerate(((-0.012, 0.19, 0.026), (0.01, 0.192, 0.028), (0.0, 0.172, 0.028), (-0.016, 0.168, 0.022), (0.016, 0.17, 0.022), (0.0, 0.15, 0.024))):
        tp, tn = bs.ray((x, -0.2, z), (0, 1, 0))
        t = C.leaf("fox_bib%d" % k, ln, 0.016, 0.005, curl=-0.25, tip=1.2, base=0.5, coll=coll)
        C.apply_matrix(t, C.orient_matrix(tp - tn * 0.004 + tn * 0.002, Vector((x * 6, -0.35, -1.0)), up=tn))
        ch.felt(t, "torso", "bib", palette_key="cream", **FUR)

    # front legs: dark stockings straight down, paws
    front = {}
    for s, side in ((1, "L"), (-1, "R")):
        sh = Vector((s * 0.02, -0.028, 0.14))
        el = Vector((s * 0.021, -0.036, 0.075))
        pw = Vector((s * 0.021, -0.04, 0.012))
        front[side] = (sh, el, pw)
        ch.part(Pt.limb(coll, "fox_arm.%s" % side, [sh, el], [0.0125, 0.0115], col_as(NAME, "tail", "fox.body"), "fox.body", seed=10 + s, **FUR), "upper_arm.%s" % side)
        fa = Pt.limb(coll, "fox_forearm.%s" % side, [el, pw], [0.0112, 0.0105], dark, "fox.legs", seed=12 + s, **DARK)
        ch.part(fa, "forearm.%s" % side)
        ch.part(Pt.ball(coll, "fox_elbow.%s" % side, el, 0.0114, dark, "fox.legs", **DARK), "upper_arm.%s" % side)
        paw = C.meta("fox_paw%s" % side, [
            {"type": "ELLIPSOID", "co": pw + Vector((0, -0.006, -0.003)), "r": 0.012, "size": (1.05, 1.35, 0.78)},
        ] + [{"co": pw + Vector((dx, -0.017, -0.006)), "r": 0.0045} for dx in (-0.006, 0.0, 0.006)], res=0.0008, coll=coll, seed=14 + s)
        for v in paw.data.vertices:
            v.co.z = max(v.co.z, 0.0)
        ch.felt(paw, "hand.%s" % side, "legs", **DARK)

    # hind haunches + dark hind paws
    hind = {}
    for s, side in ((1, "L"), (-1, "R")):
        hip = Vector((s * 0.034, 0.024, 0.06))
        knee = Vector((s * 0.038, -0.01, 0.032))
        heel = Vector((s * 0.036, 0.03, 0.012))
        toe = Vector((s * 0.038, -0.03, 0.008))
        hind[side] = (hip, knee, heel, toe)
        haunch = C.blob("fox_haunch.%s" % side, (0.026, 0.042, 0.037), loc=(s * 0.033, 0.012, 0.042), rot=(-15, 0, s * -5), coll=coll, lumps=0.0008, seed=16 + s)
        ch.felt(haunch, "thigh.%s" % side, "body", palette_key="tail", mat="fox.body", **FUR)
        shin = C.sweep("fox_shin.%s" % side, [knee, heel], [0.011, 0.0095], sides=14, samples=6, coll=coll)
        ch.felt(shin, "shin.%s" % side, "legs", **DARK)
        foot = C.meta("fox_foot%s" % side, [
            {"type": "ELLIPSOID", "co": toe + Vector((0, 0.008, 0.002)), "r": 0.012, "size": (1.0, 1.6, 0.75)},
        ] + [{"co": toe + Vector((dx, -0.008, -0.002)), "r": 0.0045} for dx in (-0.006, 0.0, 0.006)], res=0.0008, coll=coll, seed=18 + s)
        for v in foot.data.vertices:
            v.co.z = max(v.co.z, 0.0)
        ch.felt(foot, "foot.%s" % side, "legs", **DARK)

    # ---------------------------------------------------------------- bushy tail: 3 segments wrapping to the front
    path = [Vector(p) for p in ((0.0, 0.05, 0.05), (0.045, 0.078, 0.058), (0.085, 0.05, 0.05), (0.098, 0.0, 0.036),
                                (0.08, -0.045, 0.026), (0.04, -0.07, 0.022), (-0.005, -0.078, 0.022))]
    pts = C.catmull(path, 61)
    rad = [0.017 + 0.017 * math.sin(math.pi * min(1.0, (i / 60) * 1.15)) ** 0.8 for i in range(61)]
    rad = [max(r, 0.019) if i > 50 else r for i, r in enumerate(rad)]
    cuts = (0, 20, 40, 60)
    tip_c = pts[-10]
    tail_regions = [(cream, [(tuple(tip_c), (0.05, 0.045, 0.045)), (tuple(pts[-1]), (0.035, 0.035, 0.035))])]
    for k in range(3):
        a, b = cuts[k], cuts[k + 1]
        a0 = max(0, a - 2)
        seg = C.sweep("fox_tail%d" % k, pts[a0:b + 1], rad[a0:b + 1], sides=20, samples=(b - a0) * 2, coll=coll, cap_rings=5)
        C.lumpify(seg, 0.0016, 55.0, 40 + k)
        ch.felt(seg, "tail%d" % (k + 1), "tail", palette_key=col_as(NAME, "tail", "fox.body"), regions=tail_regions,
                fuzz_density=1500000.0, fuzz_len=0.0024)

    # ---------------------------------------------------------------- rig
    rig.bone("root", (0, 0, 0), (0, 0, 0.04))
    rig.bone("torso", (0, 0.02, 0.04), (0, 0.0, 0.2), "root")
    rig.bone("head", (0, 0.0, 0.2), (0, 0.0, 0.28), "torso", inherit_scale='NONE')
    for k in range(3):
        rig.bone("tail%d" % (k + 1), pts[cuts[k]], pts[cuts[k + 1]], "torso" if k == 0 else "tail%d" % k, inherit_scale='NONE')
    for s, side in ((1, "L"), (-1, "R")):
        sh, el, pw = front[side]
        rig.bone("upper_arm.%s" % side, sh, el, "torso", inherit_scale='NONE')
        rig.bone("forearm.%s" % side, el, pw, "upper_arm.%s" % side)
        rig.bone("hand.%s" % side, pw, pw + Vector((0, -0.02, 0)), "forearm.%s" % side)
        hip, knee, heel, toe = hind[side]
        rig.bone("thigh.%s" % side, hip, knee, "torso", inherit_scale='NONE')
        rig.bone("shin.%s" % side, knee, heel, "thigh.%s" % side)
        rig.bone("foot.%s" % side, heel, toe, "shin.%s" % side)
    ch.define_eye_bones()
    rig.build()
    ch.attach_all()

    ch.poses["stand"] = {}
    # standing on the hind legs (Канатоходец): hips lifted, legs straight, paws out, tail swung behind
    rope = {"root": {"loc_h": [0, 0, 0.11]}, "head": {"fwd": 10},
            "tail1": {"rz": 58, "up": 12}, "tail2": {"rz": 88, "up": 6}, "tail3": {"rz": 84, "up": 12}}
    for side in ("L", "R"):
        rope["thigh." + side] = {"fwd": -50, "out": -9}
        rope["shin." + side] = {"fwd": 113}
        rope["foot." + side] = {"up": -63}
        rope["upper_arm." + side] = {"out": 82}
        rope["forearm." + side] = {"out": 4}
    ch.poses["rope"] = rope
    ch.poses["still"] = {
        "root": {"twist": 22},
        "head": {"twist": 14, "out": -9, "fwd": -8},
        **look(20, 8),
    }
    ch.avatar_radius = 0.07
    ch.avatar_offset = (0.0, 0.0, 0.005)
    hs.free()
    bs.free()
    return ch
