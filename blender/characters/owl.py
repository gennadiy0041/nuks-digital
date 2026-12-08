"""Сова — egg-shaped owl covered in felt leaf feathers: cream heart-shaped facial disc with a rust rim,
big sleepy eyes with lids, orange hooked beak, cream chest feathers, brown-orange wings, orange feet."""
import math
import random

from mathutils import Matrix, Vector

from lib import core as C
from lib import materials as M
from lib import parts as Pt
from lib import fuzz
from lib.surf import Surface
from characters.common import Character, look

NAME = "owl"
HEIGHT = 0.28
FUR = dict(fuzz_density=900000.0, fuzz_len=0.0013)


def feathers(coll, name, surf, centre, rows, rng, flow=(0.0, 0.0, -1.0), lift=0.5):
    """Rows of leaf feathers laid like shingles on a surface; rows: (el, n, az0, az1, len, width)."""
    objs = []
    for (el, n, az0, az1, ln, wd) in rows:
        for i in range(n):
            t = (i + 0.5) / n
            az = math.radians(az0 + (az1 - az0) * t + rng.uniform(-3, 3))
            e = math.radians(el + rng.uniform(-3, 3))
            d = Vector((math.sin(az) * math.cos(e), -math.cos(az) * math.cos(e), math.sin(e)))
            hit, nrm = surf.ray(centre + d * 0.4, -d)
            if hit is None:
                continue
            fl = Vector(flow)
            fl = (fl - nrm * fl.dot(nrm)).normalized()
            direction = (nrm * lift + fl).normalized()
            L = ln * rng.uniform(0.9, 1.1)
            lf = C.leaf("%s_%d" % (name, len(objs)), L, wd * rng.uniform(0.9, 1.1), 0.004, curl=0.15, cup=0.12, tip=0.9, base=0.5, coll=coll)
            C.apply_matrix(lf, C.orient_matrix(hit - direction * 0.004, direction, up=nrm, roll=rng.uniform(-8, 8)))
            C.set_attr_float(lf, "leafrand", rng.random())
            objs.append(lf)
    return C.join(name, objs, coll)


def build(coll):
    ch = Character(NAME, coll, HEIGHT)
    rig = ch.rig
    rng = random.Random(11)
    face_c = ch.color("face", "owl.face")

    # ---------------------------------------------------------------- body egg + head
    body = C.meta("owl_body", [
        {"type": "ELLIPSOID", "co": (0.0, 0.0, 0.112), "r": 0.06, "size": (1.5, 1.3, 1.7)},
    ], res=0.0016, coll=coll, lumps=0.001, seed=2)
    ch.felt(body, "torso", "chest", palette_key="face", mat="owl.body", **FUR)
    bs = Surface(body)
    head = C.meta("owl_head", [
        {"type": "ELLIPSOID", "co": (0.0, 0.002, 0.198), "r": 0.06, "size": (1.4, 1.2, 1.1)},
    ], res=0.0015, coll=coll, lumps=0.0008, seed=3)
    ch.felt(head, "head", "rim", **FUR)
    hs = Surface(head)
    # heart-shaped facial disc: two cream dishes
    disc_objs = []
    for s in (1, -1):
        dp, dn = hs.ray((s * 0.031, -0.3, 0.2), (0, 1, 0))
        disc = C.blob("owl_disc%d" % s, (0.047, 0.046, 0.01), coll=coll, lumps=0.0006, seed=4 + s)
        facing = (dn * 0.6 + Vector((0, -1, 0)) * 0.4).normalized()
        C.apply_matrix(disc, C.orient_matrix(dp + facing * 0.001, Vector((0, 0, 1)) - facing * facing.z, up=facing))
        disc_objs.append(disc)
    disc = C.join("owl_disc", disc_objs, coll)
    ch.felt(disc, "head", "face", fuzz_density=600000.0, fuzz_len=0.001)
    ds = Surface(disc)
    # rim feathers around the disc
    rim = []
    for k in range(26):
        a = math.radians(-90 + 360 * k / 26)
        for s in (1,):
            pass
        cx = 0.0
        p0 = Vector((math.cos(a) * 0.08, -0.03, 0.2 + math.sin(a) * 0.058))
        hit, nrm = hs.ray(Vector((p0.x, -0.3, p0.z)), (0, 1, 0))
        out = Vector((math.cos(a), 0.0, math.sin(a)))
        lf = C.leaf("owl_rim%d" % k, 0.021, 0.017, 0.004, curl=0.25, cup=0.12, coll=coll)
        d = (out * 0.55 + Vector((0.0, 0.62, 0.0)) - nrm * 0.05).normalized()
        C.apply_matrix(lf, C.orient_matrix(hit - d * 0.008, d, up=nrm))
        C.set_attr_float(lf, "leafrand", rng.random())
        rim.append(lf)
    rim_ob = C.join("owl_rimfeathers", rim, coll)
    M.assign(rim_ob, M.leaf_felt("owl.rimleaf", ch.color("rim", "owl.rim"), vein=0.4))
    ch.part(rim_ob, "head")
    # eyes with sleepy lids and light brow arcs
    for s, side in ((1, "L"), (-1, "R")):
        p, n = ds.ray((s * 0.03, -0.3, 0.204), (0, 1, 0))
        n = (n + Vector((0, -0.4, 0))).normalized()
        info = ch.eye(side, p - n * 0.003, n, 0.024, squash=1.0, iris_frac=0.66, sclera="#f6ead6", sclera_depth=0.5)
        lid = C.blob("owl_lid.%s" % side, (0.0135, 0.0135, 0.0135), coll=coll)
        m = C.orient_matrix(p + n * 0.0005, Vector((0, 0, 1)), up=n)
        for v in lid.data.vertices:
            if v.co.z < -0.002:
                v.co.z = -0.002
        C.apply_matrix(lid, m @ Matrix.Translation((0, 0.0075, -0.0008)) @ Matrix.Rotation(math.radians(-98), 4, 'X'))
        ch.felt(lid, "eye.%s" % side, "lid", palette_key="face", fuzz_density=0.0)
        bpts = [ds.ray((s * x, -0.3, z), (0, 1, 0), lift=0.0016)[0] for x, z in ((0.016, 0.224), (0.031, 0.23), (0.046, 0.225))]
        ch.part(Pt.brow(coll, "owl_brow.%s" % side, bpts, 0.0042, color=ch.color("brow", "owl.brow"), mat="owl_brow"), "head")
    bp, bn = ds.ray((0.0, -0.3, 0.19), (0, 1, 0))
    beak = C.meta("owl_beak", [
        {"type": "ELLIPSOID", "co": bp + Vector((0, 0.0, 0.004)), "r": 0.009, "size": (1.0, 1.1, 1.5)},
        {"co": bp + Vector((0, -0.006, -0.008)), "r": 0.0048},
    ], res=0.0006, coll=coll, seed=8)
    ch.felt(beak, "head", "beak", fuzz_density=200000.0, fuzz_len=0.0008, sheen=0.4)

    # ---------------------------------------------------------------- feathers: chest (cream) and wings (brown)
    chest_rows = [(int(el), n, -58, 58, 0.044, 0.034) for el, n in ((16, 5), (0, 5), (-16, 5), (-32, 4), (-46, 3))]
    chest = feathers(coll, "owl_chest", bs, Vector((0.0, 0.0, 0.112)), chest_rows, rng, flow=(0, 0, -1), lift=0.16)
    M.assign(chest, M.leaf_felt("owl.chestleaf", ch.color("face", "owl.face"), vein=0.35, var=0.06))
    fuzz.add(chest, ch.color("face", "owl.face"), density=250000.0, length=0.0009, seed=12, name="owl_chestleaf")
    ch.part(chest, "torso")
    wings = {}
    for s, side in ((1, "L"), (-1, "R")):
        rows = [(el, n, s * a0, s * a1, ln, wd) for el, n, a0, a1, ln, wd in
                ((32, 4, 50, 140, 0.058, 0.04), (14, 5, 46, 150, 0.072, 0.044), (-4, 5, 48, 150, 0.08, 0.046), (-22, 4, 56, 145, 0.08, 0.044), (-38, 3, 66, 140, 0.066, 0.038))]
        w = feathers(coll, "owl_wing.%s" % side, bs, Vector((0.0, 0.0, 0.112)), rows, rng, flow=(0, 0.25, -1), lift=0.12)
        mat = M.leaf_felt("owl.wingleaf", ch.color("wing", "owl.wing"), vein=0.45)
        M.assign(w, mat)
        ch.part(w, "wing.%s" % side)
        wings[side] = Vector((s * 0.075, 0.0, 0.16))
    # head top feathers
    top_rows = [(50, 7, -75, 75, 0.034, 0.026), (70, 5, -60, 60, 0.032, 0.024), (30, 6, 95, 265, 0.036, 0.026)]
    topf = feathers(coll, "owl_top", hs, Vector((0.0, 0.0, 0.198)), top_rows, rng, flow=(0, 0.6, -0.4), lift=0.04)
    M.assign(topf, M.leaf_felt("owl.rimleaf", ch.color("rim", "owl.rim"), vein=0.4))
    ch.part(topf, "head")

    # ---------------------------------------------------------------- feet with dark talons
    legs = {}
    for s, side in ((1, "L"), (-1, "R")):
        top = Vector((s * 0.03, -0.03, 0.03))
        ank = Vector((s * 0.034, -0.034, 0.008))
        legs[side] = (top, ank)
        leg = C.sweep("owl_leg.%s" % side, [top, ank], [0.0085, 0.0075], sides=12, samples=5, coll=coll)
        ch.felt(leg, "shin.%s" % side, "feet", fuzz_density=400000.0, fuzz_len=0.001)
        toes = []
        for k, ang in enumerate((-30, 0, 30)):
            a = math.radians(ang + s * 5)
            tip = ank + Vector((math.sin(a) * 0.026, -math.cos(a) * 0.026, -0.004))
            toes.append(C.sweep("owl_toe%d.%s" % (k, side), [ank + Vector((0, 0, -0.002)), (ank + tip) / 2 + Vector((0, 0, 0.002)), tip], [0.0058, 0.0055, 0.0045],
                                sides=10, samples=8, coll=coll, cap_rings=3))
            tal = C.blob("owl_talon%d.%s" % (k, side), (0.0032, 0.006, 0.0032), loc=tip + Vector((math.sin(a) * 0.004, -math.cos(a) * 0.004, -0.0015)),
                         rot=(25, 0, math.degrees(-a)), coll=coll)
            M.assign(tal, M.bead("owl_talon", ch.color("talon", "owl.talon"), rough=0.35))
            ch.part(tal, "foot.%s" % side)
        foot = C.join("owl_foot.%s" % side, toes, coll)
        for v in foot.data.vertices:
            v.co.z = max(v.co.z, 0.0)
        ch.felt(foot, "foot.%s" % side, "feet", fuzz_density=400000.0, fuzz_len=0.001)

    # ---------------------------------------------------------------- rig
    rig.bone("root", (0, 0, 0), (0, 0, 0.03))
    rig.bone("torso", (0, 0, 0.03), (0, 0, 0.16), "root")
    rig.bone("head", (0, 0, 0.16), (0, 0, 0.26), "torso", inherit_scale='NONE')
    for s, side in ((1, "L"), (-1, "R")):
        sh = wings[side]
        rig.bone("wing.%s" % side, sh, sh + Vector((s * 0.01, 0.01, -0.1)), "torso", inherit_scale='NONE')
        top, ank = legs[side]
        rig.bone("shin.%s" % side, top, ank, "torso", inherit_scale='NONE')
        rig.bone("foot.%s" % side, ank, ank + Vector((0, -0.03, -0.004)), "shin.%s" % side)
    ch.define_eye_bones()
    rig.build()
    ch.attach_all()

    ch.poses["stand"] = {}
    # IK targets in front of the eyes: the wings cover the eyes («Что изменилось?»)
    for side, (info, parent) in ch.eyes.items():
        ch.points["eyecover." + side] = ("head", tuple(info["center"] + info["normal"] * 0.03 + Vector((0, 0, -0.004))))
    ch.poses["still"] = {
        "root": {"twist": 20},
        "head": {"twist": 14, "out": -10},
        **look(18, 6),
    }
    ch.avatar_radius = 0.085
    # the shared idle/happy/wave/explain frame is wider than the body: a wing held out to the side must fit
    ch.card_width = 1.08
    for s_ in (bs, hs, ds):
        s_.free()
    return ch
