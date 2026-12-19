"""What every room of the house is made of: walls cut open at the front, oak, linen and plants."""
from kit import *
CACHE = os.environ.get('CACHE', '/tmp/story-cache'); os.makedirs(CACHE, exist_ok=True)
rnd = np.random.default_rng(11)

# ---------- materials ----------
PLASTER = mat('plaster', (.74, .71, .655), .9, grain=(55, .16, .002)); CUT = mat('cut wall', (.90, .885, .86), .75, grain=(160, .1, .0006)); WHITE = mat('white paint', (.80, .79, .77), .45)
SOOT = mat('black metal', (.008, .0085, .009), .38, .6); CERAMIC = mat('ceramic', (.74, .70, .64), .38, grain=(30, .12, .002), Coat_Weight=.4, Coat_Roughness=.2); GREEN_GLAZE = mat('green glaze', (.004, .075, .036), .16, grain=(38, .05, .0015), Coat_Weight=1., Coat_Roughness=.035)
def oak(name='oak', along='X', light=(.50, .325, .185), dark=(.30, .175, .09), rough=.42, scale=1):
    m = mat(name, light, rough, Coat_Weight=.12, Coat_Roughness=.3); n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; t = n.new('ShaderNodeTexCoord'); i = n.new('ShaderNodeObjectInfo'); q = n.new('ShaderNodeMapping'); k = [26 * scale] * 3; k['XYZ'.index(along)] = 1.5 * scale; q.inputs['Scale'].default_value = k
    off = n.new('ShaderNodeVectorMath'); off.operation = 'SCALE'; off.inputs[0].default_value = (37, 91, 53); l.new(i.outputs['Random'], off.inputs['Scale']); l.new(off.outputs[0], q.inputs['Location']); l.new(t.outputs['Object'], q.inputs['Vector'])
    x = n.new('ShaderNodeTexNoise'); x.inputs['Detail'].default_value = 7; x.inputs['Distortion'].default_value = .7; x.inputs['Scale'].default_value = 1; l.new(q.outputs[0], x.inputs['Vector']); r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = .30, .68; r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (*dark, 1), (*light, 1); l.new(x.outputs['Fac'], r.inputs['Fac'])
    h = n.new('ShaderNodeHueSaturation'); v = n.new('ShaderNodeMapRange'); v.inputs['To Min'].default_value, v.inputs['To Max'].default_value = .78, 1.18; l.new(i.outputs['Random'], v.inputs['Value']); l.new(v.outputs[0], h.inputs['Value']); l.new(r.outputs[0], h.inputs['Color']); l.new(h.outputs[0], b.inputs['Base Color'])
    k = n.new('ShaderNodeBump'); k.inputs['Strength'].default_value = .25; k.inputs['Distance'].default_value = .0012; l.new(x.outputs['Fac'], k.inputs['Height']); l.new(k.outputs[0], b.inputs['Normal']); return m
OAK, OAK_Y, OAK_Z = oak(), oak('oak, deep', 'Y'), oak('oak, upright', 'Z')
def linen(name, color, weave=900, depth=.0004, thin=0, sheen=.25):
    """Woven cloth; `thin` lets that much light through."""
    m = mat(name, color, .88, grain=(weave, .8, depth), Sheen_Weight=sheen, Sheen_Roughness=.5)
    if thin: n, l = m.node_tree.nodes, m.node_tree.links; t = n.new('ShaderNodeBsdfTranslucent'); t.inputs['Color'].default_value = (*color, 1); x = n.new('ShaderNodeMixShader'); x.inputs[0].default_value = thin; l.new(n['Principled BSDF'].outputs[0], x.inputs[1]); l.new(t.outputs[0], x.inputs[2]); l.new(x.outputs[0], n['Material Output'].inputs['Surface'])
    return m
def glow(name, color, power): return mat(name, (0, 0, 0), .6, Emission_Color=(*color, 1), Emission_Strength=power)

# ---------- shapes ----------
def box(name, lo, hi, m, bevel=.004):
    lo, hi = Vector(lo), Vector(hi); bpy.ops.mesh.primitive_cube_add(size=1, location=(lo + hi) / 2); o = bpy.context.object; o.name = name; o.scale = hi - lo; bpy.ops.object.transform_apply(location=False, scale=True); o.data.materials.append(m)
    if bevel: b = o.modifiers.new('edge', 'BEVEL'); b.width = bevel; b.segments = 3; bpy.ops.object.shade_smooth_by_angle(angle=.7)
    return o
def lathe(name, profile, m, at, sides=72, smooth=1.1):
    """Turned on a wheel: profile is (radius, height)."""
    o = loft(name, [[(r * math.cos(a), r * math.sin(a), z) for a in np.arange(sides) / sides * 2 * math.pi] for r, z in profile], m, T(at)); return o
def grid(name, P, m, at=None, closed=False):
    a, b = P.shape[:2]; f = [(i * b + j, i * b + (j + 1) % b, ((i + 1) % a) * b + (j + 1) % b, ((i + 1) % a) * b + j) for i in range(a - 1) for j in range(b if closed else b - 1)]
    me = bpy.data.meshes.new(name); me.from_pydata(P.reshape(-1, 3).tolist(), [], f); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); o = bpy.data.objects.new(name, me); C.objects.link(o); me.materials.append(m); o.matrix_world = at or Matrix(); return o

# ---------- cloth, simulated once and kept ----------
def settle(name, o, colliders, frames, pressure=0, gravity=1, mass=.35, bend=2.5, stiff=22, self_gap=.006):
    path = f'{CACHE}/{name}.npy'
    if os.path.exists(path): o.data.vertices.foreach_set('co', np.load(path).ravel()); o.data.update(); return o
    t = time.time(); mods = [(c, c.modifiers.new('collide', 'COLLISION')) for c in colliders]
    for c, _ in mods: c.collision.thickness_outer = .008; c.collision.cloth_friction = 12
    k = o.modifiers.new('cloth', 'CLOTH'); s = k.settings; s.quality = 7; s.mass = mass; s.tension_stiffness = s.compression_stiffness = stiff; s.shear_stiffness = stiff * .4; s.bending_stiffness = bend; s.air_damping = 2; s.effector_weights.gravity = gravity
    if pressure: s.use_pressure = True; s.uniform_pressure_force = pressure
    q = k.collision_settings; q.use_collision = bool(colliders); q.distance_min = .006; q.collision_quality = 3; q.use_self_collision = True; q.self_distance_min = self_gap; k.point_cache.frame_start, k.point_cache.frame_end = 1, frames
    for f in range(1, frames + 1): S.frame_set(f)
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', v); o.modifiers.remove(k); o.data.vertices.foreach_set('co', v); o.data.update(); np.save(path, v.reshape(-1, 3)); S.frame_set(1)
    for c, x in mods: c.modifiers.remove(x)
    print('settled', name, round(time.time() - t, 1), 's', flush=True); return o
def puff(o, thick, levels=1):
    if thick: s = o.modifiers.new('thick', 'SOLIDIFY'); s.thickness = thick; s.offset = 1
    d = o.modifiers.new('smooth', 'SUBSURF'); d.levels = d.render_levels = levels; o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool)); return o
def pillow(name, w, h, m, at, fill=9):
    """Two sheets sewn at the edge and blown up, so it creases like a real one."""
    a, b = 44, 30; xs, ys = np.linspace(-w / 2, w / 2, a), np.linspace(-h / 2, h / 2, b); top = np.array([[(x * (1 - .05 * (2 * y / h) ** 2), y * (1 - .06 * (2 * x / w) ** 2), .004 * (1 - (2 * x / w) ** 6) * (1 - (2 * y / h) ** 6)) for y in ys] for x in xs]).reshape(-1, 3); idx = np.arange(a * b).reshape(a, b); edge = np.zeros((a, b), bool); edge[[0, -1]] = edge[:, [0, -1]] = True
    low = idx + a * b; low[edge] = idx[edge]; keep = np.concatenate([np.arange(a * b), (idx + a * b)[~edge]]); new = np.zeros(2 * a * b, int); new[keep] = np.arange(len(keep)); V_ = np.concatenate([top, top * [1, 1, -1]])[keep]; F = [(g[i, j], g[i + 1, j], g[i + 1, j + 1], g[i, j + 1])[::d] for g, d in ((new[idx], 1), (new[low], -1)) for i in range(a - 1) for j in range(b - 1)]
    me = bpy.data.meshes.new(name); me.from_pydata(V_.tolist(), [], [tuple(int(x) for x in f) for f in F]); o = bpy.data.objects.new(name, me); C.objects.link(o); me.materials.append(m); settle(name, o, [], 26, pressure=fill, gravity=0, mass=.2, bend=.6, stiff=30); puff(o, 0); o.matrix_world = at; return o

# ---------- the shell ----------
def shell(w, h, d, wall=.13, slab_=.17, window=None, plaster=PLASTER):
    """A room seen through its missing front wall. window: (x, z, width, height) in the back wall."""
    x = w / 2; box('floor slab', (-x - wall, 0, -slab_), (x + wall, d + wall, -.022), CUT, .006); box('ceiling', (-x - wall, 0, h), (x + wall, d + wall, h + slab_), CUT, .006)
    for s in (-1, 1): box('side wall', (min(s * x, s * (x + wall)), 0, -.03), (max(s * x, s * (x + wall)), d + wall, h + .01), CUT, .005); box('side plaster', (min(s * x, s * (x - .004)), .012, 0), (max(s * x, s * (x - .004)), d, h), plaster, 0)
    if window:
        a, b, ww, wh = window; L, R, B, U = a - ww / 2, a + ww / 2, b - wh / 2, b + wh / 2
        for lo, hi in (((-x, d, 0), (L, d + wall, h)), ((R, d, 0), (x, d + wall, h)), ((L, d, 0), (R, d + wall, B)), ((L, d, U), (R, d + wall, h))): box('back wall', lo, hi, plaster, 0)
        f = .045
        for lo, hi in (((L, d + .02, B), (L + f, d + .085, U)), ((R - f, d + .02, B), (R, d + .085, U)), ((L, d + .02, U - f), (R, d + .085, U)), ((L, d + .02, B), (R, d + .085, B + f)), ((a - f / 2, d + .025, B), (a + f / 2, d + .08, U))): box('window frame', lo, hi, OAK_Z, .004)
        box('sill', (L - .05, d - .09, B - .03), (R + .05, d + .05, B), OAK, .006)
    else: box('back wall', (-x, d, 0), (x, d + wall, h), plaster, 0)
    for lo, hi in (((-x, d - .014, 0), (x, d, .085)), ((-x, .012, 0), (-x + .014, d, .085)), ((x - .014, .012, 0), (x, d, .085))): box('skirting', lo, hi, WHITE, .003)
def planks(w, d, width=.145, gap=.0022):
    r = np.random.default_rng(4); n = int(math.ceil(w / width))
    for i in range(n):
        x0, x1, y = -w / 2 + i * width, min(w / 2, -w / 2 + (i + 1) * width), -float(r.uniform(0, 1.3))
        while y < d:
            e = y + float(r.uniform(1.1, 1.9)); a, b = max(y, .004), min(e, d); y = e
            if b - a > .02: box('plank', (x0 + gap / 2, a + gap / 2, -.022), (x1 - gap / 2, b - gap / 2, 0), OAK_Y, .0022)
def curtain(x0, x1, z0, z1, y, folds, m, seed=0):
    r = np.random.default_rng(seed); u = np.linspace(0, 1, folds * 18); t = np.linspace(0, 1, 40); ph = np.cumsum(r.uniform(.75, 1.25, len(u))); ph = ph / ph[-1] * folds * 2 * math.pi; amp = np.interp(u, np.linspace(0, 1, folds + 1), r.uniform(.6, 1.25, folds + 1))
    P = np.array([[(x0 + (x1 - x0) * uu + .006 * math.sin(p * 2 + tt * 3), y + .036 * a * (.55 + .45 * tt) * math.sin(p + .5 * tt * math.sin(uu * 9)), z1 + (z0 - z1) * tt) for tt in t] for uu, p, a in zip(u, ph, amp)]); o = grid('curtain', P, m); puff(o, .0012); return o
def rug(x, y, w, d, color, pile=.016, n=170000):
    slab('rug', w, d, .008, .03, linen('rug back', color), T((x, y, .001))); r = np.random.default_rng(2); px, py = r.uniform(-w / 2 + .006, w / 2 - .006, n), r.uniform(-d / 2 + .006, d / 2 - .006, n); lean = r.normal(0, .0052, (n, 2)); R = np.stack([np.stack([x + px, y + py, np.full(n, .007)], 1), np.stack([x + px + lean[:, 0] * .4, y + py + lean[:, 1] * .4, np.full(n, .007 + pile * .6)], 1), np.stack([x + px + lean[:, 0], y + py + lean[:, 1], .007 + pile * r.uniform(.8, 1.05, n)], 1)], 1)
    hc = bpy.data.hair_curves.new('pile'); hc.add_curves([3] * n); hc.points.foreach_set('position', R.astype('f4').ravel()); (hc.attributes.get('radius') or hc.attributes.new('radius', 'FLOAT', 'POINT')).data.foreach_set('value', np.full(n * 3, .0011, 'f4')); o = bpy.data.objects.new('pile', hc); C.objects.link(o); hc.materials.append(mat('wool', color, .9, Sheen_Weight=.3)); return o

# ---------- things ----------
def plant(at, height=1.25, leaves=26, pot=CERAMIC, seed=3, size=.20):
    r = np.random.default_rng(seed); lathe('pot', [(.0, .0), (.105, 0), (.118, .006), (.150, .235), (.150, .247), (.138, .247), (.130, .205), (.0, .205)], pot, at); lathe('soil', [(0, .2), (.131, .207), (0, .212)], mat('soil', (.018, .011, .007), .95, grain=(120, 1, .006)), at)
    LEAF = mat('leaf', (.022, .085, .026), .32, grain=(45, .15, .002), Coat_Weight=.35, Coat_Roughness=.18); STEM = mat('stem', (.10, .075, .04), .7)
    for k in range(3):
        a = k * 2.1 + .4; tip = Vector((math.cos(a) * .17, math.sin(a) * .17, height * (.8 + .2 * r.random()))); pts = [Vector((math.cos(a) * .02, math.sin(a) * .02, .2)), Vector((math.cos(a) * .05, math.sin(a) * .05, .2 + height * .38)), tip]; tube('stem', [Vector(at) + p for p in pts], .0065, STEM)
        for j in range(leaves // 3):
            t = .22 + .78 * j / (leaves // 3 - 1); p = pts[0].lerp(pts[1], t * 2) if t < .5 else pts[1].lerp(pts[2], t * 2 - 1); az = j * 2.4 + a + r.uniform(-.3, .3); up = .25 + .75 * t + r.uniform(-.1, .1); L = size * r.uniform(.8, 1.15) * (1.1 - .35 * t); W = L * .46; n, q = 15, 9; V_ = []
            for i in range(n):
                s = i / (n - 1); half = W / 2 * math.sin(math.pi * s ** .82) ** .75 * (1 - .12 * s)
                for jj in range(q): c = jj / (q - 1) * 2 - 1; V_.append((s * L, c * half, -.55 * L * s * s * (1 - .35 * up) + .16 * half * c * c * 2 + .004 * math.sin(s * 14) * abs(c)))
            o = grid('leaf', np.array(V_).reshape(n, q, 3), LEAF, T(Vector(at) + p) @ Matrix.Rotation(az, 4, 'Z') @ Matrix.Rotation(-up * 1.05, 4, 'Y') @ T((.02, 0, 0))); puff(o, .0012)
            tube('stalk', [Vector(at) + p, o.matrix_world @ Vector((.01, 0, 0))], .0022, LEAF, 4)

def ball(name, size, m, at, e=2.6, n=40):
    """A rounded pebble: a superellipsoid, half-sizes in metres."""
    P = []
    f = lambda v, q: math.copysign(abs(v) ** (2 / q), v)
    for i in range(n + 1):
        a = -math.pi / 2 + math.pi * i / n
        P.append([(size[0] * f(math.cos(a), e) * f(math.cos(b), e), size[1] * f(math.cos(a), e) * f(math.sin(b), e), size[2] * f(math.sin(a), e)) for b in np.arange(2 * n) / (2 * n) * 2 * math.pi])
    return grid(name, np.array(P), m, at, closed=True)

# ---------- furniture and small things ----------
INKS = [(.012, .085, .045), (.42, .17, .06), (.62, .57, .48), (.035, .05, .085), (.50, .33, .10), (.74, .71, .65), (.10, .028, .02), (.055, .14, .10)]
def books(x, y, z, width, seed=0, height=.21):
    r = np.random.default_rng(seed); at = x
    while at < x + width - .02:
        t_, hh, dd = r.uniform(.014, .036), height * r.uniform(.78, 1.08), r.uniform(.12, .155); c = INKS[r.integers(len(INKS))]; o = box('book', (at, y - dd, z), (at + t_ - .001, y, z + hh), mat('cover', c, .6, grain=(700, .2, .0003)), .0015)
        box('title', (at + t_ * .3, y - dd - .0006, z + hh * .55), (at + t_ * .65, y - dd + .001, z + hh * .85), mat('foil', (.70, .62, .42), .4), 0) if r.random() > .4 else None
        at += t_
def shelf(x0, x1, y, z, depth=.2): box('shelf', (x0, y - depth, z - .026), (x1, y, z), OAK, .004); [box('bracket', (x - .006, y - depth * .8, z - .036), (x + .006, y, z - .026), SOOT, .001) for x in (x0 + .12, x1 - .12)]
def window(x, y, z, ww, wh, sky_, hills, power=1.15, moon=None):
    """What is outside: a sky that changes toward the top, and soft hills, only as big as the window."""
    m = bpy.data.materials.new('outside'); m.use_nodes = True; nt = m.node_tree; e = nt.nodes.new('ShaderNodeEmission'); t = nt.nodes.new('ShaderNodeTexCoord'); s = nt.nodes.new('ShaderNodeSeparateXYZ'); r = nt.nodes.new('ShaderNodeValToRGB'); e.inputs[1].default_value = power
    for a, b in ((t.outputs['UV'], s.inputs[0]), (s.outputs['Y'], r.inputs[0]), (r.outputs[0], e.inputs[0]), (e.outputs[0], nt.nodes['Material Output'].inputs['Surface'])): nt.links.new(a, b)
    R = r.color_ramp; R.elements[0].position, R.elements[1].position = .18, .85; R.elements[0].color, R.elements[1].color = (*sky_[0], 1), (*sky_[2], 1); R.elements.new(.45).color = (*sky_[1], 1); hide = lambda o: (setattr(o, 'visible_shadow', False), setattr(o, 'visible_diffuse', False))
    bpy.ops.mesh.primitive_plane_add(size=1, location=(x, y, z), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; o.scale = (ww, wh, 1); o.data.materials.append(m); hide(o)
    for k, (z0, c) in enumerate(zip((.47, .36, .24), hills)): r2 = np.random.default_rng(20 + k); xs = np.linspace(-.5, .5, 120); ys = z0 + sum(.045 / (j + 1) * np.sin(xs * (5 + j * 6) + r2.uniform(0, 6)) for j in range(5)); yy = y - .02 - k * .02; p = [(x + a * ww, yy, z - wh / 2 + float(b) * wh) for a, b in zip(xs, ys)]; hide(obj('hills', p + [(x + ww / 2, yy, z - wh / 2), (x - ww / 2, yy, z - wh / 2)], [tuple(range(len(p) + 2))], glow('hill', c, .9), flat=True))
    if moon: hide(ball('moon', (.055, .001, .055), glow('moon', (.85, .90, 1), 5), T((x + moon[0], y - .03, z + moon[1])), 2))
def bulb(at, power, color=(1, .58, .28), size=.03): d = bpy.data.lights.new('bulb', 'POINT'); d.energy = power; d.color = color; d.shadow_soft_size = size; o = bpy.data.objects.new('bulb', d); C.objects.link(o); o.location = at; return o
def pendant(x, y, z, top, r_, m, power, lit=(1, .62, .32)):
    tube('flex', [(x, y, top), (x, y, z + r_ * .75)], .0025, SOOT); lathe('dome', [(.018, r_ * .78), (.03, r_ * .74), (r_ * .55, r_ * .62), (r_ * .88, r_ * .34), (r_, 0), (r_ * .985, .0005), (r_ * .86, r_ * .33), (r_ * .53, r_ * .60), (.02, r_ * .70)], m, (x, y, z)); ball('bulb glass', (.028, .028, .034), glow('warm bulb', lit, 18), T((x, y, z + r_ * .30)), 2)
    if power: bulb((x, y, z + r_ * .12), power, lit)
def chair(at, yaw, seat=.45, m=None):
    """A bent-wood cafe chair, facing the viewer at yaw 0."""
    m = m or OAK_Z; M_ = T(at) @ turn(yaw); lathe('seat', [(0, seat - .022), (.185, seat - .022), (.200, seat - .016), (.203, seat - .006), (.195, seat), (.16, seat - .004), (0, seat - .009)], m, (0, 0, 0)).matrix_world = M_; q = lambda pts, r_: setattr(tube('bent wood', pts, r_, m), 'matrix_world', M_)
    for s in (-1, 1): q([(s * .125, -.135, seat - .02), (s * .165, -.185, 0)], .0135); q([(s * .13, .135, seat - .02), (s * .165, .20, 0)], .0135)
    q([(-.165, .115, seat - .02), (-.178, .175, seat + .18), (-.15, .205, seat + .37), (0, .215, seat + .43), (.15, .205, seat + .37), (.178, .175, seat + .18), (.165, .115, seat - .02)], .0135); q([(-.105, .15, seat - .01), (-.112, .185, seat + .16), (-.075, .205, seat + .29), (0, .21, seat + .325), (.075, .205, seat + .29), (.112, .185, seat + .16), (.105, .15, seat - .01)], .0095); q([(.145 * math.cos(a), .145 * math.sin(a), seat - .17) for a in np.linspace(0, 2 * math.pi, 13)], .0075)
def cup(at, m, r_=.040, hh=.072, drink=None, saucer=False, handle=0):
    z = .012 if saucer else 0; M_ = T(at) @ turn(handle); parts = [lathe('cup', [(0, z), (r_ * .55, z), (r_ * .72, z + .004), (r_, z + hh * .45), (r_ * 1.04, z + hh), (r_ * .97, z + hh), (r_ * .92, z + hh * .5), (0, z + .008)], m, (0, 0, 0)), tube('handle', [(r_ * .95, 0, z + hh * .80), (r_ * 1.55, 0, z + hh * .72), (r_ * 1.5, 0, z + hh * .34), (r_ * .9, 0, z + hh * .26)], .0042, m)]
    if drink: parts.append(lathe('drink', [(0, z + hh * .84), (r_ * .985, z + hh * .84), (r_ * .985, z + hh * .835)], mat('drink', drink, .12), (0, 0, 0)))
    if saucer: parts.append(lathe('saucer', [(0, 0), (.035, 0), (.062, .007), (.074, .013), (.073, .0145), (.058, .010), (0, .006)], m, (0, 0, 0)))
    for o in parts: o.matrix_world = M_ @ o.matrix_world
    return parts
def words(text, x, y, z, size, m, font='/System/Library/Fonts/Supplemental/Futura.ttc', align='LEFT'):
    c = bpy.data.curves.new('words', 'FONT'); c.body = text; c.size = size; c.align_x = align; c.extrude = .0004
    if os.path.exists(font): c.font = bpy.data.fonts.load(font)
    o = bpy.data.objects.new('words', c); C.objects.link(o); c.materials.append(m); o.matrix_world = T((x, y, z)) @ Matrix.Rotation(math.pi / 2, 4, 'X'); return o
DAY_HILLS = [(.30, .34, .40), (.17, .23, .22), (.055, .11, .075)]; NIGHT_HILLS = [(.010, .015, .030), (.006, .010, .018), (.003, .006, .008)]
def phone(x, y, z, yaw, hour, power=.8):
    """His phone on its little stand, awake: the page lights it up when an agent writes."""
    lathe('phone stand', [(0, 0), (.034, 0), (.036, .002), (.036, .005), (.034, .007), (0, .007)], SOOT, (x, y + .024, z)); tube('phone arm', [(x, y + .030, z + .006), (x, y + .030, z + .06), (x, y + .022, z + .105)], .0055, SOOT)
    at = T((x, y, z + .108)) @ turn(yaw) @ Matrix.Rotation(math.radians(78), 4, 'X'); slab('phone', .0735, .149, .0082, .0125, mat('phone edge', (.10, .105, .11), .3, Metallic=1.), at, low=.002, high=.002)
    m = mat('phone glass', (.003, .003, .004), .12, Coat_Weight=.6, Emission_Strength=power); n, l = m.node_tree.nodes, m.node_tree.links; t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f"{os.environ['PICS']}/phone-{hour}.png"); l.new(t.outputs['Color'], n['Principled BSDF'].inputs['Emission Color'])
    w, h = .0695, .145; panel('phone screen', w, h, .0105, m, at @ T((0, 0, .0084))); PHONE[:] = [tuple(at @ Vector((sx * w / 2, sy * h / 2, .0084))) for sx, sy in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
