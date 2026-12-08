"""Scene helpers and procedural mesh primitives.

Units: 1 Blender unit = 1 m, 1 px of the reference sheet ~ 1 mm (the bear is ~0.345 m tall),
so the toys have a realistic size and hair/subsurface/light values stay physically plausible.
Characters face -Y (towards the camera), their left side (.L) is +X — the Blender convention.
"""
import math
import random

import bmesh
import bpy
from mathutils import Euler, Matrix, Quaternion, Vector, noise

# Metaball visible radius / influence radius for stiffness 2.0 and threshold 0.6 (measured: 0.0285 / 0.05).
META_K = 0.5745


# ----------------------------------------------------------------------------- colours

def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def lin(h, mul=1.0):
    """Hex sRGB -> linear RGBA tuple (what Blender colour sockets expect)."""
    r, g, b = (min(1.0, srgb_to_lin(c) * mul) for c in hex_rgb(h))
    return (r, g, b, 1.0)


def lin_mix(a, b, t):
    return tuple(a[i] * (1 - t) + b[i] * t for i in range(3)) + (1.0,)


def lin_scale(c, k):
    return tuple(min(1.0, c[i] * k) for i in range(3)) + (1.0,)


# ----------------------------------------------------------------------------- scene

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = 'METRIC'
    sc.unit_settings.scale_length = 1.0
    return sc


def collection(name, parent=None):
    coll = bpy.data.collections.get(name)
    if coll is None:
        coll = bpy.data.collections.new(name)
        (parent or bpy.context.scene.collection).children.link(coll)
    return coll


def link(obj, coll=None):
    (coll or bpy.context.scene.collection).objects.link(obj)
    return obj


def set_smooth(me, smooth=True):
    n = len(me.polygons)
    if n:
        me.polygons.foreach_set("use_smooth", [smooth] * n)
    me.update()


def obj_from_bm(name, bm, coll=None, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    set_smooth(me, smooth)
    ob = bpy.data.objects.new(name, me)
    return link(ob, coll)


def obj_from_mesh(name, me, coll=None, smooth=True):
    set_smooth(me, smooth)
    ob = bpy.data.objects.new(name, me)
    return link(ob, coll)


def rot_matrix(rot_deg):
    return Euler([math.radians(a) for a in rot_deg], 'XYZ').to_matrix()


def transform_mesh(me, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    m = Matrix.Translation(Vector(loc)) @ rot_matrix(rot).to_4x4() @ Matrix.Diagonal(Vector(scale + (1,) if len(scale) == 3 else scale))
    me.transform(m)
    me.update()


def join(name, objs, coll=None):
    """Join meshes into one new object (world space baked)."""
    bm = bmesh.new()
    for ob in objs:
        me = ob.data.copy()
        me.transform(ob.matrix_world)
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    for ob in objs:
        old = ob.data
        bpy.data.objects.remove(ob)
        if old.users == 0:
            bpy.data.meshes.remove(old)
    return obj_from_bm(name, bm, coll)


# ----------------------------------------------------------------------------- displacement

def lumpify(ob, amp, scale=18.0, seed=0, axis_scale=(1, 1, 1)):
    """Low-frequency 'hand-felted' irregularity along the normals (amp in metres)."""
    if amp <= 0:
        return
    me = ob.data
    off = Vector((seed * 7.31, seed * 3.17, seed * 5.53))
    for v in me.vertices:
        p = Vector((v.co.x * axis_scale[0], v.co.y * axis_scale[1], v.co.z * axis_scale[2])) * scale + off
        n = noise.noise(p, noise_basis='PERLIN_ORIGINAL')
        n2 = noise.noise(p * 2.3 + off, noise_basis='PERLIN_ORIGINAL') * 0.35
        v.co += v.normal * (amp * (n + n2))
    me.update()


def smooth_mesh(ob, iterations=2, factor=0.5):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for _ in range(iterations):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=factor, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()


# ----------------------------------------------------------------------------- primitives

def meta(name, elems, res=0.0015, coll=None, smooth=1, lumps=0.0, lump_scale=18.0, seed=0):
    """Implicit 'felt' part from metaball elements. Each element: dict(
    type BALL|ELLIPSOID|CAPSULE, co, r (visible radius, m), size (ELLIPSOID scale / CAPSULE half-length), rot (deg), neg)."""
    mb = bpy.data.metaballs.new(name + "_mb")
    mb.resolution = res
    mb.render_resolution = res
    mb.threshold = 0.6
    for e in elems:
        el = mb.elements.new(type=e.get("type", "BALL"))
        el.co = Vector(e["co"])
        el.radius = e["r"] / META_K
        el.stiffness = e.get("stiff", 2.0)
        if "size" in e:
            s = e["size"]
            if isinstance(s, (int, float)):
                el.size_x = s
            else:
                el.size_x, el.size_y, el.size_z = s
        if "rot" in e:
            el.rotation = rot_matrix(e["rot"]).to_quaternion()
        if e.get("neg"):
            el.use_negative = True
    tmp_name = "TMPMETA" + name.replace(".", "").replace("_", "")
    tmp = bpy.data.objects.new(tmp_name, mb)
    bpy.context.scene.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp)
    bpy.data.metaballs.remove(mb)
    me.name = name
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=res * 0.05)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = obj_from_mesh(name, me, coll)
    if smooth:
        smooth_mesh(ob, iterations=smooth, factor=0.5)
    if lumps:
        lumpify(ob, lumps, lump_scale, seed)
    return ob


def superellipsoid_shape(e):
    """Map unit-sphere point to a rounded box (e<1 boxier, e=1 sphere)."""
    def f(p):
        q = 2.0 / e
        s = (abs(p.x) ** q + abs(p.y) ** q + abs(p.z) ** q) ** (-e / 2.0)
        return p * s
    return f


def blob(name, radii, loc=(0, 0, 0), rot=(0, 0, 0), subdiv=4, shape=None, coll=None, lumps=0.0, lump_scale=18.0, seed=0):
    """Ellipsoid-like part from an icosphere: radii in metres, optional shape(p_unit)->p_unit deform."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    for v in bm.verts:
        p = v.co.normalized()
        if shape:
            p = shape(p)
        v.co = Vector((p.x * radii[0], p.y * radii[1], p.z * radii[2]))
    m = Matrix.Translation(Vector(loc)) @ rot_matrix(rot).to_4x4()
    bm.transform(m)
    ob = obj_from_bm(name, bm, coll)
    if lumps:
        lumpify(ob, lumps, lump_scale, seed)
    return ob


def catmull(pts, n):
    """Resample a polyline with a centripetal-ish Catmull-Rom spline into n points."""
    P = [Vector(p) for p in pts]
    if len(P) == 2:
        return [P[0].lerp(P[1], i / (n - 1)) for i in range(n)]
    ext = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    seg_len = [(P[i + 1] - P[i]).length for i in range(len(P) - 1)]
    total = sum(seg_len)
    out = []
    for k in range(n):
        d = total * k / (n - 1)
        i = 0
        while i < len(seg_len) - 1 and d > seg_len[i]:
            d -= seg_len[i]
            i += 1
        t = 0.0 if seg_len[i] == 0 else min(1.0, d / seg_len[i])
        p0, p1, p2, p3 = ext[i], ext[i + 1], ext[i + 2], ext[i + 3]
        t2, t3 = t * t, t * t * t
        out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    return out


def sweep(name, pts, radius, sides=12, samples=48, caps=True, flat=1.0, up=(0, 0, 1), coll=None, twist=0.0, cap_rings=4):
    """Tube along a smooth path. radius: float | list per control point | callable(t 0..1).
    flat: cross-section ratio (second axis / first). UV: u along length 0..1, v around 0..1."""
    path = catmull(pts, samples)
    n = len(path)
    if callable(radius):
        rad = [radius(i / (n - 1)) for i in range(n)]
    elif isinstance(radius, (list, tuple)):
        ctrl = list(radius)
        rad = []
        for i in range(n):
            x = i / (n - 1) * (len(ctrl) - 1)
            j = min(int(x), len(ctrl) - 2)
            f = x - j
            f = f * f * (3 - 2 * f)
            rad.append(ctrl[j] * (1 - f) + ctrl[j + 1] * f)
    else:
        rad = [radius] * n
    tangents = []
    for i in range(n):
        a = path[max(0, i - 1)]
        b = path[min(n - 1, i + 1)]
        tangents.append((b - a).normalized())
    upv = Vector(up)
    nrm = upv - tangents[0] * upv.dot(tangents[0])
    if nrm.length < 1e-6:
        nrm = tangents[0].orthogonal()
    nrm.normalize()
    frames = []
    for i in range(n):
        t = tangents[i]
        if i > 0:
            # parallel transport
            prev_t = tangents[i - 1]
            axis = prev_t.cross(t)
            if axis.length > 1e-8:
                ang = prev_t.angle(t)
                nrm = Matrix.Rotation(ang, 3, axis.normalized()) @ nrm
        nrm = (nrm - t * nrm.dot(t)).normalized()
        b = t.cross(nrm).normalized()
        frames.append((nrm.copy(), b))
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    rings = []
    ring_u = []
    total = sum((path[i + 1] - path[i]).length for i in range(n - 1)) or 1.0

    def add_ring(center, nrm_v, bin_v, r, u, tw):
        ring = []
        for s in range(sides):
            a = 2 * math.pi * s / sides + tw
            off = nrm_v * (math.cos(a) * r) + bin_v * (math.sin(a) * r * flat)
            ring.append(bm.verts.new(center + off))
        rings.append(ring)
        ring_u.append(u)

    acc = 0.0
    if caps:
        t0 = tangents[0]
        for k in range(cap_rings, 0, -1):
            ang = (math.pi / 2) * k / (cap_rings + 1)
            r = rad[0] * math.cos(ang)
            c = path[0] - t0 * (rad[0] * math.sin(ang))
            add_ring(c, frames[0][0], frames[0][1], max(r, 1e-5), -rad[0] * math.sin(ang) / total, 0.0)
    for i in range(n):
        if i > 0:
            acc += (path[i] - path[i - 1]).length
        add_ring(path[i], frames[i][0], frames[i][1], rad[i], acc / total, twist * i / max(1, n - 1))
    if caps:
        t1 = tangents[-1]
        for k in range(1, cap_rings + 1):
            ang = (math.pi / 2) * k / (cap_rings + 1)
            r = rad[-1] * math.cos(ang)
            c = path[-1] + t1 * (rad[-1] * math.sin(ang))
            add_ring(c, frames[-1][0], frames[-1][1], max(r, 1e-5), 1.0 + rad[-1] * math.sin(ang) / total, twist)
    for j in range(len(rings) - 1):
        r0, r1 = rings[j], rings[j + 1]
        for s in range(sides):
            s1 = (s + 1) % sides
            f = bm.faces.new((r0[s], r0[s1], r1[s1], r1[s]))
            for loop, (uu, vv) in zip(f.loops, ((ring_u[j], s / sides), (ring_u[j], (s + 1) / sides), (ring_u[j + 1], (s + 1) / sides), (ring_u[j + 1], s / sides))):
                loop[uv_layer].uv = (uu, vv)
    # close ends with fans
    for ring, flip in ((rings[0], True), (rings[-1], False)):
        c = sum((v.co for v in ring), Vector()) / len(ring)
        cv = bm.verts.new(c)
        for s in range(sides):
            s1 = (s + 1) % sides
            verts = (ring[s1], ring[s], cv) if flip else (ring[s], ring[s1], cv)
            f = bm.faces.new(verts)
            for loop in f.loops:
                loop[uv_layer].uv = (0.0 if flip else 1.0, 0.5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(name, bm, coll)


def leaf(name, length, width, thick, curl=0.0, cup=0.0, segs_u=22, sides=14, tip=0.8, base=0.55, coll=None, twist=0.0):
    """Leaf / petal / feather along +Y, width on X, front face +Z. UV: u along (0 base..1 tip), v around."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    rings = []
    us = []
    for i in range(segs_u + 1):
        u = i / segs_u
        # outline: round base, pointed tip
        w = (math.sin(math.pi * min(1.0, u ** base)) ** tip) * width * 0.5
        w = max(w, 1e-5)
        th = thick * 0.5 * (0.35 + 0.65 * (w / (width * 0.5)))
        y = u * length
        ring = []
        for s in range(sides):
            a = 2 * math.pi * s / sides
            x = math.cos(a) * w
            z = math.sin(a) * th
            # cup across the width and curl along the length (towards -Z = back)
            z += cup * (x / (width * 0.5)) ** 2 * width * 0.5
            zc = -curl * (u ** 2) * length
            tw = twist * u
            xr = x * math.cos(tw) - z * math.sin(tw)
            zr = x * math.sin(tw) + z * math.cos(tw)
            ring.append(bm.verts.new((xr, y, zr + zc)))
        rings.append(ring)
        us.append(u)
    for j in range(len(rings) - 1):
        r0, r1 = rings[j], rings[j + 1]
        for s in range(sides):
            s1 = (s + 1) % sides
            f = bm.faces.new((r0[s], r0[s1], r1[s1], r1[s]))
            for loop, (uu, vv) in zip(f.loops, ((us[j], s / sides), (us[j], (s + 1) / sides), (us[j + 1], (s + 1) / sides), (us[j + 1], s / sides))):
                loop[uv_layer].uv = (uu, vv)
    for ring, flip, uu in ((rings[0], True, 0.0), (rings[-1], False, 1.0)):
        c = sum((v.co for v in ring), Vector()) / len(ring)
        cv = bm.verts.new(c)
        for s in range(sides):
            s1 = (s + 1) % sides
            f = bm.faces.new((ring[s1], ring[s], cv) if flip else (ring[s], ring[s1], cv))
            for loop in f.loops:
                loop[uv_layer].uv = (uu, 0.5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(name, bm, coll)


def orient_matrix(loc, direction, up=(0, 0, 1), roll=0.0):
    """Matrix whose local +Y points along `direction` and local +Z towards `up` (for leaves, brows)."""
    y = Vector(direction).normalized()
    upv = Vector(up)
    z = (upv - y * upv.dot(y))
    if z.length < 1e-6:
        z = y.orthogonal()
    z.normalize()
    x = y.cross(z).normalized()
    m = Matrix((x, y, z)).transposed()
    if roll:
        m = m @ Matrix.Rotation(math.radians(roll), 3, 'Y')
    return Matrix.Translation(Vector(loc)) @ m.to_4x4()


def apply_matrix(ob, m):
    ob.data.transform(m)
    ob.data.update()


def set_attr_float(ob, name, value):
    me = ob.data
    attr = me.attributes.get(name) or me.attributes.new(name, 'FLOAT', 'POINT')
    attr.data.foreach_set("value", [value] * len(me.vertices))


def rng(seed):
    return random.Random(seed)
