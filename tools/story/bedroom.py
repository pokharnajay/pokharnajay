"""The bedroom, at sunrise when he wakes, or with NIGHT=1 when he comes back to it. DAWN=1 is just before the sun."""
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from house import *; from him import Him; from shoot import shoot
DAWN = bool(os.environ.get('DAWN')); NIGHT = bool(os.environ.get('NIGHT')); OUT = bool(os.environ.get('LAMP_OUT'))
w, h, d = 4.2, 2.62, 2.8
shell(w, h, d, window=(1.18, 1.50, 1.25, 1.50)); planks(w, d); rug(-.35, .98, 2.5, 1.15, (.62, .57, .49))

# ---------- the bed, side on ----------
bx0, bx1, by0, by1, top = -1.90, .20, 1.24, 2.68, .37
box('bed base', (bx0 - .03, by0 + .02, .07), (bx1 + .03, by1 + .02, .165), OAK, .012)
for x in (bx0 + .12, bx1 - .12):
    for y in (by0 + .12, by1 - .1): box('leg', (x - .025, y - .025, 0), (x + .025, y + .025, .07), OAK_Z, .006)
mattress = slab('mattress', bx1 - bx0, by1 - by0, top - .165, .07, linen('sheet', (.79, .77, .73)), T(((bx0 + bx1) / 2, (by0 + by1) / 2, .165)), low=.03, high=.045, steps=8)
for i in range(58): x = -2.09 + i * .0415; box('slat', (x, d - .045, .165), (x + .031, d - .012, 1.02), OAK_Z, .004)
box('slat rail', (-2.10, d - .06, 1.02), (.315, d - .004, 1.045), OAK, .005)
SOFT = linen('pillow', (.80, .785, .75), 700)
pillow('pillow', .66, .44, SOFT, T((-1.66, 2.40, .50)) @ turn(90) @ Matrix.Rotation(math.radians(-50), 4, 'Y') @ Matrix.Rotation(math.radians(0), 4, 'X')); pillow('pillow', .66, .44, SOFT, T((-1.60, 1.70, .425)) @ turn(84) @ Matrix.Rotation(math.radians(12), 4, 'X'))
# ---------- him, and the duvet over him ----------
ROOM = 'sleep' if NIGHT else 'wake'; PLAN = json.load(open(os.environ['DAY'] + '/plan.json')); LAST = PLAN['wake']['stretch'][0] - 1; A, B = 78, 58
def blanket():
    """Every state of the duvet, one for each frame until it is off him: settled over him asleep, then drawn down the bed as he throws it."""
    path = f'{CACHE}/blanket-2.npy'
    if os.path.exists(path): return np.load(path)
    him = Him('wake'); him.move(0); hip, mid, t = -.95, 1.66, time.time(); X, Y = np.meshgrid(hip - .31 + np.linspace(0, 1, A) * 1.52, mid - .80 + np.linspace(0, 1, B) * 1.66, indexing='ij'); u, v = (X - X.min()) / 1.52, (Y - Y.min()) / 1.66
    o = grid('blanket', np.stack([X, Y, np.full(X.shape, top + .40) + .012 * np.sin(u * 17 + 2 * np.sin(v * 5)) + .012 * np.sin(v * 15 + 2 * np.sin(u * 4))], -1), bpy.data.materials.new('x')); g = o.vertex_groups.new(name='held'); g.add([int(i * B + j) for i in range(2) for j in range(B) if abs(Y[i, j] - mid) < .17], 1, 'ADD')
    e = bpy.data.objects.new('hand', None); C.objects.link(e); e.location = (hip - .31, mid, top + .40); bpy.context.view_layer.update(); k = o.modifiers.new('hand', 'HOOK'); k.object = e; k.vertex_group = 'held'; k.falloff_type = 'NONE'; k.matrix_inverse = e.matrix_world.inverted()
    floor = box('cloth floor', (-3, 0, -.06), (3, 3.2, .002), bpy.data.materials['x'], 0); back = box('cloth back', (-3, d - .05, 0), (3, d + .1, 1.4), bpy.data.materials['x'], 0); 
    coarse = []                             # his body without the arms, which lie on top, as a few thousand triangles
    for name, size in (('cloth', .030), ('skin', .022)):
        f = him.fixed[name]; cells, rep, inv = np.unique(np.round(f['rest'] / size).astype(int), axis=0, return_index=True, return_inverse=True); F_ = inv.ravel()[f['index'][(f['arm'][f['index']].max((1, 2)) < .35) & ((name == 'cloth') | (f['rest'][f['index']][:, :, 1].max(1) < .5))]]; F_ = F_[(F_[:, 0] != F_[:, 1]) & (F_[:, 1] != F_[:, 2]) & (F_[:, 0] != F_[:, 2])]; F_ = np.unique(F_, axis=0)
        me = bpy.data.meshes.new(name); me.from_pydata(him.get(him.frames[0]['parts'][name]).reshape(-1, 3)[rep].tolist(), [], F_.tolist()); c = bpy.data.objects.new('coarse ' + name, me); C.objects.link(c); coarse.append((name, rep, c))
    def body(i, t_): # his frame i, and t_ of the way to the next
        for name, rep, c in coarse: a, b = (him.get(him.frames[q_]['parts'][name]).reshape(-1, 3)[rep] for q_ in (i, i + 1)); c.data.vertices.foreach_set('co', (a + (b - a) * t_).astype('f4').ravel()); c.data.update()
    solid = [mattress, floor, back] + [c for *_, c in coarse]
    for c in solid: c.modifiers.new('collide', 'COLLISION'); c.collision.thickness_outer = .012; c.collision.cloth_friction = 8
    k = o.modifiers.new('cloth', 'CLOTH'); s_ = k.settings; s_.quality = 8; s_.mass = .5; s_.tension_stiffness = s_.compression_stiffness = 18; s_.shear_stiffness = 7; s_.bending_stiffness = 9; s_.air_damping = 3; s_.vertex_group_mass = 'held'; s_.pin_stiffness = 1; q = k.collision_settings; q.distance_min = .010; q.collision_quality = 4; q.use_self_collision = True; q.self_distance_min = .006; q.self_friction = 3
    SETTLE, EACH = 46, 3; k.point_cache.frame_start, k.point_cache.frame_end = 1, SETTLE + EACH * (LAST + 2); out = []
    heights = lambda x: np.interp(x, [-.31, -.05, .28, .50, .70], [.665, .67, .66, .60, .50]); keep = []
    def state(): me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); V_ = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', V_); return V_.reshape(-1, 3)
    for f in range(1, SETTLE + 1): k_ = min(1, f / 20); e.location.z = top + .40 + (heights(-.31) - top - .40) * k_; S.frame_set(f)
    for i in range(LAST + 1):
        for n_ in range(EACH):
            x0, x1 = (him.frames[q_]['edge'] for q_ in (max(0, i - 1), i)); x = x0 + (x1 - x0) * (n_ + 1) / EACH
            if i: body(i - 1, (n_ + 1) / EACH)
            e.location = (hip + x, mid, heights(x)); S.frame_set(SETTLE + i * EACH + n_ + 1)
        out.append(state()); i % 10 or print('duvet', i, round(time.time() - t, 1), 's', flush=True)
    np.save(path, np.array(out, 'f4')); print('duvet thrown', round(time.time() - t, 1), 's', flush=True); bpy.ops.wm.quit_blender() if os.environ.get('ONLY_CLOTH') else None
    for x in [o, e, floor, back] + [c for *_, c in coarse]: bpy.data.objects.remove(x)
    for c in [mattress]: c.modifiers.remove(c.modifiers['collide'])
    for p in him.parts.values(): bpy.data.objects.remove(p.o)
    S.frame_set(1); return np.load(path)
STATES = blanket(); duvet = puff(grid('duvet', STATES[-1].reshape(A, B, 3), linen('duvet', (.115, .185, .130), 800)), .042, 2)
def duvet_to(i, breath=0): V_ = STATES[i].copy(); V_[:, 2] += breath * .5 * np.exp(-((V_[:, 0] + 1.05) ** 2 + (V_[:, 1] - 1.66) ** 2) / .05); duvet.data.vertices.foreach_set('co', V_.ravel()); duvet.data.update()

# ---------- beside it: the alarm clock and his phone ----------
tx, ty, tz = -1.905, 1.02, .37
box('table top', (tx - .17, ty - .17, tz - .02), (tx + .17, ty + .17, tz), OAK, .008); box('shelf', (tx - .15, ty - .15, .13), (tx + .15, ty + .15, .145), OAK, .004); box('book', (tx - .10, ty - .11, .145), (tx + .09, ty + .10, .170), mat('cover', INKS[1], .6), .002); box('book', (tx - .09, ty - .10, .170), (tx + .07, ty + .10, .190), mat('cover', INKS[0], .6), .002)
for x in (-.145, .145):
    for y in (-.145, .145): box('leg', (tx + x - .012, ty + y - .012, 0), (tx + x + .012, ty + y + .012, tz - .02), OAK_Z, .004)
before = set(bpy.data.objects); clock = Matrix(); lathe('clock', [(0, 0), (.050, 0), (.054, .003), (.054, .038), (.050, .042), (0, .042)], SOOT, (0, 0, 0)).matrix_world = clock @ T((0, .02, .058)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
cylinder(.0475, .002, clock @ T((0, -.0228, .058)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), mat('dial', (.8, .79, .76), .4))
for a, l_, t_ in ((210, .025, .0045), (0, .037, .003)): o = box('hand', (-t_ / 2, -.001, -.004), (t_ / 2, .001, l_), SOOT, 0); o.matrix_world = clock @ T((0, -.0248, .058)) @ Matrix.Rotation(math.radians(a), 4, 'Y') @ T((0, 0, l_ / 2))
for x in (-.028, .028): cylinder(.005, .02, clock @ T((x, .02, .008)), SOOT, 16)
for x in (-.03, .03): o = ball('bell', (.021, .021, .015), SOOT, clock @ T((x, .02, .122)) @ Matrix.Rotation(x * 9, 4, 'Y'), 2)
CLOCK = list(set(bpy.data.objects) - before); bpy.context.view_layer.update(); REST = {o: o.matrix_world.copy() for o in CLOCK}
def clock_to(shake=0):
    for o in CLOCK: o.matrix_world = T((tx - .055, ty - .01, tz + abs(shake) * .006)) @ turn(14) @ Matrix.Rotation(shake * .10, 4, 'Y') @ REST[o]
clock_to(); phone(tx + .095, ty - .04, tz, 10, ROOM, .55 if NIGHT else .8)
# ---------- under the window ----------
cx, cy, cz = 1.12, d - .20, .46; box('chest', (cx - .52, cy - .19, .10), (cx + .52, cy + .18, cz), OAK, .008)
for q in (-.26, .26): box('front', (cx + q - .252, cy - .200, .115), (cx + q + .252, cy - .186, cz - .015), OAK, .004); cylinder(.010, .02, T((cx + q, cy - .208, .34)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), SOOT)
for x in (-.46, .46): box('leg', (cx + x - .015, cy - .15, 0), (cx + x + .015, cy - .12, .10), SOOT, .003); box('leg', (cx + x - .015, cy + .10, 0), (cx + x + .015, cy + .13, .10), SOOT, .003)
SHADE = mat('lamp shade', (.74, .70, .63), .5, Emission_Color=(1, .62, .32, 1), Emission_Strength=0); lx, ly = cx - .34, cy
lathe('lamp foot', [(0, 0), (.062, 0), (.064, .006), (.030, .016), (.020, .05), (.018, .15), (.0, .15)], CERAMIC, (lx, ly, cz)); lathe('lamp shade', [(.016, .145), (.118, .150), (.122, .156), (.112, .205), (.078, .245), (.030, .262), (0, .264)], SHADE, (lx, ly, cz))
box('book', (cx + .02, cy - .10, cz), (cx + .24, cy + .06, cz + .025), mat('cover', INKS[3], .6), .002); box('book', (cx + .04, cy - .09, cz + .025), (cx + .22, cy + .05, cz + .045), mat('cover', INKS[5], .6), .002)
plant((1.84, 2.02, 0), 1.2); lathe('cup', [(0, 0), (.026, 0), (.034, .004), (.040, .075), (.038, .075), (.032, .008), (0, .008)], GREEN_GLAZE, (cx + .36, cy, cz))

# ---------- on the walls ----------
def framed(x, z, fw, fh, art): box('frame', (x - fw / 2, d - .028, z - fh / 2), (x + fw / 2, d - .002, z + fh / 2), OAK_Z, .003); box('mount', (x - fw / 2 + .016, d - .031, z - fh / 2 + .016), (x + fw / 2 - .016, d - .027, z + fh / 2 - .016), mat('paper', (.80, .785, .75), .8), 0); art(x, z, d - .0335)
def arches(x, z, y):
    for k, (r_, c) in enumerate(((.145, (.012, .085, .045)), (.103, (.80, .785, .75)), (.083, (.36, .20, .10)), (.045, (.80, .785, .75)), (.028, (.012, .085, .045)))): p = [(r_ * math.cos(a), -.0004 * k, r_ * math.sin(a)) for a in np.linspace(0, math.pi, 48)] + [(-r_, -.0004 * k, -.14), (r_, -.0004 * k, -.14)]; obj('art', p, [tuple(range(len(p)))], mat('ink', c, .8), T((x, y, z - .02)), flat=True)
framed(-1.52, 1.78, .50, .66, arches); framed(-1.02, 1.68, .34, .44, lambda x, z, y: cylinder(.075, .001, T((x, y, z + .02)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), mat('sun ink', (.50, .20, .06), .8)))
tube('flex', [(-.2, 1.5, h), (-.2, 1.5, h - .42)], .0025, SOOT); GLOBE = mat('paper globe', (.80, .77, .70), .9, grain=(16, .3, .006), Emission_Color=(1, .75, .5, 1), Emission_Strength=.05); ball('globe', (.20, .20, .17), GLOBE, T((-.2, 1.5, h - .58)), 2)
SHEER = linen('sheer', (.82, .80, .76), 600, .0003, thin=.45); curtain(.37, .74, .03, 2.40, d - .14, 6, SHEER, 1); curtain(1.72, 2.07, .03, 2.40, d - .14, 6, SHEER, 2); tube('rail', [(.30, d - .14, 2.41), (2.14, d - .14, 2.41)], .008, SOOT)

# ---------- sunrise ----------
m = bpy.data.materials.new('dawn'); m.use_nodes = True; nt = m.node_tree; e = nt.nodes.new('ShaderNodeEmission'); t = nt.nodes.new('ShaderNodeTexCoord'); s = nt.nodes.new('ShaderNodeSeparateXYZ'); r_ = nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(t.outputs['UV'], s.inputs[0]); nt.links.new(s.outputs['Y'], r_.inputs[0]); nt.links.new(r_.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], nt.nodes['Material Output'].inputs['Surface']); e.inputs[1].default_value = 1.15
R = r_.color_ramp; R.elements[0].position, R.elements[0].color = .18, ((.02, .035, .085, 1) if NIGHT else (.80, .30, .16, 1) if DAWN else (1, .50, .20, 1)); R.elements[1].position, R.elements[1].color = .85, ((.004, .008, .028, 1) if NIGHT else (.07, .10, .26, 1) if DAWN else (.42, .60, .86, 1)); R.elements.new(.45).color = (.010, .020, .055, 1) if NIGHT else (.36, .20, .30, 1) if DAWN else (1, .74, .46, 1)
wx, wy, wz, ww, wh = 1.225, d + .42, 1.5, 1.62, 1.86; bpy.ops.mesh.primitive_plane_add(size=1, location=(wx, wy, wz), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; o.scale = (ww, wh, 1); o.data.materials.append(m); o.visible_shadow = False; o.visible_diffuse = False
for k, (z0, c, n_) in enumerate(((.47, (.30, .34, .40), (.010, .015, .030)), (.36, (.17, .23, .22), (.006, .010, .018)), (.24, (.055, .11, .075), (.003, .006, .008)))):   # hills outside
    r2 = np.random.default_rng(20 + k); xs = np.linspace(-.5, .5, 120); ys = z0 + sum(.045 / (j + 1) * np.sin(xs * (5 + j * 6) + r2.uniform(0, 6)) for j in range(5)); p = [(wx + x * ww, wy - .02 - k * .02, wz - wh / 2 + float(y) * wh) for x, y in zip(xs, ys)]; o = obj('hills', p + [(wx + ww / 2, wy - .02 - k * .02, wz - wh / 2), (wx - ww / 2, wy - .02 - k * .02, wz - wh / 2)], [tuple(range(len(p) + 2))], glow('hill', n_ if NIGHT else tuple(q * .22 for q in c) if DAWN else c, .9), flat=True); o.visible_shadow = False; o.visible_diffuse = False
if NIGHT:
    ball('moon', (.055, .001, .055), glow('moon', (.85, .90, 1), 5), T((wx + .30, wy - .03, wz + .50)), 2); sun((-.45, -.62, -.60), 2.2, (.50, .66, 1), 1.5); area('window', (1.18, d - .12, 1.5), (.0, .6, .4), (1.2, 1.45), 12, (.46, .62, 1)); sky((.14, .20, .38), .46); area('front', (-1.6, -4.2, 3.4), (0, 1.4, .9), (3.2, 2.4), 34, (.52, .63, 1))
    l_ = bpy.data.lights.new('lamp', 'POINT'); l_.energy = 0 if OUT else 26; l_.color = (1, .56, .24); l_.shadow_soft_size = .035; o = bpy.data.objects.new('lamp', l_); C.objects.link(o); o.location = (lx, ly, cz + .185); SHADE.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0 if OUT else 3.4
elif DAWN: sun((-.50, -.60, -.46), .8, (1, .50, .30), 2); area('window', (1.18, d - .12, 1.5), (.2, 0, .6), (1.2, 1.45), 9, (1, .62, .55)); sky((.36, .40, .66), .42); area('front', (-1.6, -4.2, 3.4), (0, 1.4, .9), (3.2, 2.4), 30, (.66, .68, 1))
else:
    sun((-.50, -.60, -.46), 16, (1, .62, .32), 1.2); area('window', (1.18, d - .12, 1.5), (.2, 0, .6), (1.2, 1.45), 30, (1, .80, .60)); sky((.86, .88, .95), .55); area('front', (-1.6, -4.2, 3.4), (0, 1.4, .9), (3.2, 2.4), 120, (1, .93, .85))
def move(f, him):
    i = him.frames.index(f); seg = f['seg']; at, n = PLAN[ROOM][seg]; k = i - at; w_ = PLAN['wake']; n_ = LAST
    if seg == 'sleep': n_ = w_['snooze'][0] - 1
    elif seg == 'snooze': n_ = i
    elif seg == 'rise': n_ = i
    elif seg == 'lie': n_ = w_['rise'][0] + w_['rise'][1] - 1 - k
    clock_to(float(os.environ.get('RING', 0))); duvet_to(n_, f.get('breath', 0)); return [duvet] if n_ < LAST else []
shoot(ROOM, move, lambda: [duvet], exposure=.5 if NIGHT else .15, margin=(.34, .12, .16, .14))
