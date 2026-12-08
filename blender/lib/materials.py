"""Materials: needle-felted wool, knit, denim with stitching, wood, glossy beads, glow, wings.

Everything is procedural (no image textures) so the build stays reproducible and light.
Texture coordinates are object space in metres, so the fibre scale is the same on every toy.
"""
import bpy

from .core import lin, lin_mix, lin_scale

_cache = {}


class NB:
    """Tiny node-tree builder."""

    def __init__(self, mat):
        mat.use_nodes = True
        self.nt = mat.node_tree
        self.nt.nodes.clear()
        self.x = 0

    def n(self, kind, **inputs):
        node = self.nt.nodes.new(kind)
        node.location = (self.x, 0)
        self.x += 180
        for k, v in inputs.items():
            if k.startswith("_"):
                setattr(node, k[1:], v)
            else:
                self.set(node, k, v)
        return node

    def set(self, node, key, value):
        sock = node.inputs[key] if not isinstance(key, int) else node.inputs[key]
        if hasattr(value, "bl_idname") or hasattr(value, "is_output"):
            self.link(value, sock)
        else:
            sock.default_value = value

    def link(self, out, inp):
        if hasattr(out, "outputs"):
            out = out.outputs[0]
        self.nt.links.new(out, inp)

    def math(self, op, a, b=None, clamp=False):
        node = self.nt.nodes.new("ShaderNodeMath")
        node.operation = op
        node.use_clamp = clamp
        node.location = (self.x, -300)
        self.x += 60
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                node.inputs[i].default_value = v
            else:
                self.link(v, node.inputs[i])
        return node

    def mix_rgb(self, fac, a, b, blend='MIX'):
        node = self.nt.nodes.new("ShaderNodeMix")
        node.data_type = 'RGBA'
        node.blend_type = blend
        node.location = (self.x, -500)
        self.x += 60
        # Mix node RGBA sockets: Factor(0), A(6), B(7)
        if isinstance(fac, (int, float)):
            node.inputs[0].default_value = fac
        else:
            self.link(fac, node.inputs[0])
        for idx, v in ((6, a), (7, b)):
            if isinstance(v, tuple):
                node.inputs[idx].default_value = v
            else:
                self.link(v, node.inputs[idx])
        return node.outputs[2]

    def out(self, shader):
        o = self.nt.nodes.new("ShaderNodeOutputMaterial")
        o.location = (self.x + 200, 0)
        self.link(shader, o.inputs["Surface"])
        return o


def _new(name):
    mat = bpy.data.materials.get(name)
    if mat:
        bpy.data.materials.remove(mat)
    return bpy.data.materials.new(name)


def _coords(b, scale=1.0, attr=None):
    tc = b.n("ShaderNodeTexCoord")
    mp = b.n("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (scale, scale, scale)
    b.link(tc.outputs["Object"], mp.inputs["Vector"])
    return mp


def _felt_bump(b, coords, strength, fibre=1.0, distance=0.0006):
    nz = b.n("ShaderNodeTexNoise", Scale=340.0, Detail=10.0, Roughness=0.62, Distortion=0.4)
    b.link(coords, nz.inputs["Vector"])
    wv = b.n("ShaderNodeTexWave", Scale=95.0, Distortion=22.0, Detail=9.0, **{"Detail Scale": 2.2, "Detail Roughness": 0.72})
    wv.wave_type = 'BANDS'
    wv.bands_direction = 'DIAGONAL'
    b.link(coords, wv.inputs["Vector"])
    vr = b.n("ShaderNodeTexVoronoi", Scale=520.0, Randomness=1.0)
    vr.feature = 'DISTANCE_TO_EDGE'
    b.link(coords, vr.inputs["Vector"])
    h1 = b.math('MULTIPLY', nz.outputs["Fac"], 0.55)
    h2 = b.math('MULTIPLY', wv.outputs["Fac"], 0.30 * fibre)
    h3 = b.math('MULTIPLY', vr.outputs["Distance"], 0.9 * fibre)
    h = b.math('ADD', b.math('ADD', h1, h2), h3)
    bump = b.n("ShaderNodeBump", Strength=strength, Distance=distance)
    b.link(h, bump.inputs["Height"])
    return bump, wv


def _region_mask(b, ellipsoids, soft=0.12):
    """1 inside the union of ellipsoids [(center, radii), ...] given in object space, soft edge."""
    tc = b.n("ShaderNodeTexCoord")
    best = None
    for c, r in ellipsoids:
        sub = b.n("ShaderNodeVectorMath", _operation='SUBTRACT')
        b.link(tc.outputs["Object"], sub.inputs[0])
        sub.inputs[1].default_value = tuple(c)
        div = b.n("ShaderNodeVectorMath", _operation='DIVIDE')
        b.link(sub.outputs[0], div.inputs[0])
        div.inputs[1].default_value = tuple(r)
        dot = b.n("ShaderNodeVectorMath", _operation='DOT_PRODUCT')
        b.link(div.outputs[0], dot.inputs[0])
        b.link(div.outputs[0], dot.inputs[1])
        d = dot.outputs["Value"]
        best = d if best is None else b.math('MINIMUM', best, d).outputs[0]
    # wobbly hand-cut edge
    nz = b.n("ShaderNodeTexNoise", Scale=180.0, Detail=2.0)
    b.link(tc.outputs["Object"], nz.inputs["Vector"])
    edge = b.math('ADD', best, b.math('MULTIPLY', b.math('SUBTRACT', nz.outputs["Fac"], 0.5), 0.18))
    mr = b.n("ShaderNodeMapRange", **{"From Min": 1.0 - soft, "From Max": 1.0 + soft, "To Min": 1.0, "To Max": 0.0})
    b.link(edge, mr.inputs["Value"])
    return mr.outputs["Result"]


def felt(name, color, rough=0.92, sheen=0.55, sss=0.06, bump=0.32, var=0.07, fibre=1.0, tint=None,
         blush=None, coat=0.0, spec=0.22, attr_mix=None, regions=None):
    """Matte felted wool. color: hex. blush: (empty_object, hex, radius) adds a soft cheek tint.
    attr_mix: (attribute_name, hex2) blends to a second colour by a point attribute (0..1).
    regions: [(hex, [(center, radii), ...]), ...] colour patches (face masks, bibs) in object space."""
    key = name
    if key in _cache:
        return _cache[key]
    mat = _new(name)
    b = NB(mat)
    base = lin(color)
    coords = _coords(b)
    bump_node, wave = _felt_bump(b, coords, bump, fibre)
    # colour variation: blotchy hand-felted tone + lighter fibres
    nz2 = b.n("ShaderNodeTexNoise", Scale=22.0, Detail=3.0, Roughness=0.55)
    b.link(coords, nz2.inputs["Vector"])
    mr = b.n("ShaderNodeMapRange", **{"From Min": 0.3, "From Max": 0.7})
    b.link(nz2.outputs["Fac"], mr.inputs["Value"])
    dark = lin_scale(base, 1.0 - var)
    light = lin_scale(base, 1.0 + var)
    col = b.mix_rgb(mr, dark, light)
    if attr_mix:
        at = b.n("ShaderNodeAttribute", _attribute_name=attr_mix[0])
        col2 = lin(attr_mix[1])
        col = b.mix_rgb(at.outputs["Fac"], col, col2)
    fib = b.math('MULTIPLY', b.math('POWER', wave.outputs["Fac"], 3.0), 0.18 * fibre)
    col = b.mix_rgb(fib, col, lin_scale(base, 1.25), blend='MIX')
    for rhex, ells in (regions or []):
        rb = lin(rhex)
        rcol = b.mix_rgb(mr, lin_scale(rb, 1.0 - var * 0.6), lin_scale(rb, 1.0 + var * 0.6))
        rcol = b.mix_rgb(fib, rcol, lin_scale(rb, 1.12))
        col = b.mix_rgb(_region_mask(b, ells), col, rcol)
    if blush:
        empty, bcol, brad = blush
        tc = b.n("ShaderNodeTexCoord", _object=empty)
        ln = b.n("ShaderNodeVectorMath", _operation='LENGTH')
        b.link(tc.outputs["Object"], ln.inputs[0])
        f = b.n("ShaderNodeMapRange", **{"From Min": 0.0, "From Max": brad, "To Min": 0.55, "To Max": 0.0})
        b.link(ln.outputs["Value"], f.inputs["Value"])
        col = b.mix_rgb(f.outputs["Result"], col, lin(bcol))
    p = b.n("ShaderNodeBsdfPrincipled")
    b.link(col, p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = rough
    p.inputs["Sheen Weight"].default_value = sheen
    p.inputs["Sheen Roughness"].default_value = 0.32
    p.inputs["Sheen Tint"].default_value = tint and lin(tint) or lin_mix(light, (1, 1, 1), 0.55)
    p.inputs["Subsurface Weight"].default_value = sss
    p.inputs["Subsurface Radius"].default_value = (1.0, 0.55, 0.35)
    p.inputs["Subsurface Scale"].default_value = 0.004
    p.inputs["Specular IOR Level"].default_value = spec
    p.inputs["Coat Weight"].default_value = coat
    b.link(bump_node.outputs["Normal"], p.inputs["Normal"])
    b.out(p)
    mat.diffuse_color = base
    _cache[key] = mat
    return mat


def fuzz_mat(name, color, lighten=1.18, regions=None):
    """Material for the loose felt fibres (particle hair); regions recolour fibres over face masks."""
    key = "fuzz_" + name
    if key in _cache:
        return _cache[key]
    mat = _new(key)
    b = NB(mat)
    base = lin(color)
    p = b.n("ShaderNodeBsdfPrincipled")
    fcol = lin_mix(lin_scale(base, lighten), (1, 1, 1), 0.08)
    if regions:
        col = fcol
        for rhex, ells in regions:
            rc = lin_mix(lin_scale(lin(rhex), lighten), (1, 1, 1), 0.08)
            col = b.mix_rgb(_region_mask(b, ells, soft=0.2), col, rc)
        b.link(col, p.inputs["Base Color"])
    else:
        p.inputs["Base Color"].default_value = fcol
    p.inputs["Roughness"].default_value = 0.75
    p.inputs["Specular IOR Level"].default_value = 0.2
    p.inputs["Subsurface Weight"].default_value = 0.0
    b.out(p)
    _cache[key] = mat
    return mat


def bead(name="bead", color="#1b1310", rough=0.12):
    """Glossy glass/plastic bead: eyes, black noses."""
    if name in _cache:
        return _cache[name]
    mat = _new(name)
    b = NB(mat)
    p = b.n("ShaderNodeBsdfPrincipled")
    p.inputs["Base Color"].default_value = lin(color)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Specular IOR Level"].default_value = 0.65
    p.inputs["Coat Weight"].default_value = 0.6
    p.inputs["Coat Roughness"].default_value = 0.04
    b.out(p)
    _cache[name] = mat
    return mat


def highlight(name="eye_highlight"):
    """Painted white highlight dot on the eye beads (always visible, like on the reference)."""
    if name in _cache:
        return _cache[name]
    mat = _new(name)
    b = NB(mat)
    e = b.n("ShaderNodeEmission", Strength=1.6)
    e.inputs["Color"].default_value = (1.0, 0.98, 0.95, 1.0)
    b.out(e)
    _cache[name] = mat
    return mat


def wood(name="wood", color="#c8904c"):
    if name in _cache:
        return _cache[name]
    mat = _new(name)
    b = NB(mat)
    coords = _coords(b)
    wv = b.n("ShaderNodeTexWave", Scale=180.0, Distortion=6.0, Detail=4.0, **{"Detail Scale": 1.5})
    wv.wave_type = 'RINGS'
    b.link(coords, wv.inputs["Vector"])
    base = lin(color)
    col = b.mix_rgb(b.math('MULTIPLY', wv.outputs["Fac"], 0.35), lin_scale(base, 1.08), lin_scale(base, 0.72))
    p = b.n("ShaderNodeBsdfPrincipled", Roughness=0.42)
    b.link(col, p.inputs["Base Color"])
    p.inputs["Coat Weight"].default_value = 0.25
    p.inputs["Coat Roughness"].default_value = 0.25
    bump = b.n("ShaderNodeBump", Strength=0.15, Distance=0.0003)
    b.link(wv.outputs["Fac"], bump.inputs["Height"])
    b.link(bump.outputs["Normal"], p.inputs["Normal"])
    b.out(p)
    _cache[name] = mat
    return mat


def denim(name, color, stitch=None):
    """Felted denim: diagonal twill, faded mottling, matte."""
    if name in _cache:
        return _cache[name]
    mat = _new(name)
    b = NB(mat)
    coords = _coords(b)
    base = lin(color)
    tw = b.n("ShaderNodeTexWave", Scale=330.0, Distortion=1.5, Detail=2.0)
    tw.wave_type = 'BANDS'
    tw.bands_direction = 'DIAGONAL'
    b.link(coords, tw.inputs["Vector"])
    mot = b.n("ShaderNodeTexNoise", Scale=28.0, Detail=6.0, Roughness=0.6)
    b.link(coords, mot.inputs["Vector"])
    mr = b.n("ShaderNodeMapRange", **{"From Min": 0.35, "From Max": 0.75})
    b.link(mot.outputs["Fac"], mr.inputs["Value"])
    col = b.mix_rgb(mr, lin_scale(base, 0.86), lin_mix(lin_scale(base, 1.18), (1, 1, 1), 0.06))
    col = b.mix_rgb(b.math('MULTIPLY', tw.outputs["Fac"], 0.18), col, lin_scale(base, 0.7))
    bump_felt, _ = _felt_bump(b, coords, 0.22, fibre=0.6)
    bump = b.n("ShaderNodeBump", Strength=0.25, Distance=0.0004)
    b.link(tw.outputs["Fac"], bump.inputs["Height"])
    b.link(bump_felt.outputs["Normal"], bump.inputs["Normal"])
    p = b.n("ShaderNodeBsdfPrincipled", Roughness=0.9)
    b.link(col, p.inputs["Base Color"])
    p.inputs["Sheen Weight"].default_value = 0.35
    p.inputs["Sheen Tint"].default_value = (0.9, 0.92, 1.0, 1.0)
    p.inputs["Specular IOR Level"].default_value = 0.2
    b.link(bump.outputs["Normal"], p.inputs["Normal"])
    b.out(p)
    mat.diffuse_color = base
    _cache[name] = mat
    return mat


def knit(name, color, cols=60.0, rows=40.0, mapping='UV', axis_z=True):
    """Chunky knit (stockinette 'V' stitches). mapping 'UV' (u along, v around) or 'CYL' (around object Z)."""
    if name in _cache:
        return _cache[name]
    mat = _new(name)
    b = NB(mat)
    base = lin(color)
    if mapping == 'UV':
        uvn = b.n("ShaderNodeUVMap")
        sep = b.n("ShaderNodeSeparateXYZ")
        b.link(uvn.outputs["UV"], sep.inputs["Vector"])
        x = b.math('MULTIPLY', sep.outputs["Y"], cols)   # around -> stitch columns
        y = b.math('MULTIPLY', sep.outputs["X"], rows)   # along -> rows
    else:
        tc = b.n("ShaderNodeTexCoord")
        sep = b.n("ShaderNodeSeparateXYZ")
        b.link(tc.outputs["Object"], sep.inputs["Vector"])
        ang = b.math('ARCTAN2', sep.outputs["X"], sep.outputs["Y"])
        x = b.math('MULTIPLY', ang, cols / 6.2831853)
        y = b.math('MULTIPLY', sep.outputs["Z"], rows)
    fx = b.math('SUBTRACT', b.math('FRACT', x), 0.5)            # -0.5..0.5 inside a column
    ax = b.math('ABSOLUTE', fx)
    yy = b.math('FRACT', b.math('ADD', y, b.math('MULTIPLY', ax, 0.9)))
    dx = b.math('DIVIDE', b.math('SUBTRACT', ax, 0.25), 0.23)
    dy = b.math('DIVIDE', b.math('SUBTRACT', yy, 0.5), 0.52)
    r2 = b.math('ADD', b.math('MULTIPLY', dx, dx), b.math('MULTIPLY', dy, dy))
    h = b.math('SUBTRACT', 1.0, r2, clamp=True)                   # 0 in gaps, 1 on yarn
    hs = b.math('POWER', h, 0.6)
    tc2 = b.n("ShaderNodeTexCoord")
    nz = b.n("ShaderNodeTexNoise", Scale=900.0, Detail=6.0)
    b.link(tc2.outputs["Object"], nz.inputs["Vector"])
    height = b.math('ADD', hs, b.math('MULTIPLY', nz.outputs["Fac"], 0.25))
    col = b.mix_rgb(hs, lin_scale(base, 0.68), lin_scale(base, 1.06))
    bump = b.n("ShaderNodeBump", Strength=0.75, Distance=0.0012)
    b.link(height, bump.inputs["Height"])
    p = b.n("ShaderNodeBsdfPrincipled", Roughness=0.95)
    b.link(col, p.inputs["Base Color"])
    p.inputs["Sheen Weight"].default_value = 0.6
    p.inputs["Sheen Roughness"].default_value = 0.35
    p.inputs["Sheen Tint"].default_value = lin_mix(base, (1, 1, 1), 0.6)
    p.inputs["Specular IOR Level"].default_value = 0.2
    b.link(bump.outputs["Normal"], p.inputs["Normal"])
    b.out(p)
    mat.diffuse_color = base
    _cache[name] = mat
    return mat


def stitch_mat(name="stitch", color="#d9a066"):
    return felt(name, color, rough=0.8, sheen=0.3, bump=0.1, var=0.03, fibre=0.3)


def leaf_felt(name, color, vein=0.6, var=0.08, attr_var=True):
    """Felt petals/feathers with a midrib and side veins (UV u along, v around)."""
    if name in _cache:
        return _cache[name]
    mat = _new(name)
    b = NB(mat)
    base = lin(color)
    coords = _coords(b)
    bump_felt, wave = _felt_bump(b, coords, 0.25)
    uvn = b.n("ShaderNodeUVMap")
    sep = b.n("ShaderNodeSeparateXYZ")
    b.link(uvn.outputs["UV"], sep.inputs["Vector"])
    # v around the ring: front face is v in (0, 0.5); centre of front at v=0.25
    dv = b.math('ABSOLUTE', b.math('SUBTRACT', sep.outputs["Y"], 0.25))
    mid = b.math('POWER', b.math('SUBTRACT', 1.0, b.math('MULTIPLY', dv, 22.0), clamp=True), 2.0)
    side = b.math('FRACT', b.math('ADD', b.math('MULTIPLY', sep.outputs["X"], 7.0), b.math('MULTIPLY', dv, 6.0)))
    side_l = b.math('POWER', b.math('SUBTRACT', 1.0, b.math('MULTIPLY', b.math('ABSOLUTE', b.math('SUBTRACT', side, 0.5)), 9.0), clamp=True), 2.0)
    veins = b.math('MAXIMUM', mid, b.math('MULTIPLY', side_l, 0.6))
    height = b.math('MULTIPLY', veins, -1.0)
    bump = b.n("ShaderNodeBump", Strength=vein, Distance=0.0008)
    b.link(height, bump.inputs["Height"])
    b.link(bump_felt.outputs["Normal"], bump.inputs["Normal"])
    nz2 = b.n("ShaderNodeTexNoise", Scale=30.0, Detail=3.0)
    b.link(coords, nz2.inputs["Vector"])
    col = b.mix_rgb(nz2.outputs["Fac"], lin_scale(base, 1.0 - var), lin_scale(base, 1.0 + var))
    if attr_var:
        at = b.n("ShaderNodeAttribute", _attribute_name="leafrand")
        col = b.mix_rgb(b.math('MULTIPLY', at.outputs["Fac"], 0.35), col, lin_scale(base, 0.8))
    col = b.mix_rgb(b.math('MULTIPLY', veins, 0.25), col, lin_scale(base, 0.75))
    p = b.n("ShaderNodeBsdfPrincipled", Roughness=0.9)
    b.link(col, p.inputs["Base Color"])
    p.inputs["Sheen Weight"].default_value = 0.5
    p.inputs["Sheen Roughness"].default_value = 0.3
    p.inputs["Sheen Tint"].default_value = lin_mix(base, (1, 1, 1), 0.5)
    p.inputs["Subsurface Weight"].default_value = 0.05
    p.inputs["Subsurface Scale"].default_value = 0.003
    p.inputs["Specular IOR Level"].default_value = 0.22
    b.link(bump.outputs["Normal"], p.inputs["Normal"])
    b.out(p)
    mat.diffuse_color = base
    _cache[name] = mat
    return mat


def glow(name, color="#ffb347", strength=5.0, segments=7.0):
    """Firefly lantern: warm translucent felt with a soft steady inner light and segment grooves (UV u along)."""
    if name in _cache:
        return _cache[name]
    mat = _new(name)
    b = NB(mat)
    base = lin(color)
    uvn = b.n("ShaderNodeUVMap")
    sep = b.n("ShaderNodeSeparateXYZ")
    b.link(uvn.outputs["UV"], sep.inputs["Vector"])
    seg = b.math('FRACT', b.math('MULTIPLY', sep.outputs["X"], segments))
    groove = b.math('POWER', b.math('SUBTRACT', 1.0, b.math('MULTIPLY', b.math('ABSOLUTE', b.math('SUBTRACT', seg, 0.5)), 2.0), clamp=True), 6.0)
    coords = _coords(b)
    bump_felt, _ = _felt_bump(b, coords, 0.2, fibre=0.5)
    bump = b.n("ShaderNodeBump", Strength=0.5, Distance=0.001)
    b.link(b.math('MULTIPLY', groove, -1.0), bump.inputs["Height"])
    b.link(bump_felt.outputs["Normal"], bump.inputs["Normal"])
    lw = b.n("ShaderNodeLayerWeight", Blend=0.45)
    b.link(bump.outputs["Normal"], lw.inputs["Normal"])
    # brighter where we look straight in, warmer/darker at the rim and in the grooves
    core = b.math('SUBTRACT', 1.0, lw.outputs["Facing"], clamp=True)
    k = b.math('MULTIPLY', b.math('SUBTRACT', 1.0, b.math('MULTIPLY', groove, 0.55)), b.math('ADD', 0.35, b.math('MULTIPLY', core, 0.75)))
    em = b.mix_rgb(k, lin_scale(base, 0.45), lin_mix(base, (1.0, 0.95, 0.75, 1), 0.45))
    p = b.n("ShaderNodeBsdfPrincipled", Roughness=0.6)
    p.inputs["Base Color"].default_value = lin_mix(base, (1, 1, 1), 0.2)
    p.inputs["Subsurface Weight"].default_value = 0.4
    p.inputs["Subsurface Scale"].default_value = 0.01
    b.link(em, p.inputs["Emission Color"])
    p.inputs["Emission Strength"].default_value = strength
    b.link(bump.outputs["Normal"], p.inputs["Normal"])
    b.out(p)
    mat.diffuse_color = base
    _cache[name] = mat
    return mat


def wing(name, color="#cfe6df", rim="#f4f1e6", alpha=0.55):
    """Translucent felted wing membrane with veins and a pale rim (UV from the wing builder)."""
    if name in _cache:
        return _cache[name]
    mat = _new(name)
    b = NB(mat)
    base = lin(color)
    tc = b.n("ShaderNodeTexCoord")
    vr = b.n("ShaderNodeTexVoronoi", Scale=55.0, Randomness=0.85)
    vr.feature = 'DISTANCE_TO_EDGE'
    b.link(tc.outputs["Object"], vr.inputs["Vector"])
    vein = b.math('SUBTRACT', 1.0, b.math('MULTIPLY', vr.outputs["Distance"], 14.0), clamp=True)
    at = b.n("ShaderNodeAttribute", _attribute_name="rim")
    rimf = b.math('POWER', at.outputs["Fac"], 3.0)
    col = b.mix_rgb(b.math('MULTIPLY', vein, 0.55), base, lin_scale(base, 0.72))
    col = b.mix_rgb(rimf, col, lin(rim))
    p = b.n("ShaderNodeBsdfPrincipled", Roughness=0.55)
    b.link(col, p.inputs["Base Color"])
    p.inputs["Sheen Weight"].default_value = 0.4
    p.inputs["Specular IOR Level"].default_value = 0.35
    a = b.math('ADD', alpha, b.math('ADD', b.math('MULTIPLY', vein, 0.25), b.math('MULTIPLY', rimf, 0.5)), clamp=True)
    b.link(a, p.inputs["Alpha"])
    b.out(p)
    mat.surface_render_method = 'BLENDED'
    mat.use_transparency_overlap = True
    mat.use_backface_culling = False
    _cache[name] = mat
    return mat


def shell(name, plate="#5f9a8a", groove="#7a5a3a"):
    """Turtle carapace: point attribute 'plate' (1 on the scutes, 0 in the grooves)."""
    if name in _cache:
        return _cache[name]
    mat = _new(name)
    b = NB(mat)
    coords = _coords(b)
    bump_felt, wave = _felt_bump(b, coords, 0.3)
    at = b.n("ShaderNodeAttribute", _attribute_name="plate")
    nz = b.n("ShaderNodeTexNoise", Scale=26.0, Detail=4.0)
    b.link(coords, nz.inputs["Vector"])
    pb = lin(plate)
    pcol = b.mix_rgb(nz.outputs["Fac"], lin_scale(pb, 0.86), lin_mix(lin_scale(pb, 1.12), (0.95, 0.9, 0.6, 1), 0.08))
    # thin warm 'crackle' lines on the plates like the reference
    cr = b.n("ShaderNodeTexVoronoi", Scale=70.0)
    cr.feature = 'DISTANCE_TO_EDGE'
    b.link(coords, cr.inputs["Vector"])
    crack = b.math('SUBTRACT', 1.0, b.math('MULTIPLY', cr.outputs["Distance"], 30.0), clamp=True)
    pcol = b.mix_rgb(b.math('MULTIPLY', crack, 0.35), pcol, lin_mix(pb, lin("#c9b46a"), 0.6))
    col = b.mix_rgb(at.outputs["Fac"], lin(groove), pcol)
    p = b.n("ShaderNodeBsdfPrincipled", Roughness=0.88)
    b.link(col, p.inputs["Base Color"])
    p.inputs["Sheen Weight"].default_value = 0.45
    p.inputs["Sheen Tint"].default_value = lin_mix(pb, (1, 1, 1), 0.5)
    p.inputs["Specular IOR Level"].default_value = 0.22
    bump = b.n("ShaderNodeBump", Strength=0.35, Distance=0.0008)
    b.link(b.math('MULTIPLY', crack, -1.0), bump.inputs["Height"])
    b.link(bump_felt.outputs["Normal"], bump.inputs["Normal"])
    b.link(bump.outputs["Normal"], p.inputs["Normal"])
    b.out(p)
    mat.diffuse_color = pb
    _cache[name] = mat
    return mat


def shadow_blob(name="blob_shadow", color="#6b4a33", strength=0.42):
    """Soft contact shadow for EEVEE animations (radial gradient on a floor plane, UV centred)."""
    if name in _cache:
        return _cache[name]
    mat = _new(name)
    b = NB(mat)
    tc = b.n("ShaderNodeTexCoord")
    ln = b.n("ShaderNodeVectorMath", _operation='LENGTH')
    b.link(tc.outputs["Object"], ln.inputs[0])
    f = b.math('POWER', b.math('SUBTRACT', 1.0, ln.outputs["Value"], clamp=True), 1.8)
    a = b.math('MULTIPLY', f, strength)
    tr = b.n("ShaderNodeBsdfTransparent")
    em = b.n("ShaderNodeEmission", Strength=1.0)
    em.inputs["Color"].default_value = lin(color)
    mx = b.n("ShaderNodeMixShader")
    b.link(a, mx.inputs["Fac"])
    b.link(tr, mx.inputs[1])
    b.link(em, mx.inputs[2])
    b.out(mx)
    mat.surface_render_method = 'BLENDED'
    _cache[name] = mat
    return mat


def flat(name, color, rough=0.9):
    if name in _cache:
        return _cache[name]
    mat = _new(name)
    b = NB(mat)
    p = b.n("ShaderNodeBsdfPrincipled", Roughness=rough)
    p.inputs["Base Color"].default_value = lin(color)
    b.out(p)
    _cache[name] = mat
    return mat


def assign(ob, mat, slot=0):
    me = ob.data
    while len(me.materials) <= slot:
        me.materials.append(None)
    me.materials[slot] = mat
    return ob
