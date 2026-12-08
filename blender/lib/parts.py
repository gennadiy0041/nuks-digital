"""Reusable felt-toy details: bead eyes with highlights, brows, mouth, limbs, joint balls, buttons, stitching."""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

from . import fuzz
from . import materials as M
from .core import blob, catmull, obj_from_bm, rot_matrix, sweep


class Ellipsoid:
    """Analytic stand-in for a felt part, used to place details on its surface."""

    def __init__(self, center, radii, rot=(0, 0, 0)):
        self.c = Vector(center)
        self.r = Vector(radii)
        self.R = rot_matrix(rot)

    def point(self, az, el, lift=0.0):
        """az: degrees around Z from the front (-Y) towards the character's left (+X); el: degrees up."""
        a = math.radians(az)
        e = math.radians(el)
        u = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
        p = Vector((u.x * self.r.x, u.y * self.r.y, u.z * self.r.z))
        n = Vector((p.x / self.r.x ** 2, p.y / self.r.y ** 2, p.z / self.r.z ** 2)).normalized()
        p = self.R @ p
        n = self.R @ n
        return self.c + p + n * lift, n


def felt_part(ob, color, mat_name, fuzz_density=420000.0, fuzz_len=0.0028, seed=0, **felt_kw):
    M.assign(ob, M.felt(mat_name, color, **felt_kw))
    if fuzz_density > 0:
        fuzz.add(ob, color, density=fuzz_density, length=fuzz_len, seed=seed, name=mat_name, regions=felt_kw.get("regions"))
    return ob


def eye(coll, name, center, normal, size, iris_color="#1d1410", sclera="#f4ead8", gaze=(0.0, 0.0),
        iris_frac=0.62, sclera_depth=0.45, highlight_dir=(-0.55, 0.55), squash=1.0, sclera_on=True):
    """Felt eye: cream sclera disc + glossy dark bead iris + two painted highlights.
    gaze: (-1..1 horizontal towards character's left, -1..1 up) shift of the iris on the sclera.
    Returns dict(sclera, iris, highlights, pivot, up_dir)."""
    n = Vector(normal).normalized()
    up = Vector((0, 0, 1))
    side = up.cross(n).normalized()          # character's left when n faces -Y
    if side.length < 1e-6:
        side = Vector((1, 0, 0))
    upv = n.cross(side).normalized()
    out = {}
    w = size
    h = size * squash
    depth = size * sclera_depth
    if sclera_on:
        m = Matrix((side, upv, n)).transposed().to_4x4()
        scl = blob(name + "_sclera", (w * 0.5, h * 0.5, depth * 0.5), subdiv=4, coll=coll)
        scl.data.transform(m)
        scl.data.transform(Matrix.Translation(Vector(center)))
        scl.data.update()
        M.assign(scl, M.felt("sclera", sclera, rough=0.85, sheen=0.35, bump=0.15, var=0.02, fibre=0.4))
        out["sclera"] = scl
    # iris bead sits on the sclera front, shifted by the gaze
    ir = min(w, h) * 0.5 * iris_frac
    gx, gy = gaze
    front = Vector(center) + n * (depth * 0.5 * 0.55)
    pos = front + side * (gx * (w * 0.5 - ir * 0.75)) + upv * (gy * (h * 0.5 - ir * 0.75))
    iris = blob(name + "_iris", (ir, ir, ir * 0.62), subdiv=4)
    m = Matrix((side, upv, n)).transposed().to_4x4()
    iris.data.transform(m)
    iris.data.transform(Matrix.Translation(pos))
    _move(iris, coll)
    M.assign(iris, M.bead("eye_bead", iris_color))
    out["iris"] = iris
    hl = []
    hx, hy = highlight_dir
    for k, (fx, fy, r) in enumerate(((hx, hy, 0.30), (hx * -0.3 + 0.35, -0.45, 0.14))):
        hp = pos + side * (fx * ir * 0.55) + upv * (fy * ir * 0.55) + n * (ir * 0.62 * 0.92)
        hb = blob(name + "_hl%d" % k, (ir * r, ir * r * 0.85, ir * r * 0.35), subdiv=2)
        hb.data.transform(m)
        hb.data.transform(Matrix.Translation(hp))
        _move(hb, coll)
        M.assign(hb, M.highlight())
        hl.append(hb)
    out["highlights"] = hl
    out["center"] = Vector(center)
    out["normal"] = n
    out["up"] = upv
    out["side"] = side
    return out


def _move(ob, coll):
    for c in list(ob.users_collection):
        c.objects.unlink(ob)
    coll.objects.link(ob)
    return ob


def brow(coll, name, pts, thick, color="#4a2f22", flat=0.55, mat="brow"):
    ob = sweep(name, pts, lambda t: thick * (0.45 + 0.55 * math.sin(math.pi * (0.12 + 0.76 * t))), sides=10,
               samples=20, flat=flat, coll=coll)
    M.assign(ob, M.felt(mat, color, rough=0.9, sheen=0.4, bump=0.2, var=0.04))
    return ob


def mouth(coll, name, pts, thick=0.0012, color="#3b2418"):
    ob = sweep(name, pts, lambda t: thick * (0.55 + 0.45 * math.sin(math.pi * t)), sides=8, samples=24, coll=coll)
    M.assign(ob, M.felt("mouth", color, rough=0.9, sheen=0.2, bump=0.05, var=0.02, fibre=0.2))
    return ob


def limb(coll, name, pts, radii, color, mat_name, sides=18, samples=18, fuzz_density=420000.0, seed=0,
         lumps=0.0, **felt_kw):
    ob = sweep(name, pts, radii, sides=sides, samples=samples, coll=coll, cap_rings=5)
    if lumps:
        from .core import lumpify
        lumpify(ob, lumps, 40.0, seed)
    return felt_part(ob, color, mat_name, fuzz_density=fuzz_density, seed=seed, **felt_kw)


def ball(coll, name, center, r, color, mat_name, fuzz_density=420000.0, seed=0, radii=None, **felt_kw):
    ob = blob(name, radii or (r, r, r), loc=center, subdiv=4, coll=coll)
    return felt_part(ob, color, mat_name, fuzz_density=fuzz_density, seed=seed, **felt_kw)


def button(coll, name, center, normal, radius, color="#c8904c", holes=2, thick=None):
    """Wooden button: rounded disc with two/four holes."""
    n = Vector(normal).normalized()
    t = thick or radius * 0.42
    bm = bmesh.new()
    seg = 28
    rings = []
    profile = [(0.0, -0.5), (0.86, -0.5), (0.97, -0.42), (1.0, -0.2), (1.0, 0.2), (0.96, 0.42), (0.84, 0.5), (0.55, 0.42), (0.0, 0.36)]
    for (rr, zz) in profile:
        ring = []
        for s in range(seg):
            a = 2 * math.pi * s / seg
            ring.append(bm.verts.new((math.cos(a) * rr * radius, math.sin(a) * rr * radius, zz * t)))
        rings.append(ring)
    for j in range(len(rings) - 1):
        for s in range(seg):
            s1 = (s + 1) % seg
            bm.faces.new((rings[j][s], rings[j][s1], rings[j + 1][s1], rings[j + 1][s]))
    for ring, flip in ((rings[0], True), (rings[-1], False)):
        c = bm.verts.new(sum((v.co for v in ring), Vector()) / len(ring))
        for s in range(seg):
            s1 = (s + 1) % seg
            bm.faces.new((ring[s1], ring[s], c) if flip else (ring[s], ring[s1], c))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bm(name, bm, coll)
    up = Vector((0, 0, 1))
    x = up.cross(n)
    if x.length < 1e-6:
        x = Vector((1, 0, 0))
    x.normalize()
    y = n.cross(x).normalized()
    m = Matrix.Translation(Vector(center)) @ Matrix((x, y, n)).transposed().to_4x4()
    ob.data.transform(m)
    ob.data.update()
    M.assign(ob, M.wood("wood", color))
    # holes: small dark dimples
    hole_mat = M.flat("button_hole", "#3a2412", rough=0.8)
    offs = [(-0.28, 0.0), (0.28, 0.0)] if holes == 2 else [(-0.25, -0.25), (0.25, -0.25), (-0.25, 0.25), (0.25, 0.25)]
    hs = []
    for i, (ox, oy) in enumerate(offs):
        hp = Vector(center) + x * (ox * radius) + y * (oy * radius) + n * (t * 0.36)
        h = blob(name + "_hole%d" % i, (radius * 0.12, radius * 0.12, radius * 0.05), subdiv=2)
        h.data.transform(Matrix.Translation(hp) @ Matrix((x, y, n)).transposed().to_4x4())
        _move(h, coll)
        M.assign(h, hole_mat)
        hs.append(h)
    return ob, hs


def stitches(coll, name, pts, normal_fn, dash=0.0045, gap=0.003, r=0.0007, color="#d6a46a", lift=0.0006):
    """Running stitch along a path (points already on the surface). normal_fn(p)->Vector."""
    path = catmull(pts, 200)
    length = sum((path[i + 1] - path[i]).length for i in range(len(path) - 1))
    bm = bmesh.new()
    acc = 0.0
    i = 0
    on = True
    seg_start = path[0]
    cum = [0.0]
    for k in range(1, len(path)):
        cum.append(cum[-1] + (path[k] - path[k - 1]).length)

    def at(dist):
        j = 0
        while j < len(cum) - 2 and cum[j + 1] < dist:
            j += 1
        span = cum[j + 1] - cum[j] or 1e-9
        f = (dist - cum[j]) / span
        return path[j].lerp(path[j + 1], f)

    d = gap * 0.5
    while d + dash < length:
        a = at(d)
        b = at(d + dash)
        mid = (a + b) * 0.5
        n = normal_fn(mid).normalized()
        axis = (b - a).normalized()
        side = n.cross(axis).normalized()
        m = Matrix.Translation(mid + n * lift) @ Matrix((side, axis, n)).transposed().to_4x4()
        tmp = bmesh.new()
        bmesh.ops.create_icosphere(tmp, subdivisions=1, radius=1.0)
        for v in tmp.verts:
            v.co = m @ Vector((v.co.x * r, v.co.y * dash * 0.5, v.co.z * r * 0.6))
        me = bpy.data.meshes.new("tmp")
        tmp.to_mesh(me)
        tmp.free()
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
        d += dash + gap
    ob = obj_from_bm(name, bm, coll)
    M.assign(ob, M.stitch_mat("stitch", color))
    return ob
