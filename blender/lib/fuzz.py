"""Loose felt fibres: short random particle hair that gives the soft halo along the silhouette."""
import bpy

from . import materials as M

# global quality switch: the animation build lowers density for EEVEE speed
DENSITY_SCALE = 1.0


def add(ob, color, density=420000.0, length=0.0028, seed=0, children=5, lighten=1.15, name=None, regions=None):
    """density: fibres per m^2 (parents * children). length in metres."""
    me = ob.data
    area = sum(p.area for p in me.polygons)
    sx, sy, sz = ob.scale
    area *= (sx * sy * sz) ** (2.0 / 3.0)
    total = area * density * DENSITY_SCALE
    parents = max(30, int(total / max(1, children)))
    mat = M.fuzz_mat((name or color.lstrip('#')) + ('_r' if regions else ''), color, lighten, regions)
    me.materials.append(mat)
    slot = len(me.materials)  # 1-based for particle settings
    mod = ob.modifiers.new("fuzz", 'PARTICLE_SYSTEM')
    psys = mod.particle_system
    psys.seed = seed
    st = psys.settings
    st.name = "fuzz_" + ob.name
    st.type = 'HAIR'
    st.count = parents
    st.emit_from = 'FACE'
    st.distribution = 'RAND'
    st.use_even_distribution = True
    st.use_modifier_stack = False
    st.use_advanced_hair = True
    st.tangent_factor = 0.0
    # NB: hair_length is stored through the velocity normal factor, so set it after enabling advanced
    # hair and scale the random velocity relative to it (otherwise fibres become metres long).
    st.hair_length = length
    st.factor_random = st.normal_factor * 0.95
    st.child_type = 'SIMPLE'
    st.child_percent = 1
    st.rendered_child_count = children
    st.child_radius = length * 0.9
    st.roughness_endpoint = length * 0.55
    st.roughness_end_shape = 1.0
    st.roughness_2 = length * 0.35
    st.roughness_2_size = 0.5
    st.roughness_1 = length * 0.25
    st.roughness_1_size = 0.002
    st.hair_step = 3
    st.render_step = 2
    st.display_step = 1
    st.root_radius = 1.0
    st.tip_radius = 0.25
    st.radius_scale = 0.00011
    st.use_close_tip = True
    st.material = slot
    return psys


def scale_all(factor):
    """Thin out fibres on every particle system (used for EEVEE animation renders)."""
    for st in bpy.data.particles:
        st.count = max(20, int(st.count * factor))
