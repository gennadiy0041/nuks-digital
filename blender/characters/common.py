"""Shared character scaffolding: parts registry, eye/brow rig helpers, standard poses."""
import math

from mathutils import Vector

from lib import fuzz
from lib import materials as M
from lib import parts as Pt
from lib.palette import col
from lib.rig import Rig


class Character:
    def __init__(self, name, coll, height):
        self.name = name
        self.coll = coll
        self.height = height
        self.rig = Rig(name, coll)
        self.attach_list = []      # (object, bone)
        self.eyes = {}
        self.poses = {"rest": {}}
        self.head_bone = "head"
        self.avatar_radius = 0.07  # head-and-shoulders crop radius (m) around the head bone tail
        self.avatar_offset = (0.0, 0.0, 0.0)
        self.camera_dir = (0.0, -1.0, 0.1)
        self.points = {}           # name -> (bone, rest position): IK targets (nose, ears, knees...)

    # parts -------------------------------------------------------------
    def part(self, ob, bone):
        self.attach_list.append((ob, bone))
        return ob

    def felt(self, ob, bone, key, fuzz_density=420000.0, fuzz_len=0.0028, seed=0, palette_key=None, mat=None, **kw):
        """Assign felt from the palette (calibrated) + fibres, register for attachment.
        Parts sharing a palette key share one material; pass `mat` for a separate one (own colour regions)."""
        pk = palette_key or key
        if pk.startswith("#"):
            mat_name = mat or "%s.%s" % (self.name, key)
            color = pk
        else:
            mat_name = mat or "%s.%s" % (self.name, pk)
            color = col(self.name, pk, mat_name)
        Pt.felt_part(ob, color, mat_name, fuzz_density=fuzz_density, fuzz_len=fuzz_len, seed=seed, **kw)
        return self.part(ob, bone)

    def color(self, key, mat=None):
        return col(self.name, key, mat or "%s.%s" % (self.name, key))

    # eyes ----------------------------------------------------------------
    def eye(self, side, center, normal, size, parent="head", **kw):
        info = Pt.eye(self.coll, "%s_eye.%s" % (self.name, side), center, normal, size, **kw)
        self.eyes[side] = (info, parent)
        return info

    def define_eye_bones(self):
        for side, (info, parent) in self.eyes.items():
            c = info["center"]
            up = info["up"]
            n = info["normal"]
            self.rig.bone("eye.%s" % side, c, c + up * 0.01, parent)
            piv = c - n * 0.012
            self.rig.bone("look.%s" % side, piv, piv + n * 0.012, "eye.%s" % side)

    def attach_eyes(self):
        for side, (info, parent) in self.eyes.items():
            if "sclera" in info:
                self.rig.attach(info["sclera"], "eye.%s" % side)
            self.rig.attach(info["iris"], "look.%s" % side)
            for h in info["highlights"]:
                self.rig.attach(h, "look.%s" % side)

    def attach_all(self):
        for ob, bone in self.attach_list:
            self.rig.attach(ob, bone)
        self.attach_eyes()


def look(h=0.0, v=0.0):
    """Pose fragment: turn both irises (degrees: + towards the character's left / up)."""
    return {"look.L": {"out": h, "up": v}, "look.R": {"out": -h, "up": v}}


def blink(amount=1.0):
    s = max(0.08, 1.0 - 0.92 * amount)
    return {"eye.L": {"scale": [1.0, s, 1.0]}, "eye.R": {"scale": [1.0, s, 1.0]}}
