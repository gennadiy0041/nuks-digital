"""Puppet rig: simple skeleton, rigid parts parented to bones, felt joint balls, semantic posing.

Pose language (degrees), relative to the rest pose and applied in the parent's frame:
  fwd   — swing the bone tip towards the character's front (-Y)
  up    — swing the tip up (+Z)               (useful for feet, ears, tails, beaks)
  out   — swing the tip away from the midline (.L -> +X, .R -> -X); centre bones: to the character's left (+X)
  twist — roll around the bone itself (mirrored on .R so poses stay symmetric)
  rx/ry/rz — raw rotations about the armature X/Y/Z axes
  loc   — [x, y, z] metres in armature space;  scale — number or [x, y, z] in bone space (Y = along the bone)
"""
import math

import bpy
from mathutils import Matrix, Quaternion, Vector

from .core import link

CHANNELS = ("twist", "fwd", "up", "out", "rx", "ry", "rz")


def side_of(name):
    if name.endswith(".L"):
        return 1
    if name.endswith(".R"):
        return -1
    return 0


def mirror_name(name):
    if name.endswith(".L"):
        return name[:-2] + ".R"
    if name.endswith(".R"):
        return name[:-2] + ".L"
    return name


def mirror_pose(pose):
    """Mirror a pose through the YZ plane (child's right <-> coach's left)."""
    out = {}
    for bname, spec in pose.items():
        if bname.startswith("__"):
            out[bname] = spec
            continue
        mspec = dict(spec)
        s = side_of(bname)
        if s == 0:
            for k in ("out", "twist", "ry", "rz"):
                if k in mspec:
                    mspec[k] = -mspec[k]
        else:
            for k in ("ry", "rz"):
                if k in mspec:
                    mspec[k] = -mspec[k]
        if "loc" in mspec:
            x, y, z = mspec["loc"]
            mspec["loc"] = [-x, y, z]
        out[mirror_name(bname)] = mspec
    return out


def merge(base, over):
    out = {k: dict(v) for k, v in base.items()}
    for b, spec in over.items():
        cur = out.setdefault(b, {})
        cur.update(spec)
    return out


class Rig:
    def __init__(self, name, coll):
        self.name = name
        self.coll = coll
        arm = bpy.data.armatures.new(name + "_rig")
        arm.display_type = 'STICK'
        self.obj = bpy.data.objects.new(name + "_rig", arm)
        link(self.obj, coll)
        self.defs = []
        self.parts = {}

    def bone(self, name, head, tail, parent=None, inherit_scale='FULL'):
        self.defs.append((name, Vector(head), Vector(tail), parent, inherit_scale))
        return name

    def build(self):
        vl = bpy.context.view_layer
        vl.objects.active = self.obj
        self.obj.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        eb = self.obj.data.edit_bones
        for name, head, tail, parent, inh in self.defs:
            b = eb.new(name)
            b.head = head
            b.tail = tail
            d = (tail - head).normalized()
            # roll so that local Z faces the front/up consistently
            ref = Vector((0, -1, 0)) if abs(d.y) < 0.9 else Vector((0, 0, 1))
            b.align_roll(ref)
            b.use_deform = False
            b.inherit_scale = inh
        for name, head, tail, parent, inh in self.defs:
            if parent:
                eb[name].parent = eb[parent]
                eb[name].use_connect = False
        bpy.ops.object.mode_set(mode='OBJECT')
        for pb in self.obj.pose.bones:
            pb.rotation_mode = 'QUATERNION'
        return self

    def attach(self, ob, bname):
        """Rigidly parent a part to a bone, keeping its world placement."""
        arm = self.obj
        bone = arm.data.bones[bname]
        mw = ob.matrix_world.copy()
        ob.parent = arm
        ob.parent_type = 'BONE'
        ob.parent_bone = bname
        pm = arm.matrix_world @ bone.matrix_local @ Matrix.Translation((0, bone.length, 0))
        ob.matrix_parent_inverse = pm.inverted()
        ob.matrix_basis = mw
        self.parts.setdefault(bname, []).append(ob)
        return ob

    # ------------------------------------------------------------------ posing

    def _rot(self, bname, spec):
        bone = self.obj.data.bones[bname]
        B = bone.matrix_local.to_3x3()
        d = (B @ Vector((0, 1, 0))).normalized()
        s = side_of(bname)
        R = Matrix.Identity(3)

        def towards(T, deg):
            axis = d.cross(Vector(T))
            if axis.length < 1e-4 or not deg:
                return Matrix.Identity(3)
            return Matrix.Rotation(math.radians(deg), 3, axis.normalized())

        if spec.get("twist"):
            R = Matrix.Rotation(math.radians(spec["twist"] * (s if s else 1)), 3, d) @ R
        if spec.get("fwd"):
            R = towards((0, -1, 0), spec["fwd"]) @ R
        if spec.get("up"):
            R = towards((0, 0, 1), spec["up"]) @ R
        if spec.get("out"):
            R = towards((s if s else 1, 0, 0), spec["out"]) @ R
        for ax, key in (('X', "rx"), ('Y', "ry"), ('Z', "rz")):
            if spec.get(key):
                R = Matrix.Rotation(math.radians(spec[key]), 3, ax) @ R
        return (B.inverted() @ R @ B).to_quaternion()

    def apply(self, pose):
        """Set the armature to a pose (bones not mentioned return to rest)."""
        for pb in self.obj.pose.bones:
            spec = pose.get(pb.name, {})
            pb.rotation_quaternion = self._rot(pb.name, spec)
            B = self.obj.data.bones[pb.name].matrix_local.to_3x3()
            loc = spec.get("loc")
            pb.location = (B.inverted() @ Vector(loc)) if loc else Vector()
            sc = spec.get("scale", 1.0)
            pb.scale = (sc, sc, sc) if isinstance(sc, (int, float)) else tuple(sc)
        bpy.context.view_layer.update()

    def point(self, ch_points, name):
        """World position of a named character point (bone, rest position) in the current pose."""
        bone, p = ch_points[name]
        b = self.obj.data.bones[bone]
        pb = self.obj.pose.bones[bone]
        m = self.obj.matrix_world @ pb.matrix @ b.matrix_local.inverted() @ self.obj.matrix_world.inverted()
        return m @ Vector(p)

    def solve_ik(self, ik, ch_points):
        """ik: {tip_bone: {"to": point name | [x,y,z], "chain": 2, "offset": [x,y,z]}}. The current pose is the
        starting guess; Blender's IK solver moves the chain so the tip bone's tail reaches the target and the
        result is written back as plain rotations (so it keys and mirrors like any FK pose)."""
        import bpy
        vl = bpy.context.view_layer
        made = []
        for tip, spec in ik.items():
            to = spec["to"]
            target = self.point(ch_points, to) if isinstance(to, str) else Vector(to)
            target = target + Vector(spec.get("offset", (0, 0, 0)))
            e = bpy.data.objects.new("ik_target", None)
            bpy.context.scene.collection.objects.link(e)
            e.location = target
            pb = self.obj.pose.bones[tip]
            c = pb.constraints.new('IK')
            c.target = e
            c.chain_count = spec.get("chain", 2)
            c.use_tail = True
            c.use_stretch = False
            made.append((pb, c, e, spec.get("chain", 2)))
        vl.update()
        chains = []
        for pb, c, e, n in made:
            chain = []
            b = pb
            for _ in range(n):
                chain.append(b)
                b = b.parent
            chains.append([(x, x.matrix.copy()) for x in reversed(chain)])
        for pb, c, e, n in made:
            pb.constraints.remove(c)
            bpy.data.objects.remove(e)
        vl.update()
        for chain in chains:
            for x, mat in chain:
                x.matrix = mat
                vl.update()

    def key(self, frame, bones=None):
        for pb in self.obj.pose.bones:
            if bones is not None and pb.name not in bones:
                continue
            pb.keyframe_insert("rotation_quaternion", frame=frame, group=pb.name)
            pb.keyframe_insert("location", frame=frame, group=pb.name)
            pb.keyframe_insert("scale", frame=frame, group=pb.name)

    def head_point(self, bname="head"):
        pb = self.obj.pose.bones[bname]
        return (self.obj.matrix_world @ pb.matrix).translation

    def world_matrix(self, bname):
        return self.obj.matrix_world @ self.obj.pose.bones[bname].matrix


def fix_quaternion_continuity(action):
    """Flip quaternion keys so neighbouring keys are in the same hemisphere (smooth interpolation)."""
    groups = {}
    for fc in action.fcurves:
        if fc.data_path.endswith("rotation_quaternion"):
            groups.setdefault(fc.data_path, {})[fc.array_index] = fc
    for path, comps in groups.items():
        if len(comps) != 4:
            continue
        n = len(comps[0].keyframe_points)
        prev = None
        for i in range(n):
            q = Quaternion([comps[j].keyframe_points[i].co[1] for j in range(4)])
            if prev is not None and prev.dot(q) < 0:
                for j in range(4):
                    comps[j].keyframe_points[i].co[1] *= -1
                    comps[j].keyframe_points[i].handle_left[1] *= -1
                    comps[j].keyframe_points[i].handle_right[1] *= -1
                q = -q
            prev = q
        for j in range(4):
            comps[j].update()
