"""Snap details onto a part's surface (BVH nearest point + normal), cut and inflate shells."""
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree


class Surface:
    def __init__(self, ob):
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bm.transform(ob.matrix_world)
        bm.normal_update()
        self.bvh = BVHTree.FromBMesh(bm)
        self.bm = bm

    def snap(self, p, lift=0.0):
        loc, nrm, idx, dist = self.bvh.find_nearest(Vector(p))
        return loc + nrm * lift, nrm

    def ray(self, origin, direction, lift=0.0):
        o = Vector(origin)
        d = Vector(direction).normalized()
        loc, nrm, idx, dist = self.bvh.ray_cast(o, d)
        if loc is None:
            # missed the silhouette: fall back to the nearest surface point to the ray's closest approach
            centre = sum((v.co for v in self.bm.verts), Vector()) / len(self.bm.verts)
            t = (centre - o).dot(d)
            return self.snap(o + d * t, lift)
        return loc + nrm * lift, nrm

    def path(self, pts, lift=0.0):
        return [self.snap(p, lift)[0] for p in pts]

    def normal_fn(self):
        return lambda p: self.snap(p)[1]

    def free(self):
        self.bm.free()


def inflated_copy(ob, name, offset, coll=None):
    """Copy a closed mesh and push every vertex along its normal (clothing shell)."""
    import bpy
    me = ob.data.copy()
    me.name = name
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * offset
    bm.to_mesh(me)
    bm.free()
    new = bpy.data.objects.new(name, me)
    new.matrix_world = ob.matrix_world.copy()
    (coll or ob.users_collection[0]).objects.link(new)
    # clean extra material slots / particles copied from the source
    me.materials.clear()
    return new


def cut(ob, planes, keep):
    """Bisect by planes [(co, no), ...] then delete faces whose centre fails keep(center)->bool."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for co, no in planes:
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=Vector(co), plane_no=Vector(no), clear_inner=False, clear_outer=False)
    dead = [f for f in bm.faces if not keep(f.calc_center_median())]
    bmesh.ops.delete(bm, geom=dead, context='FACES')
    loose = [v for v in bm.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
    bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges[:])
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()


def solidify(ob, thickness):
    """Give an open shell thickness inwards: inner copy along vertex normals + rim quads.
    (bmesh.ops.solidify compensates angles and explodes on the tiny faces left by bisecting.)"""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.normal_update()
    outer = list(bm.faces)
    inner_of = {}
    for v in list(bm.verts):
        inner_of[v] = bm.verts.new(v.co - v.normal * thickness)
    for f in outer:
        try:
            bm.faces.new([inner_of[v] for v in reversed(f.verts)])
        except ValueError:
            pass
    for e in [e for e in bm.edges if e.is_boundary and e.verts[0] in inner_of and e.verts[1] in inner_of]:
        a, b = e.verts
        # keep the rim winding consistent with the outer face using this edge
        f = e.link_faces[0]
        loop = next(l for l in f.loops if l.edge == e)
        if loop.vert != a:
            a, b = b, a
        try:
            bm.faces.new((b, a, inner_of[a], inner_of[b]))
        except ValueError:
            pass
    bm.normal_update()
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()
