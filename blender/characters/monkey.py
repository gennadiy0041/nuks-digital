"""Обезьянка — brown felt monkey with a cream face mask, big round ears, spiky tuft, curly tail,
teal knitted vest with wooden buttons. Has real fingers on bones (fist / edge / palm exercises)."""
import math

from mathutils import Matrix, Vector

from lib import core as C
from lib import fuzz
from lib import materials as M
from lib import parts as Pt
from lib.surf import Surface, cut, inflated_copy, solidify
from characters.common import Character, look

NAME = "monkey"
HEIGHT = 0.31
FUR = dict(fuzz_density=1300000.0, fuzz_len=0.0016)
SKIN = dict(fuzz_density=500000.0, fuzz_len=0.0012)


def build(coll):
    ch = Character(NAME, coll, HEIGHT)
    rig = ch.rig

    # ---------------------------------------------------------------- head
    hc = Vector((0.0, 0.0, 0.222))
    head = C.meta("monkey_head", [
        {"type": "ELLIPSOID", "co": hc, "r": 0.05, "size": (1.12, 1.06, 1.1)},
        {"co": (0.0, 0.008, 0.242), "r": 0.047},
        {"co": (0.0, -0.012, 0.198), "r": 0.041},
    ], res=0.0013, coll=coll, lumps=0.0009, seed=1)
    face = ch.color("face", "monkey.face")
    # cream face mask painted into the head felt (seamless): two eye lobes + the muzzle area
    mask = [((0.022, -0.05, 0.232), (0.027, 0.045, 0.031)), ((-0.022, -0.05, 0.232), (0.027, 0.045, 0.031)),
            ((0.0, -0.05, 0.2), (0.043, 0.04, 0.03)), ((0.0, -0.055, 0.218), (0.03, 0.03, 0.02))]
    ch.felt(head, "head", "fur_head", sheen=0.55, regions=[(face, mask)], **FUR)
    hs = Surface(head)
    mp, mn = hs.ray((0.0, -0.2, 0.197), (0, 1, 0))
    muzzle = C.blob("monkey_muzzle", (0.04, 0.024, 0.029), loc=mp + Vector((0, 0.008, 0.0)), coll=coll, lumps=0.0006, seed=4,
                    shape=lambda p: Vector((p.x * (1.0 + 0.1 * p.z), p.y, p.z)))
    ch.felt(muzzle, "head", "face", **SKIN)
    ms = Surface(muzzle)
    np_, nn = ms.ray((0.0, -0.2, 0.213), (0, 1, 0))
    nose = C.blob("monkey_nose", (0.0095, 0.0065, 0.0068), loc=np_ + Vector((0, 0.001, 0)), coll=coll,
                  shape=lambda p: Vector((p.x * (1.0 + 0.25 * p.z), p.y, p.z)))
    ch.felt(nose, "head", "nose", fuzz_density=0.0, rough=0.6, sheen=0.3, bump=0.1)
    mpts = ms.path([(-0.027, -0.05, 0.2025), (-0.015, -0.058, 0.1915), (0.0, -0.06, 0.1875), (0.015, -0.058, 0.1915), (0.027, -0.05, 0.2025)], lift=0.0004)
    ch.part(Pt.mouth(coll, "monkey_mouth", mpts, thick=0.001), "head")
    for s, side in ((1, "L"), (-1, "R")):
        p, n = hs.ray((s * 0.022, -0.2, 0.229), (0, 1, 0))
        n = (n + Vector((0, -0.7, 0))).normalized()
        ch.eye(side, p + n * 0.0008, n, 0.0172, squash=1.2, iris_frac=0.9, sclera=face, sclera_depth=0.35)
        bpts = [Vector((s * 0.01, 0, 0.2585)), Vector((s * 0.023, 0, 0.2615)), Vector((s * 0.038, 0, 0.2545))]
        bpts = [hs.ray(Vector((q.x, -0.2, q.z)), (0, 1, 0), lift=0.0018)[0] for q in bpts]
        ch.part(Pt.brow(coll, "monkey_brow.%s" % side, bpts, 0.0034, color=ch.color("brow", "monkey.brow")), "head")
        # big round ears: brown rim + peach dish
        ep, en = hs.snap((s * 0.056, 0.006, 0.222))
        facing = (en * 0.62 + Vector((0, -1, 0)) * 0.38).normalized()
        upd = (Vector((0, 0, 1)) - facing * facing.z).normalized()
        m = C.orient_matrix(ep + en * 0.028, upd, up=facing)
        ear = C.blob("monkey_ear.%s" % side, (0.036, 0.037, 0.008), subdiv=4, coll=coll, lumps=0.0005, seed=6 + s)
        C.apply_matrix(ear, m)
        ch.felt(ear, "head", "ear", **SKIN)
        dish = C.blob("monkey_ear_in.%s" % side, (0.026, 0.027, 0.0035), subdiv=3, coll=coll)
        C.apply_matrix(dish, m @ Matrix.Translation((0.0, -0.002, 0.0058)))
        ch.felt(dish, "head", "hand", **SKIN)
    # spiky tuft: felt petals radiating from the crown
    tufts = [(-42, 18, 0.05), (-20, 24, 0.058), (4, 22, 0.066), (24, 16, 0.052), (-60, 8, 0.042), (42, 6, 0.04)]
    for i, (az, tilt, ln) in enumerate(tufts):
        a = math.radians(az)
        tp, tn = hs.snap((math.sin(a) * 0.022, 0.014 + math.cos(a) * 0.006, 0.276))
        t = C.leaf("monkey_tuft%d" % i, ln, 0.024, 0.009, curl=0.4, tip=1.1, base=0.5, cup=0.15, coll=coll)
        d = Vector((math.sin(a) * 0.9, 0.25 + 0.01 * tilt, 1.0))
        C.apply_matrix(t, C.orient_matrix(tp - tn * 0.004, d, up=(0, -1, 0.3)))
        ch.felt(t, "head", "fur_head", fuzz_density=450000.0, fuzz_len=0.0012)

    # ---------------------------------------------------------------- body + knitted vest
    body = C.meta("monkey_body", [
        {"type": "ELLIPSOID", "co": (0.0, 0.004, 0.104), "r": 0.04, "size": (1.0, 0.92, 1.0)},
        {"type": "ELLIPSOID", "co": (0.0, 0.004, 0.146), "r": 0.036, "size": (1.06, 0.88, 1.0)},
        {"co": (0.0, 0.004, 0.172), "r": 0.022},
    ], res=0.0014, coll=coll, lumps=0.0008, seed=8)
    ch.felt(body, "torso", "fur", **FUR)
    vest = inflated_copy(body, "monkey_vest", 0.0045, coll)
    sh_pts = {1: Vector((0.04, 0.004, 0.158)), -1: Vector((-0.04, 0.004, 0.158))}

    def keep(c):
        if c.z < 0.084 or c.z > 0.178:
            return False
        for s in (1, -1):
            if (c - sh_pts[s]).length < 0.021:
                return False
        if c.y < -0.01 and c.z > 0.138 and abs(c.x) < (c.z - 0.138) * 0.95 + 0.002:
            return False
        return True
    cut(vest, [((0, 0, 0.084), (0, 0, 1)), ((0, 0, 0.178), (0, 0, 1))], keep)
    vs = Surface(vest)
    solidify(vest, 0.003)
    knit = M.knit("monkey.vest", ch.color("vest", "monkey.vest"), cols=34.0, rows=24.0 / 0.1, mapping='CYL')
    M.assign(vest, knit)
    fuzz.add(vest, ch.color("vest", "monkey.vest"), density=300000.0, length=0.0014, seed=9, name="monkey_vest")
    ch.part(vest, "torso")
    for i, z in enumerate((0.132, 0.104)):
        bp, bn = vs.ray((0.0, -0.2, z), (0, 1, 0))
        btn, holes = Pt.button(coll, "monkey_button%d" % i, bp + bn * 0.0042, bn, 0.0062, color=ch.color("button", "monkey.button"))
        ch.part(btn, "torso")
        for h in holes:
            ch.part(h, "torso")

    # ---------------------------------------------------------------- arms with fingers
    arm = {}
    hand_col = ch.color("hand", "monkey.hand")
    for s, side in ((1, "L"), (-1, "R")):
        sh = Vector((s * 0.04, 0.004, 0.158))
        el = Vector((s * 0.05, 0.0, 0.1))
        wr = Vector((s * 0.054, -0.004, 0.052))
        arm[side] = (sh, el, wr)
        ch.part(Pt.limb(coll, "monkey_upperarm.%s" % side, [sh, el], [0.0158, 0.015], ch.color("fur"), "monkey.fur",
                        seed=20 + s, **FUR), "upper_arm.%s" % side)
        ch.part(Pt.limb(coll, "monkey_forearm.%s" % side, [el, wr + Vector((0, 0, 0.004))], [0.015, 0.0158], ch.color("fur"), "monkey.fur",
                        seed=22 + s, **FUR), "forearm.%s" % side)
        ch.part(Pt.ball(coll, "monkey_shoulder.%s" % side, sh, 0.0172, ch.color("fur"), "monkey.fur", **FUR), "torso")
        ch.part(Pt.ball(coll, "monkey_elbow.%s" % side, el, 0.0153, ch.color("fur"), "monkey.fur", **FUR), "upper_arm.%s" % side)
        # palm (flat, facing the body), 4 fingers and a thumb
        pc = wr + Vector((0.0, -0.002, -0.016))
        palm = C.blob("monkey_palm.%s" % side, (0.0092, 0.0145, 0.017), loc=pc, coll=coll, lumps=0.0003, seed=24 + s)
        ch.felt(palm, "hand.%s" % side, "hand", **SKIN)
        for k in range(4):
            fy = -0.0102 + k * 0.0068
            base = pc + Vector((s * 0.0005, fy, -0.013))
            tip = base + Vector((s * 0.0015, -0.0008 * (k - 1.5), -0.019 + 0.0024 * abs(k - 1.5)))
            f = C.sweep("monkey_finger%d.%s" % (k, side), [base, tip], [0.0041, 0.0037], sides=10, samples=6, coll=coll, cap_rings=3)
            ch.felt(f, "finger%d.%s" % (k, side), "hand", **SKIN)
            arm.setdefault(side + "_f", []).append((base, tip))
        tb = pc + Vector((s * -0.001, -0.013, -0.002))
        tt = tb + Vector((s * -0.003, -0.011, -0.011))
        th = C.sweep("monkey_thumb.%s" % side, [tb, tt], [0.0045, 0.0038], sides=10, samples=6, coll=coll, cap_rings=3)
        ch.felt(th, "thumb.%s" % side, "hand", **SKIN)
        arm[side + "_t"] = (tb, tt)

    # ---------------------------------------------------------------- legs and feet
    leg = {}
    for s, side in ((1, "L"), (-1, "R")):
        hip = Vector((s * 0.021, 0.006, 0.078))
        knee = Vector((s * 0.025, 0.0, 0.049))
        ank = Vector((s * 0.028, 0.004, 0.019))
        leg[side] = (hip, knee, ank)
        ch.part(Pt.limb(coll, "monkey_thigh.%s" % side, [hip, knee], [0.0195, 0.0185], ch.color("fur"), "monkey.fur", seed=30 + s, **FUR), "thigh.%s" % side)
        ch.part(Pt.limb(coll, "monkey_shin.%s" % side, [knee, ank], [0.0185, 0.0165], ch.color("fur"), "monkey.fur", seed=32 + s, **FUR), "shin.%s" % side)
        ch.part(Pt.ball(coll, "monkey_knee.%s" % side, knee, 0.0187, ch.color("fur"), "monkey.fur", **FUR), "thigh.%s" % side)
        fc = Vector((s * 0.029, -0.008, 0.0))
        foot = C.meta("monkey_foot%s" % side, [
            {"type": "ELLIPSOID", "co": fc + Vector((0, 0.004, 0.012)), "r": 0.02, "size": (1.0, 1.65, 0.7)},
        ] + [{"co": fc + Vector((dx, -0.034 + abs(dx) * 0.25, 0.0068)), "r": 0.0072} for dx in (-0.015, -0.005, 0.005, 0.015)],
            res=0.001, coll=coll, lumps=0.0004, seed=34 + s)
        for v in foot.data.vertices:
            v.co.z = max(v.co.z, 0.0)
        ch.felt(foot, "foot.%s" % side, "foot", **SKIN)

    # ---------------------------------------------------------------- curly tail
    tail_pts = [(-0.006, 0.03, 0.092), (-0.03, 0.05, 0.07), (-0.065, 0.055, 0.052), (-0.1, 0.05, 0.062), (-0.122, 0.045, 0.095),
                (-0.122, 0.04, 0.132), (-0.104, 0.036, 0.152), (-0.082, 0.034, 0.15), (-0.073, 0.033, 0.135), (-0.079, 0.033, 0.123),
                (-0.09, 0.033, 0.126)]
    tail = C.sweep("monkey_tail", tail_pts, [0.0075, 0.0074, 0.0073, 0.0072, 0.0071, 0.007, 0.0069, 0.0068, 0.0066, 0.0064, 0.006],
                   sides=14, samples=90, coll=coll, cap_rings=3)
    C.lumpify(tail, 0.0005, 50.0, 40)
    ch.felt(tail, "tail", "tail", **FUR)

    # ---------------------------------------------------------------- rig
    rig.bone("root", (0, 0, 0), (0, 0, 0.04))
    rig.bone("torso", (0, 0, 0.078), (0, 0, 0.172), "root")
    rig.bone("head", (0, 0, 0.172), (0, 0, 0.27), "torso", inherit_scale='NONE')
    rig.bone("tail", (-0.006, 0.03, 0.092), (-0.06, 0.055, 0.055), "torso", inherit_scale='NONE')
    for s, side in ((1, "L"), (-1, "R")):
        sh, el, wr = arm[side]
        rig.bone("upper_arm.%s" % side, sh, el, "torso", inherit_scale='NONE')
        rig.bone("forearm.%s" % side, el, wr, "upper_arm.%s" % side)
        rig.bone("hand.%s" % side, wr, wr + Vector((0, -0.002, -0.026)), "forearm.%s" % side)
        for k, (b, t) in enumerate(arm[side + "_f"]):
            rig.bone("finger%d.%s" % (k, side), b, t, "hand.%s" % side)
        tb, tt = arm[side + "_t"]
        rig.bone("thumb.%s" % side, tb, tt, "hand.%s" % side)
        hip, knee, ank = leg[side]
        rig.bone("thigh.%s" % side, hip, knee, "torso", inherit_scale='NONE')
        rig.bone("shin.%s" % side, knee, ank, "thigh.%s" % side)
        rig.bone("foot.%s" % side, ank, Vector((s * 0.03, -0.04, 0.006)), "shin.%s" % side)
    ch.define_eye_bones()
    rig.build()
    ch.attach_all()

    ch.poses["stand"] = {}
    # Кулак — ребро — ладонь: both forearms on the table, the child's right hand works (mirrored later)
    table = {"torso": {"fwd": 6}, "head": {"fwd": 10},
             "upper_arm.L": {"fwd": 30, "out": 6}, "forearm.L": {"fwd": 62, "out": -8}, "hand.L": {"twist": 90, "fwd": -8}}
    work = {"upper_arm.R": {"fwd": 34, "out": 8}, "forearm.R": {"fwd": 60, "out": -10}}
    curl = {"finger%d.R" % k: {"out": -115} for k in range(4)}
    ch.poses["table"] = table
    # fist: palm down (twist +90, as the resting paw), fingers rolled under; edge: little-finger side down,
    # thumb up; palm: flat, palm down. The wrist stays near the forearm line: a big "fwd" bends the paw into the table.
    ch.poses["fist_R"] = dict(work, **{"hand.R": {"twist": 90, "fwd": 10}}, **curl, **{"thumb.R": {"out": -45, "fwd": 20}})
    ch.poses["edge_R"] = dict(work, **{"hand.R": {"twist": 0, "fwd": -8}}, **{"thumb.R": {"out": 35}})
    ch.poses["palm_R"] = dict(work, **{"hand.R": {"twist": 90, "fwd": -10}}, **{"finger%d.R" % k: {"out": 8 * (k - 1.5)} for k in range(4)},
                              **{"thumb.R": {"out": 30}})
    # Ухо — нос (child frame): A = left paw on the nose tip, right paw on the LEFT ear (across the face)
    nose_L = {"upper_arm.L": {"fwd": 70, "out": -26}, "forearm.L": {"fwd": 118, "out": -36}, "hand.L": {"fwd": 18},
              "upper_arm.R": {"fwd": 96, "out": -58}, "forearm.R": {"fwd": 96, "out": -46}, "hand.R": {"out": -20},
              "head": {"fwd": -4}, "torso": {"twist": 4}}
    # IK targets: the paw tip goes to the nose tip / to the opposite ear (child frame: A = left paw on the nose)
    ch.points["nose"] = ("head", tuple(np_ + Vector((0, -0.006, 0.0))))
    ch.points["ear.L"] = ("head", tuple(hs.snap((0.05, -0.012, 0.226))[0] + Vector((0.004, -0.012, 0.0))))
    ch.points["ear.R"] = ("head", tuple(hs.snap((-0.05, -0.012, 0.226))[0] + Vector((-0.004, -0.012, 0.0))))
    nose_L = {"upper_arm.L": {"fwd": 60, "out": 10}, "forearm.L": {"fwd": 80}, "hand.L": {"fwd": 10},
              "upper_arm.R": {"fwd": 80, "out": 25}, "forearm.R": {"fwd": 70}, "hand.R": {"fwd": 15},
              "head": {"fwd": -3}, "torso": {"twist": 4}}
    ch.poses["nose_L"] = nose_L
    ch.poses["nose_L_ik"] = {"hand.L": {"to": "nose", "chain": 3}, "hand.R": {"to": "ear.L", "chain": 3}}
    from lib.rig import mirror_pose as _mp
    ch.poses["nose_R"] = _mp(nose_L)
    ch.poses["nose_R_ik"] = {"hand.R": {"to": "nose", "chain": 3}, "hand.L": {"to": "ear.R", "chain": 3}}
    # Колечко (child frame, right paw raised in front of the shoulder, palm to the viewer):
    # the thumb tip meets each fingertip in turn (IK on the thumb), the touched finger bends towards it
    for side in ("L", "R"):
        for k, (base_, tip_) in enumerate(arm[side + "_f"]):
            ch.points["tip%d.%s" % (k, side)] = ("finger%d.%s" % (k, side), tuple(tip_))
    ring_base = {"upper_arm.R": {"out": 50, "fwd": 24}, "forearm.R": {"fwd": 100}, "hand.R": {"twist": 75, "fwd": -4},
                 "thumb.R": {"out": 25}, "head": {"twist": -10, "out": -4}, "look.L": {"out": -16}, "look.R": {"out": 16}}
    ch.poses["ring_base"] = ring_base
    for k in range(4):
        pose = {"finger%d.R" % k: {"out": -42, "fwd": 16}}
        ch.poses["ring%d" % k] = pose
        ch.poses["ring%d_ik" % k] = {"thumb.R": {"to": "tip%d.R" % k, "chain": 1}}
    ch.poses["switch"] = {"upper_arm.L": {"fwd": 40, "out": -8}, "upper_arm.R": {"fwd": 40, "out": -8},
                          "forearm.L": {"fwd": 60}, "forearm.R": {"fwd": 60}, "head": {"fwd": 3}}
    ch.poses["still"] = {
        "root": {"twist": 20},
        "head": {"twist": 16, "out": -9, "fwd": -10},
        "torso": {"out": -2},
        "upper_arm.L": {"out": 6}, "upper_arm.R": {"out": 8},
        "forearm.L": {"fwd": 6}, "forearm.R": {"fwd": 8},
        "tail": {"out": -4},
        **look(16, 10),
    }
    ch.avatar_radius = 0.075
    for s_ in (hs, ms, vs):
        s_.free()
    return ch
