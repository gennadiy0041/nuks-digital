"""Studio: warm cyclorama, soft warm key from top-left, fill, rim, contact shadow, camera, render settings.

The light rig uses sun lamps with a wide angle (soft shadows), so every toy gets exactly the same light
regardless of its size — one of the QA requirements ("свет одинаковый у всех").
"""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

from . import materials as M
from .core import collection, hex_rgb, lin, link, obj_from_bm, srgb_to_lin

STUDIO_BG = "#F9DBBF"   # cyclorama colour, picked from the reference corner (blender/palette.json -> studio.bg)
CARD_BG = "#FFF6EA"     # kid-mode coach card (web/src/app/globals.css --kid-card): video background

KEY_DIR = (-0.62, -0.78, 1.05)    # towards the light: from the top-left of the camera, slightly in front
FILL_DIR = (0.95, -0.85, 0.35)
RIM_DIR = (0.55, 1.0, 0.85)


def _sun(name, direction, strength, color, angle_deg, coll):
    ld = bpy.data.lights.new(name, 'SUN')
    ld.energy = strength
    ld.color = color
    ld.angle = math.radians(angle_deg)
    ob = bpy.data.objects.new(name, ld)
    d = Vector(direction).normalized()
    # sun shines along its local -Z
    ob.matrix_world = Matrix.Translation(d * 3.0) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    link(ob, coll)
    return ob


def build(mode='still', key=2.3, fill=0.95, rim=1.25, ambient=0.62):
    """mode 'still' (Cycles, transparent film, shadow catcher floor) or 'anim' (EEVEE, blob shadow, flat bg)."""
    coll = collection("Studio")
    sc = bpy.context.scene
    # world: warm soft ambient
    world = bpy.data.worlds.new("StudioWorld")
    world.use_nodes = True
    wn = world.node_tree.nodes
    wn.clear()
    bg = wn.new("ShaderNodeBackground")
    wo = wn.new("ShaderNodeOutputWorld")
    world.node_tree.links.new(bg.outputs[0], wo.inputs["Surface"])
    bg.inputs["Color"].default_value = lin("#FFE7D2")
    bg.inputs["Strength"].default_value = ambient
    sc.world = world
    _sun("Key", KEY_DIR, key, (1.0, 0.92, 0.82), 62.0, coll)
    _sun("Fill", FILL_DIR, fill, (0.95, 0.96, 1.0), 80.0, coll)
    _sun("Rim", RIM_DIR, rim, (1.0, 0.88, 0.74), 30.0, coll)
    # cyclorama: floor + curved wall (bounce light), the floor catches the contact shadow
    floor_mat = M.flat("cyc", STUDIO_BG, rough=0.95)
    bm = bmesh.new()
    s = 4.0
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=s)
    floor = obj_from_bm("Floor", bm, coll, smooth=False)
    M.assign(floor, floor_mat)
    wall = _cove(coll)
    M.assign(wall, floor_mat)
    if mode == 'still':
        # transparent still: only the contact shadow stays (shadow catcher). The cove would darken
        # the catcher far behind the toy, so it is left out; the warm world light replaces its bounce.
        floor.is_shadow_catcher = True
        wall.hide_render = True
    else:
        floor.hide_render = True
        wall.hide_render = True
    return coll


def _cove(coll, y0=0.55, radius=0.5, height=3.0, width=8.0):
    bm = bmesh.new()
    prof = []
    for i in range(10):
        a = (math.pi / 2) * i / 9
        prof.append((y0 + math.sin(a) * radius, radius - math.cos(a) * radius))
    prof.append((y0 + radius, height))
    rows = []
    for x in (-width / 2, width / 2):
        rows.append([bm.verts.new((x, y, z)) for (y, z) in prof])
    for i in range(len(prof) - 1):
        bm.faces.new((rows[0][i], rows[1][i], rows[1][i + 1], rows[0][i + 1]))
    return obj_from_bm("Cove", bm, coll)


def blob_shadow(parent_rig=None, radius=0.12, coll=None, bone="root"):
    """EEVEE contact shadow: soft dark ellipse on the floor that follows the root bone."""
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=1.0)
    for v in bm.verts:            # make sure the quad spans -1..1 (the gradient fades to 0 at radius 1)
        v.co.x = 1.0 if v.co.x > 0 else -1.0
        v.co.y = 1.0 if v.co.y > 0 else -1.0
    ob = obj_from_bm("ContactShadow", bm, coll or collection("Studio"), smooth=False)
    ob.scale = (radius, radius * 0.8, 1.0)
    ob.location = (0, 0, 0.0004)
    M.assign(ob, M.shadow_blob())
    ob.visible_shadow = False
    return ob


def camera(name="Cam", lens=85.0):
    cd = bpy.data.cameras.new(name)
    cd.lens = lens
    cd.sensor_width = 36.0
    cd.sensor_fit = 'AUTO'
    cd.clip_start = 0.01
    cd.clip_end = 50.0
    ob = bpy.data.objects.new(name, cd)
    link(ob, collection("Studio"))
    bpy.context.scene.camera = ob
    return ob


def visible_points(objs):
    """World-space vertex positions of evaluated meshes (numpy Nx3)."""
    dg = bpy.context.evaluated_depsgraph_get()
    arrs = []
    for ob in objs:
        if ob.type != 'MESH' or ob.hide_render:
            continue
        ev = ob.evaluated_get(dg)
        me = ev.to_mesh()
        n = len(me.vertices)
        if n:
            co = np.empty(n * 3, dtype=np.float64)
            me.vertices.foreach_get("co", co)
            co = co.reshape(-1, 3)
            mw = np.array(ev.matrix_world)
            co = co @ mw[:3, :3].T + mw[:3, 3]
            arrs.append(co[:: max(1, n // 4000)])
        ev.to_mesh_clear()
    return np.concatenate(arrs) if arrs else np.zeros((1, 3))


def frame(cam, pts, direction=(0.0, -1.0, 0.12), fill=0.86, aspect=1.0, bottom_pad=0.0, offset=(0.0, 0.0)):
    """Place a perspective camera looking along -direction so that all points fit in `fill` of the frame."""
    d = Vector(direction).normalized()
    up = Vector((0, 0, 1))
    right = up.cross(d).normalized()
    cup = d.cross(right).normalized()
    cd = cam.data
    half = math.atan(cd.sensor_width / 2.0 / cd.lens)
    tx = math.tan(half) * fill
    ty = tx / aspect
    P = np.asarray(pts)
    R = np.array(right)
    U = np.array(cup)
    D = np.array(d)
    target = Vector(P.mean(axis=0))
    for _ in range(3):
        rel = P - np.array(target)
        x = rel @ R
        y = rel @ U
        z = rel @ D
        dist = max(np.max(z + np.abs(x) / tx), np.max(z + np.abs(y) / ty))
        # re-centre in the image plane (projected bounds)
        depth = dist - z
        px = x / depth
        py = y / depth
        cx = (px.max() + px.min()) / 2.0
        cy = (py.max() + py.min()) / 2.0
        target = target + right * (cx * dist) + cup * (cy * dist)
    rel = P - np.array(target)
    x = rel @ R
    y = rel @ U
    z = rel @ D
    dist = max(np.max(z + np.abs(x) / tx), np.max(z + np.abs(y) / ty))
    target = target + right * offset[0] * dist * tx + cup * (offset[1] - bottom_pad) * dist * ty
    loc = target + d * dist
    cam.location = loc
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    return target, dist


def project(cam, p, res):
    """World point -> pixel (x right, y down) for a square render of size res."""
    from bpy_extras.object_utils import world_to_camera_view
    co = world_to_camera_view(bpy.context.scene, cam, Vector(p))
    return (co.x * res, (1.0 - co.y) * res, co.z)


def color_management(sc):
    sc.display_settings.display_device = 'sRGB'
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    sc.view_settings.exposure = 0.0
    sc.view_settings.gamma = 1.0


def enable_gpu():
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for dt in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = dt
            prefs.refresh_devices()
            ok = False
            for dev in prefs.devices:
                dev.use = dev.type == dt
                ok = ok or dev.use
            if ok:
                return dt
        except TypeError:
            continue
    return 'CPU'


def cycles_still(sc, res=1024, samples=256, transparent=True):
    sc.render.engine = 'CYCLES'
    dev = enable_gpu()
    sc.cycles.device = 'GPU' if dev != 'CPU' else 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.01
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    sc.cycles.denoising_use_gpu = True
    sc.cycles.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    sc.cycles.max_bounces = 6
    sc.cycles.diffuse_bounces = 3
    sc.cycles.glossy_bounces = 3
    sc.cycles.transmission_bounces = 6
    sc.cycles.transparent_max_bounces = 12
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.cycles.blur_glossy = 1.0
    sc.cycles_curves.shape = 'RIBBONS'
    sc.cycles_curves.subdivisions = 2
    sc.render.film_transparent = transparent
    sc.render.resolution_x = res
    sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.image_settings.color_depth = '8'
    sc.view_layers[0].cycles.use_pass_shadow_catcher = False
    color_management(sc)
    return dev


def eevee_anim(sc, res=720, samples=32, fps=24):
    sc.render.engine = 'BLENDER_EEVEE_NEXT'
    ee = sc.eevee
    ee.taa_render_samples = samples
    ee.use_shadows = True
    ee.shadow_ray_count = 2
    ee.shadow_step_count = 6
    ee.use_gtao = True
    ee.gtao_distance = 0.04
    ee.use_raytracing = True
    ee.ray_tracing_method = 'SCREEN'
    ee.use_fast_gi = True
    ee.fast_gi_method = 'GLOBAL_ILLUMINATION'
    sc.render.hair_type = 'STRIP'
    sc.render.hair_subdiv = 1
    sc.render.film_transparent = True
    sc.render.resolution_x = res
    sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.fps = fps
    sc.render.fps_base = 1.0
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    sc.render.image_settings.color_depth = '8'
    color_management(sc)
    # composite over the flat card colour so the video melts into the coach card
    sc.use_nodes = True
    nt = sc.node_tree
    nt.nodes.clear()
    rl = nt.nodes.new("CompositorNodeRLayers")
    rgb = nt.nodes.new("CompositorNodeRGB")
    r, g, b = (srgb_to_lin(c) for c in hex_rgb(CARD_BG))
    rgb.outputs[0].default_value = (r, g, b, 1.0)
    ao = nt.nodes.new("CompositorNodeAlphaOver")
    comp = nt.nodes.new("CompositorNodeComposite")
    nt.links.new(rgb.outputs[0], ao.inputs[1])
    nt.links.new(rl.outputs["Image"], ao.inputs[2])
    nt.links.new(ao.outputs[0], comp.inputs["Image"])
