"""Медвежонок — warm brown teddy in felted denim overalls with a chest pocket and wooden buttons."""
import math

from mathutils import Matrix, Vector

from lib import core as C
from lib import fuzz
from lib import materials as M
from lib import parts as Pt
from lib.surf import Surface, cut, inflated_copy, solidify
from characters.common import Character, look

NAME = "bear"
HEIGHT = 0.35
FUR = dict(fuzz_density=1300000.0, fuzz_len=0.0019)
DENIM_FUZZ = dict(density=380000.0, length=0.0014)


def build(coll):
    ch = Character(NAME, coll, HEIGHT)
    rig = ch.rig

    # ---------------------------------------------------------------- head
    head_c = Vector((0.0, 0.0, 0.284))
    head = C.meta("bear_head", [
        {"type": "ELLIPSOID", "co": head_c, "r": 0.05, "size": (1.64, 1.34, 1.18)},
        {"co": (0.05, -0.02, 0.267), "r": 0.039},
        {"co": (-0.05, -0.02, 0.267), "r": 0.039},
        {"co": (0.0, -0.027, 0.254), "r": 0.04},
        {"co": (0.0, 0.006, 0.303), "r": 0.049},
    ], res=0.0016, coll=coll, lumps=0.0012, seed=1)
    ch.felt(head, "head", "fur_head", sheen=0.6, **FUR)
    hs = Surface(head)

    # muzzle (big light oval), nose, mouth
    mz_c = Vector((0.0, -0.056, 0.26))
    muzzle = C.blob("bear_muzzle", (0.042, 0.027, 0.033), loc=mz_c,
                    shape=lambda p: Vector((p.x * (1.0 + 0.06 * p.z), p.y, p.z)), coll=coll, lumps=0.0007, lump_scale=40, seed=2)
    ch.felt(muzzle, "head", "muzzle", fuzz_density=450000.0, fuzz_len=0.0014, sheen=0.45, bump=0.28)
    ms = Surface(muzzle)
    nose_p, nose_n = ms.ray((0.0, -0.2, 0.281), (0, 1, 0))
    nose = C.blob("bear_nose", (0.0175, 0.0105, 0.011), loc=nose_p + Vector((0, 0.002, 0)),
                  shape=lambda p: Vector((p.x * (1.0 + 0.3 * p.z), p.y, p.z)), coll=coll)
    ch.felt(nose, "head", "nose", fuzz_density=0.0, rough=0.5, sheen=0.25, coat=0.2, bump=0.12, var=0.03)
    mouth_pts = ms.path([(-0.026, -0.074, 0.2585), (-0.014, -0.081, 0.2495), (0.0, -0.083, 0.2485),
                         (0.014, -0.081, 0.2495), (0.026, -0.074, 0.2585)], lift=0.0004)
    philtrum = ms.path([(0.0, -0.083, 0.2705), (0.0, -0.084, 0.259), (0.0, -0.083, 0.2487)], lift=0.0004)
    ch.part(Pt.mouth(coll, "bear_mouth", mouth_pts, thick=0.0012), "head")
    ch.part(Pt.mouth(coll, "bear_philtrum", philtrum, thick=0.0011), "head")

    # eyes and friendly arched brows
    for s, side in ((1, "L"), (-1, "R")):
        p, n = hs.ray((s * 0.03, -0.12, 0.29), (0, 1, 0))
        n = (n + Vector((0, -0.8, 0))).normalized()
        ch.eye(side, p - n * 0.0022, n, 0.0178, squash=1.12, iris_frac=0.93, gaze=(0.0, 0.0), sclera="#f1e4cf",
               sclera_depth=0.42)
        bpts = hs.path([(s * 0.014, -0.07, 0.3205), (s * 0.028, -0.07, 0.3205), (s * 0.044, -0.06, 0.3105)], lift=0.0016)
        ch.part(Pt.brow(coll, "bear_brow.%s" % side, bpts, 0.0052, color=ch.color("brow", "bear.brow")), "head")
        # ears: round felt discs with a slightly darker inner cup
        ep, en = hs.snap((s * 0.06, 0.008, 0.333))
        face = (en * 0.3 + Vector((0, -1, 0)) * 0.7).normalized()
        upd = (Vector((s * 0.35, 0, 1)) - face * Vector((s * 0.35, 0, 1)).dot(face)).normalized()
        m = C.orient_matrix(ep + en * 0.006, upd, up=face)
        ear = C.blob("bear_ear.%s" % side, (0.026, 0.026, 0.012), subdiv=4, coll=coll, lumps=0.0006, seed=3 + s)
        C.apply_matrix(ear, m)
        ch.felt(ear, "head", "ear", palette_key="fur_head", **FUR)
        inner = C.blob("bear_ear_in.%s" % side, (0.0165, 0.0165, 0.0045), subdiv=3, coll=coll)
        C.apply_matrix(inner, m @ Matrix.Translation((0.0, -0.002, 0.0095)))
        ch.felt(inner, "head", "ear_inner", fuzz_density=300000.0, fuzz_len=0.0015, sheen=0.4)
    # hair tuft
    for i, (ang, ln) in enumerate(((-30, 0.018), (-4, 0.023), (24, 0.017))):
        a = math.radians(ang)
        tp, tn = hs.snap((math.sin(a) * 0.014, -0.006, 0.356))
        t = C.leaf("bear_tuft%d" % i, ln, 0.0072, 0.0038, curl=0.4, coll=coll)
        C.apply_matrix(t, C.orient_matrix(tp - tn * 0.004, Vector((math.sin(a) * 0.7, 0.3, 1.0)), up=(0, -1, 0)))
        ch.felt(t, "head", "tuft", palette_key="fur_head", fuzz_density=500000.0, fuzz_len=0.002)

    # ---------------------------------------------------------------- body and overalls
    body = C.meta("bear_body", [
        {"type": "ELLIPSOID", "co": (0.0, 0.004, 0.134), "r": 0.06, "size": (1.66, 1.4, 1.42)},
        {"type": "ELLIPSOID", "co": (0.0, 0.006, 0.196), "r": 0.05, "size": (1.56, 1.32, 1.05)},
        {"co": (0.0, 0.006, 0.228), "r": 0.042},
    ], res=0.0018, coll=coll, lumps=0.0014, seed=5)
    ch.felt(body, "torso", "fur", **FUR)
    shell = inflated_copy(body, "bear_overalls", 0.0035, coll)
    bib_top, waist, bib_w = 0.188, 0.152, 0.066
    cut(shell, [((0, 0, waist), (0, 0, 1)), ((0, 0, bib_top), (0, 0, 1)), ((bib_w, 0, 0), (1, 0, 0)), ((-bib_w, 0, 0), (1, 0, 0))],
        keep=lambda c: c.z < waist or (c.z < bib_top and abs(c.x) < bib_w and c.y < -0.02))
    ss = Surface(shell)            # outer surface, before giving the cloth thickness
    solidify(shell, 0.0028)
    denim_col = ch.color("pocket", "bear.denim")
    denim = M.denim("bear.denim", denim_col)
    M.assign(shell, denim)
    fuzz.add(shell, denim_col, seed=7, name="bear_denim", **DENIM_FUZZ)
    ch.part(shell, "torso")
    bs = Surface(body)

    stitch_col = "#d8ad73"
    nfn = ss.normal_fn()
    for s, side in ((1, "L"), (-1, "R")):
        front = ss.snap((s * 0.05, -0.1, bib_top - 0.004))[0]
        pts = [front, Vector((s * 0.056, -0.06, 0.218)), Vector((s * 0.058, -0.004, 0.24)), Vector((s * 0.055, 0.055, 0.218)),
               Vector((s * 0.046, 0.09, waist - 0.004))]
        pts = [front] + [bs.snap(q, lift=0.0042)[0] for q in pts[1:]]
        strap = C.sweep("bear_strap.%s" % side, pts, 0.002, sides=10, samples=40, flat=5.0, coll=coll, up=(0, -1, 0), caps=True, cap_rings=2)
        M.assign(strap, denim)
        ch.part(strap, "torso")
        bp, bn = ss.snap((s * 0.05, -0.1, bib_top - 0.008))
        btn, holes = Pt.button(coll, "bear_button.%s" % side, bp + bn * 0.0055, bn, 0.0098, color=ch.color("button", "bear.button"))
        ch.part(btn, "torso")
        for h in holes:
            ch.part(h, "torso")
    # pocket: raised patch with a pointed bottom, conformed to the belly, with stitching
    pc, pn = ss.ray((0.0, -0.3, 0.134), (0, 1, 0))
    pocket = C.blob("bear_pocket", (0.042, 0.03, 0.0028), subdiv=5, coll=coll, shape=C.superellipsoid_shape(0.25))
    for v in pocket.data.vertices:
        if v.co.y < 0:
            k = max(0.0, 1.0 - abs(v.co.x) / 0.042)
            v.co.y -= 0.012 * k * (-v.co.y / 0.03)
    pm = C.orient_matrix(pc, Vector((0, 0, 1)), up=pn)
    pmi = pm.inverted()
    for v in pocket.data.vertices:
        flat_p = pm @ Vector((v.co.x, v.co.y, 0.0))
        sp, sn = ss.snap(flat_p)
        v.co = pmi @ (sp + sn * (0.0042 + v.co.z))
    pocket.data.update()
    C.apply_matrix(pocket, pm)
    M.assign(pocket, denim)
    ch.part(pocket, "torso")
    st = []
    pr = [(-0.036, 0.026), (-0.037, -0.017), (0.0, -0.039), (0.037, -0.017), (0.036, 0.026)]
    st.append(Pt.stitches(coll, "bear_st_pocket", ss.path([pm @ Vector((x, z, 0)) for x, z in pr], lift=0.0073), nfn, color=stitch_col))
    st.append(Pt.stitches(coll, "bear_st_pocket_top", ss.path([pm @ Vector((x, 0.022, 0)) for x in (-0.035, 0.0, 0.035)], lift=0.0073), nfn, color=stitch_col))
    st.append(Pt.stitches(coll, "bear_st_bib", ss.path([(-0.058, -0.1, bib_top - 0.005), (0.0, -0.1, bib_top - 0.005), (0.058, -0.1, bib_top - 0.005)], lift=0.0026), nfn, color=stitch_col))
    st.append(Pt.stitches(coll, "bear_st_fly", ss.path([(0.0, -0.1, 0.088), (0.0, -0.1, 0.07), (0.0, -0.07, 0.05)], lift=0.0026), nfn, color=stitch_col))
    for s in (1, -1):
        st.append(Pt.stitches(coll, "bear_st_side%d" % s, ss.path([(s * 0.062, -0.08, bib_top - 0.004), (s * 0.064, -0.07, 0.168), (s * 0.075, -0.06, waist)], lift=0.0026), nfn, color=stitch_col))
    for o in st:
        ch.part(o, "torso")

    # ---------------------------------------------------------------- arms (hug the round belly)
    arm_pts = {}
    for s, side in ((1, "L"), (-1, "R")):
        sh = Vector((s * 0.082, 0.008, 0.21))
        el = Vector((s * 0.106, 0.0, 0.16))
        wr = Vector((s * 0.104, -0.016, 0.116))
        arm_pts[side] = (sh, el, wr)
        ua = Pt.limb(coll, "bear_upperarm.%s" % side, [sh, (sh + el) / 2 + Vector((s * 0.006, 0, 0)), el], [0.03, 0.029, 0.028],
                     ch.color("fur"), "bear.fur", lumps=0.0008, seed=50 + s, **FUR)
        ch.part(ua, "upper_arm.%s" % side)
        fa = Pt.limb(coll, "bear_forearm.%s" % side, [el, (el + wr) / 2 + Vector((s * 0.003, 0, 0)), wr], [0.028, 0.029, 0.03],
                     ch.color("fur"), "bear.fur", lumps=0.0008, seed=52 + s, **FUR)
        ch.part(fa, "forearm.%s" % side)
        ch.part(Pt.ball(coll, "bear_shoulder.%s" % side, sh, 0.031, ch.color("fur"), "bear.fur", **FUR), "torso")
        ch.part(Pt.ball(coll, "bear_elbow.%s" % side, el, 0.028, ch.color("fur"), "bear.fur", **FUR), "upper_arm.%s" % side)
        hc = wr + Vector((s * -0.002, -0.006, -0.026))
        hand = C.meta("bear_hand%s" % side, [
            {"type": "ELLIPSOID", "co": hc, "r": 0.03, "size": (0.95, 1.0, 1.18)},
            {"co": hc + Vector((s * -0.013, -0.013, -0.024)), "r": 0.012},
            {"co": hc + Vector((0.0, -0.017, -0.027)), "r": 0.0125},
            {"co": hc + Vector((s * 0.013, -0.013, -0.024)), "r": 0.012},
        ], res=0.0012, coll=coll, lumps=0.0006, seed=11 + s)
        ch.felt(hand, "hand.%s" % side, "fur", **FUR)

    # ---------------------------------------------------------------- legs (short wide trousers) and feet
    leg_pts = {}
    for s, side in ((1, "L"), (-1, "R")):
        hip = Vector((s * 0.05, 0.0, 0.098))
        knee = Vector((s * 0.052, -0.004, 0.068))
        ank = Vector((s * 0.053, -0.002, 0.036))
        leg_pts[side] = (hip, knee, ank)
        th = C.sweep("bear_thigh.%s" % side, [hip, knee], [0.047, 0.046], sides=22, samples=8, coll=coll, cap_rings=5)
        M.assign(th, denim)
        fuzz.add(th, denim_col, seed=20 + s, name="bear_denim", **DENIM_FUZZ)
        ch.part(th, "thigh.%s" % side)
        sn = C.sweep("bear_shin.%s" % side, [knee, ank + Vector((0, 0, 0.006))], [0.046, 0.047], sides=22, samples=8, coll=coll, cap_rings=5)
        M.assign(sn, denim)
        fuzz.add(sn, denim_col, seed=22 + s, name="bear_denim", **DENIM_FUZZ)
        ch.part(sn, "shin.%s" % side)
        cuff = C.sweep("bear_cuff.%s" % side, [ank + Vector((0, 0, 0.012)), ank - Vector((0, 0, 0.004))], [0.052, 0.052],
                       sides=26, samples=6, coll=coll, cap_rings=4)
        C.lumpify(cuff, 0.0009, 60.0, 30 + s)
        M.assign(cuff, denim)
        fuzz.add(cuff, denim_col, seed=24 + s, name="bear_denim", **DENIM_FUZZ)
        ch.part(cuff, "shin.%s" % side)
        ring = [ank + Vector((math.sin(a) * 0.0535, -math.cos(a) * 0.0535, 0.0085)) for a in [math.radians(x) for x in range(-120, 121, 15)]]
        ch.part(Pt.stitches(coll, "bear_st_cuff.%s" % side, ring, lambda p, a=ank: (p - Vector((a.x, a.y, p.z))).normalized(),
                            color=stitch_col), "shin.%s" % side)
        kb = C.blob("bear_knee.%s" % side, (0.045, 0.045, 0.045), loc=knee, coll=coll)
        M.assign(kb, denim)
        ch.part(kb, "thigh.%s" % side)
        fc = Vector((s * 0.054, -0.016, 0.0))
        foot = C.meta("bear_foot%s" % side, [
            {"type": "ELLIPSOID", "co": fc + Vector((0, 0, 0.019)), "r": 0.03, "size": (1.45, 1.8, 0.9)},
            {"co": fc + Vector((-0.025, -0.046, 0.015)), "r": 0.014},
            {"co": fc + Vector((0.0, -0.052, 0.0155)), "r": 0.0145},
            {"co": fc + Vector((0.025, -0.046, 0.015)), "r": 0.014},
        ], res=0.0013, coll=coll, lumps=0.0007, seed=40 + s)
        for v in foot.data.vertices:
            if v.co.z < 0.0:
                v.co.z = 0.0
        ch.felt(foot, "foot.%s" % side, "fur", **FUR)

    # ---------------------------------------------------------------- rig
    rig.bone("root", (0, 0, 0), (0, 0, 0.05))
    rig.bone("torso", (0, 0, 0.1), (0, 0, 0.232), "root")
    rig.bone("head", (0, 0, 0.232), (0, 0, 0.33), "torso", inherit_scale='NONE')
    for s, side in ((1, "L"), (-1, "R")):
        sh, el, wr = arm_pts[side]
        rig.bone("upper_arm.%s" % side, sh, el, "torso", inherit_scale='NONE')
        rig.bone("forearm.%s" % side, el, wr, "upper_arm.%s" % side)
        rig.bone("hand.%s" % side, wr, wr + Vector((0.0, -0.006, -0.045)), "forearm.%s" % side)
        hip, knee, ank = leg_pts[side]
        rig.bone("thigh.%s" % side, hip, knee, "torso", inherit_scale='NONE')
        rig.bone("shin.%s" % side, knee, ank, "thigh.%s" % side)
        rig.bone("foot.%s" % side, ank, Vector((s * 0.055, -0.065, 0.012)), "shin.%s" % side)
    ch.define_eye_bones()
    rig.build()
    ch.attach_all()

    # ---------------------------------------------------------------- poses
    ch.poses["stand"] = {}
    # hands on hips (Цапля): elbows out, paws on the sides of the belly
    hips = {}
    for side in ("L", "R"):
        hips["upper_arm." + side] = {"out": 38, "fwd": -6}
        hips["forearm." + side] = {"out": -62, "fwd": 14}
        hips["hand." + side] = {"out": -18}
    ch.poses["hips"] = hips
    # catch / throw a ball (Лови — бросай)
    ch.poses["catch_ready"] = {"upper_arm.L": {"fwd": 32, "out": 10}, "upper_arm.R": {"fwd": 32, "out": 10},
                               "forearm.L": {"fwd": 40, "out": -8}, "forearm.R": {"fwd": 40, "out": -8}}
    ch.poses["catch"] = {"upper_arm.L": {"fwd": 54, "out": -6}, "upper_arm.R": {"fwd": 54, "out": -6},
                         "forearm.L": {"fwd": 52, "out": -14}, "forearm.R": {"fwd": 52, "out": -14},
                         "torso": {"fwd": 4}, "head": {"fwd": 6}}
    ch.poses["swing"] = {"upper_arm.L": {"fwd": 2, "out": 0}, "upper_arm.R": {"fwd": 2, "out": 0},
                         "forearm.L": {"fwd": 22, "out": -12}, "forearm.R": {"fwd": 22, "out": -12},
                         "torso": {"fwd": 10}, "root": {"loc_h": [0, 0, -0.01]}}
    ch.poses["throw"] = {"upper_arm.L": {"fwd": 82, "out": -2}, "upper_arm.R": {"fwd": 82, "out": -2},
                         "forearm.L": {"fwd": 12, "out": -8}, "forearm.R": {"fwd": 12, "out": -8},
                         "torso": {"fwd": -4}, "head": {"fwd": -6}}
    # «несъедобное»: paws hidden behind the back, head shakes «нет»
    hide = {"upper_arm.L": {"fwd": -38, "out": 16}, "upper_arm.R": {"fwd": -38, "out": 16},
            "forearm.L": {"fwd": 34, "out": -24}, "forearm.R": {"fwd": 34, "out": -24}, "torso": {"fwd": -3}}
    ch.poses["hide"] = hide
    ch.poses["hide_l"] = dict(hide, head={"twist": 16, "fwd": -3})
    ch.poses["hide_r"] = dict(hide, head={"twist": -16, "fwd": -3})
    # ready to march: elbows bent, paws in front
    ch.poses["march"] = {"upper_arm.L": {"out": 10, "fwd": 8}, "upper_arm.R": {"out": 10, "fwd": 8},
                         "forearm.L": {"fwd": 48, "out": -6}, "forearm.R": {"fwd": 48, "out": -6}}
    ch.poses["still"] = {
        "root": {"twist": 24},
        "torso": {"out": -1.5},
        "head": {"twist": 10, "out": -6, "fwd": -5},
        "upper_arm.L": {"out": 3}, "upper_arm.R": {"out": 4, "fwd": 3},
        **look(18, 10),
    }
    ch.avatar_radius = 0.09
    for s_ in (hs, ms, ss, bs):
        s_.free()
    return ch
