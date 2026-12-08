"""Зайчик — grey-blue felt hare sitting upright: cream muzzle, chest and tail, long ears with pink insides
(one folded over), mustard knitted scarf with a fringe. Modelled in the sitting pose of the reference."""
import math

from mathutils import Matrix, Vector

from lib import core as C
from lib import fuzz
from lib import materials as M
from lib import parts as Pt
from lib.palette import col_as
from lib.surf import Surface
from characters.common import Character, look

NAME = "rabbit"
HEIGHT = 0.34
FUR = dict(fuzz_density=1300000.0, fuzz_len=0.0017)
CREAM = dict(fuzz_density=900000.0, fuzz_len=0.0016)


def ear_segment(coll, name, a, b, r0, r1, front, flat=0.24):
    """Flat ear blade: wide across (perpendicular to the ear axis and its front), thin along `front`."""
    width_dir = (b - a).cross(front).normalized()
    return C.sweep(name, [a, (a + b) / 2, b], [r0, (r0 + r1) / 2 * 1.08, r1], sides=18, samples=14, flat=flat,
                   up=width_dir, coll=coll, cap_rings=4)


def build(coll):
    ch = Character(NAME, coll, HEIGHT)
    rig = ch.rig
    cream = col_as(NAME, "chest", "rabbit.paw")
    muzzle_c = ch.color("muzzle", "rabbit.muzzle")

    # ---------------------------------------------------------------- head
    hc = Vector((0.0, -0.004, 0.2))
    head = C.meta("rabbit_head", [
        {"type": "ELLIPSOID", "co": hc, "r": 0.04, "size": (0.98, 1.02, 0.9)},
        {"co": (0.016, -0.018, 0.188), "r": 0.024},
        {"co": (-0.016, -0.018, 0.188), "r": 0.024},
        {"co": (0.0, 0.008, 0.214), "r": 0.03},
        {"type": "ELLIPSOID", "co": (0.0, -0.026, 0.19), "r": 0.022, "size": (1.15, 1.25, 0.95)},
    ], res=0.0011, coll=coll, lumps=0.0007, seed=1)
    face_regions = [(muzzle_c, [((0.0, -0.05, 0.184), (0.03, 0.03, 0.018)), ((0.0, -0.035, 0.17), (0.025, 0.03, 0.014))])]
    ch.felt(head, "head", "fur_head", regions=face_regions, **FUR)
    hs = Surface(head)
    for s in (1, -1):
        cp, cn = hs.ray((s * 0.011, -0.2, 0.188), (0, 1, 0))
        pad = C.blob("rabbit_cheekpad%d" % s, (0.0125, 0.008, 0.0105), loc=cp + cn * 0.001, coll=coll)
        ch.felt(pad, "head", "muzzle", **CREAM)
    np_, nn = hs.ray((0.0, -0.2, 0.197), (0, 1, 0))
    nose = C.blob("rabbit_nose", (0.0072, 0.0055, 0.0052), loc=np_ + nn * 0.004, coll=coll,
                  shape=lambda p: Vector((p.x * (1.0 + 0.3 * p.z), p.y, p.z)))
    ch.felt(nose, "head", "nose", fuzz_density=0.0, rough=0.6, sheen=0.3, bump=0.1)
    mpts = [hs.ray((x, -0.2, z), (0, 1, 0), lift=0.0052)[0] for x, z in ((-0.017, 0.186), (-0.008, 0.18), (0.0, 0.1785), (0.008, 0.18), (0.017, 0.186))]
    ch.part(Pt.mouth(coll, "rabbit_mouth", mpts, thick=0.0009), "head")
    for s, side in ((1, "L"), (-1, "R")):
        p, n = hs.ray((s * 0.017, -0.2, 0.208), (0, 1, 0))
        n = (n + Vector((s * 0.15, -0.5, 0))).normalized()
        ch.eye(side, p - n * 0.0012, n, 0.0158, squash=1.12, iris_frac=0.8, sclera="#efe3cf")
        bpts = [hs.ray((s * x, -0.2, z), (0, 1, 0), lift=0.0014)[0] for x, z in ((0.008, 0.2258), (0.018, 0.2278), (0.029, 0.2222))]
        ch.part(Pt.brow(coll, "rabbit_brow.%s" % side, bpts, 0.0036, color=ch.color("brow", "rabbit.brow")), "head")
    # ears: two segments each (base, tip), pink inside
    ears = {}
    for s, side in ((1, "L"), (-1, "R")):
        base = Vector((s * 0.015, 0.006, 0.226))
        mid = Vector((s * 0.026, 0.01, 0.29))
        tip = Vector((s * 0.036, 0.012, 0.352))
        front = Vector((s * 0.15, -1, 0.05)).normalized()
        ears[side] = (base, mid, tip)
        e1 = ear_segment(coll, "rabbit_ear1.%s" % side, base, mid, 0.012, 0.0225, front, flat=0.26)
        ch.felt(e1, "ear.%s" % side, "ear", palette_key="fur_head", **FUR)
        e2 = ear_segment(coll, "rabbit_ear2.%s" % side, mid - (mid - base).normalized() * 0.006, tip, 0.0225, 0.0055, front, flat=0.26)
        ch.felt(e2, "ear_tip.%s" % side, "ear", palette_key="fur_head", **FUR)
        off = -front * 0.0
        i1 = ear_segment(coll, "rabbit_earin1.%s" % side, base + Vector((0, 0, 0.01)) + front * 0.0042, mid + front * 0.0042, 0.006, 0.0152, front, flat=0.14)
        ch.felt(i1, "ear.%s" % side, "ear_inner", fuzz_density=300000.0, fuzz_len=0.0009)
        i2 = ear_segment(coll, "rabbit_earin2.%s" % side, mid - (mid - base).normalized() * 0.004 + front * 0.0042, tip - (tip - mid).normalized() * 0.013 + front * 0.0036,
                         0.0152, 0.0035, front, flat=0.14)
        ch.felt(i2, "ear_tip.%s" % side, "ear_inner", fuzz_density=300000.0, fuzz_len=0.0009)
    tuft = C.leaf("rabbit_tuft", 0.016, 0.008, 0.004, curl=0.3, coll=coll)
    tp, tn = hs.snap((0.0, 0.0, 0.24))
    C.apply_matrix(tuft, C.orient_matrix(tp - tn * 0.002, Vector((0.2, 0.2, 1.0)), up=(0, -1, 0)))
    ch.felt(tuft, "head", "fur_head", fuzz_density=500000.0, fuzz_len=0.0015)

    # ---------------------------------------------------------------- body (sitting)
    body = C.meta("rabbit_body", [
        {"type": "ELLIPSOID", "co": (0.0, 0.01, 0.092), "r": 0.04, "size": (0.88, 1.0, 1.7)},
        {"type": "ELLIPSOID", "co": (0.0, -0.006, 0.12), "r": 0.03, "size": (0.95, 1.0, 1.4)},
        {"co": (0.0, 0.004, 0.162), "r": 0.024},
        {"co": (0.0, 0.016, 0.04), "r": 0.036},
    ], res=0.0013, coll=coll, lumps=0.0008, seed=3)
    chest = [((0.0, -0.045, 0.1), (0.022, 0.03, 0.062))]
    ch.felt(body, "torso", "fur", regions=[(cream, chest)], **FUR)
    bs = Surface(body)
    # tail: fluffy cream pompom
    tl = C.meta("rabbit_tail", [{"co": (0.0, 0.054, 0.034), "r": 0.017}, {"co": (0.0, 0.062, 0.03), "r": 0.013}],
                res=0.0009, coll=coll, lumps=0.0012, lump_scale=90, seed=4)
    ch.felt(tl, "tail", "tail", fuzz_density=1800000.0, fuzz_len=0.0035)

    # front legs (straight, thin) with cream paws
    front_legs = {}
    for s, side in ((1, "L"), (-1, "R")):
        sh = Vector((s * 0.017, -0.022, 0.128))
        el = Vector((s * 0.02, -0.03, 0.066))
        pw = Vector((s * 0.021, -0.034, 0.012))
        front_legs[side] = (sh, el, pw)
        ch.part(Pt.limb(coll, "rabbit_arm.%s" % side, [sh, el], [0.0105, 0.0095], ch.color("fur"), "rabbit.fur", seed=10 + s, **FUR), "upper_arm.%s" % side)
        ch.part(Pt.limb(coll, "rabbit_forearm.%s" % side, [el, pw], [0.0095, 0.0092], ch.color("fur"), "rabbit.fur", seed=12 + s, **FUR), "forearm.%s" % side)
        ch.part(Pt.ball(coll, "rabbit_elbow.%s" % side, el, 0.0097, ch.color("fur"), "rabbit.fur", **FUR), "upper_arm.%s" % side)
        paw = C.meta("rabbit_paw%s" % side, [
            {"type": "ELLIPSOID", "co": pw + Vector((0, -0.006, -0.004)), "r": 0.011, "size": (1.05, 1.4, 0.75)},
        ] + [{"co": pw + Vector((dx, -0.018, -0.0065)), "r": 0.0042} for dx in (-0.0055, 0.0, 0.0055)], res=0.0008, coll=coll, seed=14 + s)
        for v in paw.data.vertices:
            v.co.z = max(v.co.z, 0.0)
        ch.felt(paw, "hand.%s" % side, "paw", **CREAM)

    # hind legs: big haunch (thigh), hidden shin, long foot with a cream toe pad
    hind = {}
    for s, side in ((1, "L"), (-1, "R")):
        hip = Vector((s * 0.03, 0.02, 0.056))
        knee = Vector((s * 0.034, -0.016, 0.03))
        heel = Vector((s * 0.033, 0.03, 0.011))
        toe = Vector((s * 0.036, -0.05, 0.007))
        hind[side] = (hip, knee, heel, toe)
        hc_ = Vector((s * 0.031, 0.006, 0.04))
        haunch = C.blob("rabbit_haunch.%s" % side, (0.022, 0.04, 0.032), loc=hc_, rot=(-18, 0, s * -6), coll=coll, lumps=0.0008, seed=16 + s)
        ch.felt(haunch, "thigh.%s" % side, "fur", **FUR)
        shin = C.sweep("rabbit_shin.%s" % side, [knee, heel], [0.011, 0.0095], sides=14, samples=6, coll=coll)
        ch.felt(shin, "shin.%s" % side, "fur", **FUR)
        foot = C.meta("rabbit_foot%s" % side, [
            {"type": "CAPSULE", "co": (heel + toe) / 2 + Vector((0, 0, -0.001)), "r": 0.0095, "size": (heel - toe).length / 2,
             "rot": (0, 0, 90 + math.degrees(math.atan2((toe - heel).y, (toe - heel).x)) - 90)},
        ], res=0.0009, coll=coll, seed=18 + s)
        for v in foot.data.vertices:
            v.co.z = max(v.co.z, 0.0)
        ch.felt(foot, "foot.%s" % side, "fur", **FUR)
        toes = C.meta("rabbit_toes%s" % side, [
            {"type": "ELLIPSOID", "co": toe + Vector((0, 0.004, 0.001)), "r": 0.0105, "size": (1.1, 1.3, 0.8)},
        ] + [{"co": toe + Vector((dx, -0.006, -0.002)), "r": 0.0045} for dx in (-0.006, 0.0, 0.006)], res=0.0008, coll=coll, seed=20 + s)
        for v in toes.data.vertices:
            v.co.z = max(v.co.z, 0.0)
        ch.felt(toes, "foot.%s" % side, "paw", **CREAM)

    # ---------------------------------------------------------------- scarf (mustard knit)
    yarn = ch.color("scarf", "rabbit.scarf")
    knit = M.knit("rabbit.scarf", yarn, cols=10.0, rows=46.0)
    scarf_parts = []
    for k, (z, rr, tube) in enumerate(((0.164, 0.03, 0.0105), (0.151, 0.033, 0.0112))):
        pts = [Vector((math.sin(a) * rr, -math.cos(a) * rr * 1.05 + 0.004, z + 0.003 * math.sin(2 * a + k))) for a in
               [math.radians(d) for d in range(-200, 181, 20)]]
        loop = C.sweep("rabbit_scarf%d" % k, pts, tube, sides=14, samples=80, coll=coll, flat=0.8, cap_rings=3)
        C.lumpify(loop, 0.0007, 90.0, 30 + k)
        scarf_parts.append(loop)
    knot = C.blob("rabbit_knot", (0.012, 0.009, 0.011), loc=(-0.016, -0.034, 0.152), coll=coll, lumps=0.0006, seed=33)
    scarf_parts.append(knot)
    end_pts = [Vector((-0.017, -0.037, 0.148)), Vector((-0.024, -0.045, 0.125)), Vector((-0.03, -0.05, 0.1)), Vector((-0.034, -0.052, 0.08))]
    hang = C.sweep("rabbit_scarf_end", end_pts, [0.0125, 0.0135, 0.014, 0.014], sides=12, samples=24, flat=0.32,
                   up=(0, -1, 0), coll=coll, cap_rings=2)
    scarf_parts.append(hang)
    for ob in scarf_parts:
        M.assign(ob, knit)
        fuzz.add(ob, yarn, density=500000.0, length=0.0012, seed=35, name="rabbit_scarf")
        ch.part(ob, "torso")
    for i in range(7):
        x = -0.034 + (i - 3) * 0.0034
        a = Vector((x, -0.052, 0.072))
        fr = C.sweep("rabbit_fringe%d" % i, [a + Vector((0, 0, 0.004)), a + Vector((0.0005 * (i - 3), -0.001, -0.011))], 0.0016, sides=8, samples=4, coll=coll, cap_rings=2)
        M.assign(fr, knit)
        ch.part(fr, "torso")

    # ---------------------------------------------------------------- rig
    rig.bone("root", (0, 0, 0), (0, 0, 0.04))
    rig.bone("torso", (0, 0.01, 0.04), (0, 0.0, 0.168), "root")
    rig.bone("head", (0, 0.0, 0.168), (0, 0.0, 0.24), "torso", inherit_scale='NONE')
    rig.bone("tail", (0, 0.045, 0.034), (0, 0.07, 0.03), "torso", inherit_scale='NONE')
    for s, side in ((1, "L"), (-1, "R")):
        base, mid, tip = ears[side]
        rig.bone("ear.%s" % side, base, mid, "head")
        rig.bone("ear_tip.%s" % side, mid, tip, "ear.%s" % side)
        sh, el, pw = front_legs[side]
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
    ch.poses["freeze"] = {"root": {"loc_h": [0, 0, 0.02]}, "torso": {"out": -9, "twist": -8}, "head": {"out": 12, "fwd": -8},
                          "upper_arm.R": {"out": 150, "fwd": 20}, "forearm.R": {"out": -25},
                          "upper_arm.L": {"fwd": 62, "out": -26}, "forearm.L": {"fwd": 112},
                          "ear.L": {"out": 18}, "ear.R": {"out": -14}, "ear_tip.L": {"out": 40}}
    ch.poses["still"] = {
        "root": {"twist": 22},
        "head": {"twist": 12, "out": -8, "fwd": -12},
        "ear.R": {"out": 8, "fwd": -6},
        "ear.L": {"out": 22, "fwd": -4},
        "ear_tip.L": {"out": 118, "fwd": 14},
        **look(20, 14),
    }
    ch.avatar_radius = 0.065
    ch.avatar_offset = (0.0, 0.0, -0.01)
    hs.free()
    bs.free()
    return ch
