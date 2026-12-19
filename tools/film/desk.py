"""The desk on the homepage, built at real product sizes and path traced.
   desk.py <folder with the screen pictures> <out prefix> <views> <width> <height> <samples>
   One unit is one metre; the desk top is z = 0 and the viewer looks along +y. """
import bpy, bmesh, json, math, os, sys, time, warnings
import numpy as np
from mathutils import Matrix, Vector
warnings.filterwarnings('ignore')
HERE = os.path.dirname(os.path.abspath(__file__))
PICS, OUT, VIEWS, W, H, SPP = sys.argv[1], sys.argv[2], [v for v in sys.argv[3].split(',') if v], int(sys.argv[4]), int(sys.argv[5]), int(sys.argv[6])
HOLES = bool(os.environ.get('HOLES'))       # leave the screens see-through, for the live ones behind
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
ALU = mat('aluminium', (.77, .78, .80), .27, 1, (2800, .10, .0001))
ALU_DARK = mat('aluminium in shade', (.46, .47, .49), .33, 1, (2800, .10, .0001))
GLASS = mat('black glass', (.0015, .0015, .0018), .045, Coat_Weight=1., Coat_Roughness=.02)
WELL = mat('key well', (.004, .004, .0045), .55)
KEY = mat('key', (.0075, .0075, .0082), .46, grain=(2600, .12, .0001))
RUBBER = mat('rubber', (.006, .006, .007), .62, grain=(1500, .15, .0001))
CABLE = mat('cable', (.016, .017, .018), .7, grain=(1100, .5, .0004))
TOP = mat('desk top', (.011, .012, .012), .36, grain=(700, .06, .0002), Coat_Weight=.12, Coat_Roughness=.22)
GLAZE = mat('glaze', (.004, .075, .036), .16, grain=(38, .05, .0015), Coat_Weight=1., Coat_Roughness=.035)
CLAY = mat('clay', (.36, .30, .25), .85, grain=(900, .4, .0003))
COFFEE = mat('coffee', (.012, .0042, .0016), .03)
PLASTIC = mat('white plastic', (.78, .79, .81), .38, grain=(2600, .10, .00012), Subsurface_Weight=.15, Subsurface_Scale=.002, Subsurface_Radius=(1, 1, 1))
BLUE = mat('blue light'); BLUE.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (0, .165, .61, 1); BLUE.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 14
def picture(path): return bpy.data.images.load(os.path.join(PICS, path))
def screen(name, path, power):
    """Lights the room with its picture. With HOLES the camera sees only the glass over it, and through it."""
    m = mat(name, (0, 0, 0), .06, Coat_Weight=.0); n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; b.inputs['Specular IOR Level'].default_value = .35
    t = n.new('ShaderNodeTexImage'); t.image = picture(path); t.interpolation = 'Cubic'; l.new(t.outputs['Color'], b.inputs['Emission Color'])
    v = n.new('ShaderNodeValue'); v.name = 'power'; v.outputs[0].default_value = power; l.new(v.outputs[0], b.inputs['Emission Strength'])
    if HOLES:
        ray = n.new('ShaderNodeLightPath'); hold = n.new('ShaderNodeHoldout'); mix = n.new('ShaderNodeMixShader')
        l.new(ray.outputs['Is Camera Ray'], mix.inputs[0]); l.new(b.outputs[0], mix.inputs[1]); l.new(hold.outputs[0], mix.inputs[2]); l.new(mix.outputs[0], n['Material Output'].inputs['Surface'])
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

# ---------- desk ----------
slab('desk', 2.3, .86, .032, .05, TOP, T((0, .02, -.032)), low=.006, high=.0045, steps=8)

# ---------- two 27-inch displays ----------
DISPLAYS = {}
def display(name, x, y, yaw, picture_path, power):
    base = T((x, y, 0)) @ turn(yaw); w, h, d = .6230, .3620, .0175; mid = .116 + h / 2; face = base @ T((0, -.012, mid)) @ UP
    slab(name + ' body', w, h, d, .0105, ALU, face @ T((0, 0, -d)), low=.0022, high=.0007)
    slab(name + ' glass', w - .0022, h - .0022, .0012, .0096, GLASS, face @ T((0, 0, -.0006)), low=.0001, high=.0003)
    sw, sh = .5967, .3357; DISPLAYS[name] = (face @ T((0, 0, .00075)), sw, sh); panel(name + ' picture', sw, sh, .0004, screen(name, picture_path, power), DISPLAYS[name][0])
    # the stand: one bent plate with a round hole for cables
    t, bend, lean, pts = .0078, .013, math.radians(4), []
    for k in range(9): a = k / 8 * (math.pi / 2 - lean); pts.append((.062 + bend * math.sin(a), bend * (1 - math.cos(a))))
    up = (math.sin(lean), math.cos(lean)); top = (pts[-1][0] + up[0] * .30, pts[-1][1] + up[1] * .30); line = [(-.106, 0), *pts, top]; norm = [(0, 1)] + [(-math.sin(k / 8 * (math.pi / 2 - lean)), math.cos(k / 8 * (math.pi / 2 - lean))) for k in range(9)] + [(-up[1], up[0])]
    e = .0011
    n = len(line)
    def inset(q): return [(a + q * p + (q if i == 0 else 0), b + q * r - (q if i == n - 1 else 0)) for i, ((a, b), (p, r)) in enumerate(zip(line, norm))] + [(a + (t - q) * p + (q if i == 0 else 0), b + (t - q) * r - (q if i == n - 1 else 0)) for i, ((a, b), (p, r)) in reversed(list(enumerate(zip(line, norm))))]
    rings = [(-.1035 + e * (1 - math.cos(a)), e * (1 - math.sin(a))) for a in [i / 4 * math.pi / 2 for i in range(5)]] + [(.1035 - e * (1 - math.cos(a)), e * (1 - math.sin(a))) for a in [i / 4 * math.pi / 2 for i in range(4, -1, -1)]]
    stand = loft(name + ' stand', [[(x0, py, pz + .0008) for py, pz in inset(q)] for x0, q in rings], ALU, base)
    cut(stand, cylinder(.027, .1, base @ T((0, .08, .085)) @ UP))
display('agent', -.44, .21, 8, 'agent.png', 1.25)
display('scenario', .44, .21, -8, 'scenario.png', .62)

# ---------- 16-inch laptop ----------
def laptop(x, y, open_to=113):
    base = T((x, y, .0016)); w, d, t = .3557, .2481, .0112
    body = slab('laptop body', w, d, t, .0125, ALU, base, low=.0042, high=.0006, steps=7)
    for sx in (-1, 1):
        for sy in (-1, 1): slab('foot', .022, .006, .003, .003, RUBBER, base @ T((sx * .13, sy * .105, -.0016)))
    u = .0190; kw, kd = 14.5 * u + .0032, 6 * .0187 + .0030; kc = (0, .0395); z = t
    slab('key well', kw, kd, .00025, .0035, WELL, base @ T((*kc, z - .0001)), low=.00002, high=.00008)
    rows = json.load(open(HERE + '/models/keys.json')); tex = KEY.copy(); tex.name = 'key letters'; n, l = tex.node_tree.nodes, tex.node_tree.links; im = n.new('ShaderNodeTexImage'); im.image = picture('keys.png'); l.new(im.outputs['Color'], n['Principled BSDF'].inputs['Emission Color']); n['Principled BSDF'].inputs['Emission Strength'].default_value = .85
    verts, faces = [], []; gap = .00255
    def key(cx, cy, w, h):
        k = len(verts); r = .0017; ring = [(0, 0), (0, .00105), (.00012, .0013), (.00045, .00142)]
        for q, hgt in ring: verts.extend([(cx + a, cy + b, z + hgt) for a, b in outline(w - 2 * q, h - 2 * q, r, 4)])
        m = 20
        for i in range(len(ring) - 1): faces.extend([(k + i * m + j, k + i * m + (j + 1) % m, k + (i + 1) * m + (j + 1) % m, k + (i + 1) * m + j) for j in range(m)])
        faces.append(tuple(range(k + (len(ring) - 1) * m, k + len(ring) * m)))
    for j, row in enumerate(rows):
        at = -14.5 * u / 2; cy = kc[1] + (2.5 - j) * .0187
        for i, units in enumerate(row):
            cx, kwide, kh = at + units * u / 2, units * u - gap, .0187 - gap
            if j == 5 and i >= len(row) - 3:
                half = (kh - .0007) / 2; low_y = cy - kh / 2 + half / 2
                key(cx, low_y, kwide, half)
                if i == len(row) - 2: key(cx, cy + kh / 2 - half / 2, kwide, half)
            else: key(cx, cy, kwide, kh)
            at += units * u
    obj('keys', verts, faces, tex, base, uv=lambda c: ((c.x + 14.5 * u / 2) / (14.5 * u), (c.y - kc[1] + 3 * .0187) / (6 * .0187)))
    slab('trackpad gap', .1606, .0991, .0002, .0052, WELL, base @ T((0, -.0698, z - .00012)), low=.00001, high=.00003)
    slab('trackpad', .1598, .0983, .0002, .0049, mat('trackpad', (.72, .73, .75), .30, .9, (2600, .05, .0001)), base @ T((0, -.0698, z - .00005)), low=.00001, high=.00012)
    holes, hf = [], []                          # speaker holes either side of the keys
    for sx in (-1, 1):
        for a in range(9):
            for b in range(46):
                cx, cy = sx * (kw / 2 + .0060 + a * .0021 + (b % 2) * .00105), kc[1] - kd / 2 + .0022 + b * (kd - .0044) / 45
                k = len(holes); holes += [(cx + .00052 * math.cos(q * math.pi / 4), cy + .00052 * math.sin(q * math.pi / 4), z + .00004) for q in range(8)]; hf.append(tuple(range(k, k + 8)))
    obj('speakers', holes, hf, WELL, base, flat=True)
    cut(body, cylinder(.016, .0032, base @ T((0, -d / 2 - .0121, t + .0002))))
    hinge = base @ T((0, d / 2 - .0052, t + .0006)); cylinder(.0036, .268, hinge @ Matrix.Rotation(math.pi / 2, 4, 'Y'), RUBBER)
    lh = .2450
    # local frame of the lid: x across, y up the screen, z out of the picture
    lid = hinge @ Matrix.Rotation(math.radians(180 - open_to), 4, 'X'); face = lid @ T((0, lh / 2 + .0012, 0))
    slab('lid', w, lh, .0042, .0125, ALU, face @ T((0, 0, -.0040)), low=.0016, high=.0005)
    slab('lid glass', w - .0030, lh - .0030, .0009, .0112, GLASS, face @ T((0, 0, -.0006)), low=.0001, high=.0003)
    sw, sh = .3440, .3440 * 1117 / 1728; at = face @ T((0, (lh - sh) / 2 - .0052, .00042)); panel('laptop picture', sw, sh, .0065, screen('laptop', 'calls.png', .62), at); DISPLAYS['laptop'] = (at, sw, sh)
    panel('notch', .0365, .0080, .0022, mat('notch', (0, 0, 0), 1, Specular_IOR_Level=0.), at @ T((0, sh / 2 - .0034, .00012)))
laptop(0, -.10)

# ---------- mug ----------
def mug(x, y, spin):
    base = T((x, y, 0)) @ turn(spin); R, Ht, th = .0415, .0940, .0040; prof = [(0, .0030), (R - .0105, .0030), (R - .0092, 0), (R - .0058, 0), (R - .0035, .0012), (R - .0012, .0050), (R, .0115)]
    prof += [(R, .0115 + (Ht - .0137) * i / 10) for i in range(1, 11)]
    for i in range(1, 8): a = i / 8 * math.pi; prof.append((R - th / 2 + th / 2 * math.cos(a), Ht - .0022 + .0022 * math.sin(a)))
    prof += [(R - th, Ht - .0030), (R - th, .0130), (R - th - .0020, .0085), (R - th - .0070, .0066), (0, .0062)]
    n = 128; v = [(r * math.cos(q / n * 2 * math.pi), r * math.sin(q / n * 2 * math.pi), z) for r, z in prof for q in range(n)]; f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(prof) - 1) for j in range(n)]
    body = obj('mug', v, f, GLAZE, base); body.data.materials.append(CLAY)
    for p in body.data.polygons:
        if p.center.z < .0026 and p.center.xy.length < R: p.material_index = 1
    # handle: a flattened strap that swells where it meets the wall
    path = [Vector(p) for p in ((R - .0030, 0, .0745), (R + .0120, 0, .0785), (R + .0265, 0, .0700), (R + .0300, 0, .0510), (R + .0240, 0, .0320), (R + .0105, 0, .0225), (R - .0030, 0, .0215))]
    def cr(p0, p1, p2, p3, t): return .5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)
    ext = [path[0] * 2 - path[1], *path, path[-1] * 2 - path[-2]]; line = [cr(*ext[i:i + 4], t / 10) for i in range(len(path) - 1) for t in range(10)] + [path[-1]]; rings = []
    for i, p in enumerate(line):
        d = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized(); side = Vector((0, 1, 0)); nrm = d.cross(side).normalized(); s = i / (len(line) - 1); swell = 1 + .55 * (math.exp(-s * 16) + math.exp(-(1 - s) * 16))
        rings.append([tuple(p + side * (.0070 * swell * math.copysign(abs(math.cos(q)) ** .8, math.cos(q))) + nrm * (.0036 * swell * math.copysign(abs(math.sin(q)) ** .8, math.sin(q)))) for q in [k / 28 * 2 * math.pi for k in range(28)]])
    loft('mug handle', rings, GLAZE, base)
    n = 96; rr = R - th; rings = [[(a * math.cos(q / n * 2 * math.pi), a * math.sin(q / n * 2 * math.pi), .0785 + b) for q in range(n)] for a, b in ((rr, .0014), (rr - .0006, .0006), (rr - .0016, .0001), (rr * .6, 0), (rr * .02, 0))]
    loft('coffee', rings, COFFEE, base, caps=(False, True))
mug(-.315, -.245, 205)

# ---------- mouse ----------
def mouse(x, y, spin):
    base = T((x, y, .0012)) @ turn(spin); w, l = .0571, .1135; rings = []
    def top(u, v): return .0052 + .0162 * (1 - abs(v * 1.02 + .10) ** 2.3) * (1 - .30 * abs(u) ** 2.6)
    out = outline(w, l, .0235, 14)
    for s, z0 in ((.955, 0), (.985, .0012), (1, .0034)): rings.append([(a * s, b * s, z0) for a, b in out])
    for k in range(14): s = math.cos(k / 14 * math.pi / 2) ** .55; rings.append([(a * s, b * s, .0034 + (top(a * s / w * 2, b * s / l * 2) - .0034) * math.sin(k / 14 * math.pi / 2 + .0001) ** .62) for a, b in out][:]) if k else None
    loft('mouse', rings, mat('mouse', (.80, .81, .83), .13, Coat_Weight=.8, Coat_Roughness=.03), base)
mouse(.262, -.205, -6)

# ---------- controller and console ----------
def model(name, look, size, axis, yaw, at, spin, squash={}):
    z = np.load(f'{HERE}/models/{name}.npz'); ids = sorted(int(k[1:]) for k in z.files if k[0] == 'v' and k[1:].isdigit()); a = -(float(z['turn']) if 'turn' in z.files else yaw); rot = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]]); P = {i: z[f'v{i}'] @ rot.T for i in ids}; 
    for i, q in squash.items(): P[i][:, 2] = P[i][:, 2].min() + (P[i][:, 2] - P[i][:, 2].min()) * q
    everything = np.concatenate(list(P.values())); lo, hi = everything.min(0), everything.max(0); k = size / (hi - lo)[axis]; mid = np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]]); print(name, 'real size', np.round((hi - lo) * k, 4))
    for i in ids:
        if i not in look: continue
        me = bpy.data.meshes.new(f'{name} {i}'); me.from_pydata(((P[i] - mid) * k).tolist(), [], z[f'f{i}'].tolist()); me.validate(); o = bpy.data.objects.new(me.name, me); C.objects.link(o); me.materials.append(look[i]); o.matrix_world = T(at) @ turn(spin)
        if f's{i}' in z.files:               # white grips, black centre, split exactly on the seam
            me.attributes.new('seam', 'FLOAT', 'POINT').data.foreach_set('value', z[f's{i}'])
        if f'u{i}' in z.files: me.uv_layers.new(name='uv').data.foreach_set('uv', z[f'u{i}'].ravel())
        bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38)); o.select_set(False)
def two_tone():
    m = PLASTIC.copy(); m.name = 'controller shell'; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; a = n.new('ShaderNodeAttribute'); a.attribute_name = 'seam'
    def ramp(lo, hi, size=.0012): r = n.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = -size; r.inputs['From Max'].default_value = size; r.inputs['To Min'].default_value = lo; r.inputs['To Max'].default_value = hi; l.new(a.outputs['Fac'], r.inputs['Value']); return r.outputs[0]
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; l.new(ramp(0, 1), mix.inputs['Factor']); mix.inputs['A'].default_value = (.78, .79, .81, 1); mix.inputs['B'].default_value = (.0055, .0055, .0065, 1); l.new(mix.outputs['Result'], b.inputs['Base Color']); l.new(ramp(.38, .46), b.inputs['Roughness']); l.new(ramp(.15, 0), b.inputs['Subsurface Weight']); return m
def printed(i):                             # the symbols on the buttons
    m = mat(f'mark {i}', (.05, .055, .065), .5); n, l = m.node_tree.nodes, m.node_tree.links; t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{HERE}/models/marks/{i}.png'); l.new(t.outputs['Color'], n['Principled BSDF'].inputs['Base Color']); l.new(t.outputs['Alpha'], n['Principled BSDF'].inputs['Alpha']); return m
GREY = mat('grey buttons', (.50, .52, .56), .34, Coat_Weight=.5, Coat_Roughness=.1); GLOSS = mat('gloss black', (.003, .003, .0035), .09, Coat_Weight=1., Coat_Roughness=.03)
model('controller', {75: two_tone(), 95: PLASTIC, 96: BLUE, 97: RUBBER, 98: RUBBER, 99: GREY, **{i: printed(i) for i in range(76, 85)}}, .160, 0, 0, (-.585, -.205, .0004), 14, {98: .74})
model('console', {101: ALU, 102: GLOSS, 103: PLASTIC, 104: BLUE, 105: ALU_DARK, 106: WELL}, .405, 2, 0, (.925, .12, 0), -4)

# ---------- two USB-C cables, laptop to displays ----------
for s in (-1, 1):
    px, py, pz = s * .3557 / 2, -.10 + .075, .0075; slab('plug', .0085, .0062, .019, .003, ALU, T((px + s * .0005, py, pz)) @ Matrix.Rotation(s * math.pi / 2, 4, 'Y'), low=.0006, high=.0006)
    tube('cable', [(px + s * .018, py, pz), (px + s * .045, py + .004, .0032), (px + s * .092, py + .075, .0026), (px + s * .16, py + .19, .0026), (s * .44, .31, .004), (s * .44, .37, .085), (s * .45, .34, .20)], .0021, CABLE)

# ---------- studio ----------
def area(name, at, look, size, power, color=(1, 1, 1)):
    d = bpy.data.lights.new(name, 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = size; d.energy = power; d.color = color; o = bpy.data.objects.new(name, d); C.objects.link(o); o.location = at; o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; return o
area('top', (0, .10, 1.75), (0, .02, 0), (1.9, .55), 15); area('left edge', (-1.75, .65, .75), (0, 0, .15), (.25, 1.5), 12, (.88, 1, .95)); area('right edge', (1.75, .75, .80), (0, 0, .15), (.25, 1.5), 12, (.95, 1, .98)); area('front', (-.7, -1.9, 1.25), (0, 0, .1), (1.7, .9), 5.5, (1, .975, .95)); area('controller', (-.95, -.15, .55), (-.585, -.2, .02), (.5, .3), 1.1); area('console', (1.5, -.75, .75), (.93, .05, .2), (.3, .7), 2.2)
wall = mat('wall', (0, 0, 0), 1, Emission_Color=(.04, .50, .27, 1)); n, l = wall.node_tree.nodes, wall.node_tree.links; t = n.new('ShaderNodeTexCoord'); q = n.new('ShaderNodeMapping'); q.inputs['Scale'].default_value = (.62, 1.05, 1); g = n.new('ShaderNodeTexGradient'); g.gradient_type = 'SPHERICAL'; p = n.new('ShaderNodeMath'); p.operation = 'POWER'; p.inputs[1].default_value = 1.9; k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.name = 'glow'; k.inputs[1].default_value = .17
for a, b in ((t.outputs['Object'], q.inputs['Vector']), (q.outputs['Vector'], g.inputs['Vector']), (g.outputs['Fac'], p.inputs[0]), (p.outputs[0], k.inputs[0]), (k.outputs[0], n['Principled BSDF'].inputs['Emission Strength'])): l.new(a, b)
bpy.ops.mesh.primitive_plane_add(size=24, location=(0, 1.7, .32), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(wall)
bpy.ops.mesh.primitive_plane_add(size=24, location=(0, 0, -.74)); bpy.context.object.data.materials.append(mat('floor', (.002, .0025, .0025), .8))
world = bpy.data.worlds.new('w'); S.world = world; world.use_nodes = True; world.node_tree.nodes['Background'].inputs[0].default_value = (.02, .04, .03, 1); world.node_tree.nodes['Background'].inputs[1].default_value = .12

# ---------- camera ----------
cam = bpy.data.cameras.new('camera'); co = bpy.data.objects.new('camera', cam); C.objects.link(co); S.camera = co; cam.dof.use_dof = True; cam.clip_start = .01
S.render.engine = 'CYCLES'; S.cycles.device = 'GPU'; S.cycles.samples = SPP; S.cycles.use_denoising = True; S.cycles.denoiser = 'OPENIMAGEDENOISE'; S.cycles.use_adaptive_sampling = True; S.cycles.adaptive_threshold = .02; S.cycles.denoising_use_gpu = True; S.cycles.max_bounces, S.cycles.glossy_bounces, S.cycles.diffuse_bounces = 6, 4, 3; S.render.use_persistent_data = True
S.render.resolution_x, S.render.resolution_y = W, H; S.render.film_transparent = HOLES; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = .25; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA' if HOLES else 'RGB'
cam.sensor_fit = 'HORIZONTAL'
TALL = H > W
def facing(name, fill, rise, lens=50, stop=8):
    """Square on to a screen: it fills this share of the width, its middle this far below the frame's middle (in frame heights)."""
    m, sw, sh = DISPLAYS[name]; d = sw / fill * lens / 36; mid = m @ Vector((0, 0, 0)); out = (m.to_3x3() @ Vector((0, 0, 1))).normalized(); return (mid + out * d, out, lens, stop, rise * H / W, 0, d)
def at(pos, look, lens, stop, rise=0, slide=0): pos, look = Vector(pos), Vector(look); return (pos, (pos - look).normalized(), lens, stop, rise * H / W, -slide, (pos - look).length)
# rise: how far below the middle the subject sits; slide: how far right of it. The words go in the space that leaves.
STOPS = {
    'desk': at((0, -2.95, .30), (0, .05, .235), 45, 8, .13), 'agent': facing('agent', .60, .165), 'scenario': facing('scenario', .60, .165), 'laptop': facing('laptop', .50, .165),
    'keys': at((-.20, -.60, .25), (-.015, -.085, .015), 46, 5.6, .05, .20), 'pad': at((-.62, -.72, .36), (-.580, -.200, .02), 66, 5.6, .03, -.17), 'mug': at((-.20, -.92, .15), (-.300, -.235, .052), 66, 5.6, .03, .15)}
if TALL: STOPS = {
    'desk': at((0, -2.45, .28), (0, .05, .22), 50, 8, .12), 'agent': facing('agent', .90, .09), 'scenario': facing('scenario', .90, .09), 'laptop': facing('laptop', .84, .09),
    'keys': at((0, -.52, .33), (0, -.085, .012), 50, 5.6, -.19), 'pad': at((-.60, -.60, .27), (-.585, -.205, .02), 52, 5.6, -.10), 'mug': at((-.26, -.70, .19), (-.312, -.245, .05), 52, 5.6, -.10)}
def shoot(stop):
    pos, out, lens, f, rise, slide, focus = stop; co.location = pos; co.rotation_euler = out.to_track_quat('Z', 'Y').to_euler(); cam.lens = lens; cam.dof.aperture_fstop = f; cam.dof.focus_distance = focus; cam.shift_y = rise; cam.shift_x = slide
if __name__ == '__main__':
    for v in VIEWS:
        shoot(STOPS[v]); S.render.filepath = f'{OUT}-{v}.png'; t0 = time.time(); bpy.ops.render.render(write_still=True); print('rendered', v, round(time.time() - t0, 1), 's')
