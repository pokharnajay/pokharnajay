"""Shared by every room: the renderer, materials and shapes. One unit is one metre, z is up, the viewer looks along +y."""
import bpy, bmesh, json, math, os, sys, time, warnings
import numpy as np
from mathutils import Matrix, Vector
warnings.filterwarnings('ignore')
HERE = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; C = S.collection
prefs = bpy.context.preferences.addons['cycles'].preferences; prefs.compute_device_type = 'METAL'; prefs.get_devices()
for d in prefs.devices: d.use = d.type == 'METAL'

# ---------- materials ----------
def mat(name, color=(.8, .8, .8), rough=.5, metal=0, grain=None, **more):
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    for k, v in more.items(): b.inputs[k.replace('_', ' ')].default_value = v
    if grain:                                # (scale, strength, depth): fine surface texture
        t = n.new('ShaderNodeTexCoord'); x = n.new('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = grain[0]; x.inputs['Detail'].default_value = 3
        k = n.new('ShaderNodeBump'); k.inputs['Strength'].default_value = grain[1]; k.inputs['Distance'].default_value = grain[2]
        l.new(t.outputs['Object'], x.inputs['Vector']); l.new(x.outputs['Fac'], k.inputs['Height']); l.new(k.outputs['Normal'], b.inputs['Normal'])
    return m

# ---------- shapes ----------
def obj(name, verts, faces, m, at=None, flat=False, uv=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); o = bpy.data.objects.new(name, me); C.objects.link(o); me.materials.append(m)
    b = bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(me); b.free()
    if uv is not None:
        u = me.uv_layers.new(name='uv')
        for p in me.polygons:
            for li in p.loop_indices: u.data[li].uv = uv(me.vertices[me.loops[li].vertex_index].co)
    if not flat:
        bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40)); o.select_set(False)
        w = o.modifiers.new('normals', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 100
    if at is not None: o.matrix_world = at
    return o
def outline(w, h, r, n=9, e=2.35):
    """A rectangle with continuous-curvature corners, like the real ones."""
    r = max(min(r, w / 2 - 1e-5, h / 2 - 1e-5), 1e-5); pts = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
        for i in range(n + 1):
            a = i / n * math.pi / 2; c, s = math.cos(a) ** (2 / e), math.sin(a) ** (2 / e)
            if a0 in (1, 3): c, s = s, c
            pts.append((sx * (w / 2 - r + r * c), sy * (h / 2 - r + r * s)))
    return pts
def loft(name, rings, m, at=None, caps=(True, True), **k):
    n = len(rings[0]); v = [p for r in rings for p in r]; f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(rings) - 1) for j in range(n)]
    if caps[0]: f.append(tuple(range(n))[::-1])
    if caps[1]: f.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
    return obj(name, v, f, m, at, **k)
def slab(name, w, h, t, r, m, at=None, low=.001, high=.001, steps=5, **k):
    """A plate in the xy plane, z from 0 to t, with rounded edges (low = underside, high = top)."""
    rings = []
    for i in range(steps + 1): a = i / steps * math.pi / 2; rings.append((low * (1 - math.sin(a)), low * (1 - math.cos(a))))
    for i in range(steps + 1): a = i / steps * math.pi / 2; rings.append((high * (1 - math.cos(a)), t - high * (1 - math.sin(a))))
    return loft(name, [[(x, y, z) for x, y in outline(w - 2 * q, h - 2 * q, r - q)] for q, z in rings], m, at, **k)
def panel(name, w, h, r, m, at):              # a flat picture, uv 0 to 1 across it
    p = outline(w, h, r); return obj(name, [(x, y, 0) for x, y in p], [tuple(range(len(p)))], m, at, flat=True, uv=lambda c: (c.x / w + .5, c.y / h + .5))
def tube(name, pts, radius, m, res=10):
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = radius; c.bevel_resolution = res; c.resolution_u = 24; s = c.splines.new('BEZIER'); s.bezier_points.add(len(pts) - 1)
    for b, p in zip(s.bezier_points, pts): b.co = p; b.handle_left_type = b.handle_right_type = 'AUTO'
    o = bpy.data.objects.new(name, c); C.objects.link(o); c.materials.append(m); return o
def cylinder(radius, depth, at, m=None, sides=72):
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius, depth=depth); o = bpy.context.object; o.matrix_world = at
    if m: o.data.materials.append(m); bpy.ops.object.shade_smooth_by_angle(angle=.6)
    return o
def cut(o, tool):
    b = o.modifiers.new('cut', 'BOOLEAN'); b.operation = 'DIFFERENCE'; b.object = tool; b.solver = 'EXACT'; o.modifiers.move(len(o.modifiers) - 1, 0); tool.hide_render = True
T = Matrix.Translation; UP = Matrix.Rotation(math.pi / 2, 4, 'X')
def turn(a): return Matrix.Rotation(math.radians(a), 4, 'Z')

# ---------- light and camera ----------
def area(name, at, look, size, power, color=(1, 1, 1), spread=180):
    d = bpy.data.lights.new(name, 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = size; d.energy = power; d.color = color; d.spread = math.radians(spread); o = bpy.data.objects.new(name, d); C.objects.link(o); o.location = at; o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; return o
def sun(direction, power, color, angle=.5):
    d = bpy.data.lights.new('sun', 'SUN'); d.energy = power; d.color = color; d.angle = math.radians(angle); o = bpy.data.objects.new('sun', d); C.objects.link(o); o.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler(); return o
def sky(color, power): w = bpy.data.worlds.new('sky'); S.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (*color, 1); b.inputs[1].default_value = power; return b
def camera(pos, look, lens, stop=0, rise=0, focus=None):
    cam = bpy.data.cameras.new('camera'); o = bpy.data.objects.new('camera', cam); C.objects.link(o); S.camera = o; pos, look = Vector(pos), Vector(look); o.location = pos; o.rotation_euler = (look - pos).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens; cam.sensor_fit = 'HORIZONTAL'; cam.shift_y = rise; cam.clip_start = .01
    if stop: cam.dof.use_dof = True; cam.dof.aperture_fstop = stop; cam.dof.focus_distance = focus or (look - pos).length
    return o
def render(path, w, h, spp, clear=False, exposure=0, look='AgX - Medium High Contrast'):
    r, c, v = S.render, S.cycles, S.view_settings; r.engine = 'CYCLES'; c.device = 'GPU'; c.samples = spp; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.max_bounces, c.glossy_bounces, c.diffuse_bounces, c.transmission_bounces, c.transparent_max_bounces = 8, 4, 5, 6, 12; r.use_persistent_data = True
    r.resolution_x, r.resolution_y = w, h; r.film_transparent = clear; v.view_transform = 'AgX'; v.look = look; v.exposure = exposure; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA' if clear else 'RGB'; r.filepath = path; t = time.time(); bpy.ops.render.render(write_still=True); print('rendered', os.path.basename(path), round(time.time() - t, 1), 's', flush=True)
PHONE = []          # where the glass of his phone is, in the room
