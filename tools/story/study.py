"""Late morning: at work. PICS holds the pictures on his screens; see shoot.py for what to ask for."""
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from house import *; from shoot import shoot
PICS = os.environ['PICS']; HOLES = bool(os.environ.get('HOLES'))
w, h, d = 4.2, 2.62, 2.8; GREEN = mat('green plaster', (.040, .125, .080), .88, grain=(55, .16, .002))
shell(w, h, d, plaster=GREEN); planks(w, d); rug(0, 1.15, 2.6, 1.5, (.66, .62, .54))
# the desk as built for the close-ups, every screen and cable on it, set against the back wall
src = open(f'{HERE}/../film/desk.py').read(); part = lambda a, b: src[src.index(a):src.index(b)]
before = set(bpy.data.objects); HERE_ = HERE; HERE = f'{HERE_}/../film'; DY = 2.28
exec(part("ALU = mat('aluminium'", '# ---------- shapes')); exec(part('# ---------- desk ----------', '# ---------- studio ----------')); HERE = HERE_
MOVE = T((0, DY, .745)); bpy.context.view_layer.update()
for o in set(bpy.data.objects) - before: o.matrix_world = MOVE @ o.matrix_world
GLASS_AT = {k: [tuple(MOVE @ at @ Vector((x * sw / 2, y * sh / 2, 0))) for x, y in ((-1, 1), (1, 1), (1, -1), (-1, -1))] for k, (at, sw, sh) in DISPLAYS.items()}
bpy.data.objects['desk'].data.materials[0] = OAK
for x in (-1.02, 1.02):
    for y in (-.30, .34): box('desk leg', (x - .022, DY + y - .022, 0), (x + .022, DY + y + .022, .713), OAK_Z, .004)
box('rail', (-1.02, DY + .33, .62), (1.02, DY + .35, .713), OAK, .003)

phone(-.87, DY - .14, .745, 12, 'work')

# ---------- his chair ----------
MESH = mat('mesh back', (.012, .013, .013), .7, Alpha=.82); FRAME = mat('chair frame', (.014, .015, .015), .42); before = set(bpy.data.objects); M = Matrix()
slab('seat', .50, .47, .062, .12, linen('seat', (.016, .018, .018), 700), M @ T((0, -.10, .405)), low=.02, high=.028, steps=8)
B = []
for i in range(26):
    t = i / 25; half = .215 + .035 * math.sin(t * math.pi * .9) - .03 * t ** 6; B.append([(u * half, .155 + .05 * t + .035 * math.sin(t * 5) * .4 + .045 * u * u * -1, .50 + t * .50) for u in np.linspace(-1, 1, 22)])
B = np.array(B); puff(grid('back', B, MESH, M), .004); ring = np.concatenate([B[0, 2:-2], B[2:-2, -1], B[-1, 2:-2][::-1], B[2:-2, 0][::-1]]); ring = np.array([np.mean([ring[(i + k) % len(ring)] for k in range(-2, 3)], 0) for i in range(len(ring))]); a_ = np.arange(12) / 12 * 2 * math.pi
tan = np.roll(ring, -1, 0) - np.roll(ring, 1, 0); tan /= np.linalg.norm(tan, axis=1)[:, None]; n1 = np.cross(tan, [0, 1, 0]); n1 /= np.linalg.norm(n1, axis=1)[:, None]; n2 = np.cross(tan, n1); tubes = ring[:, None] + .011 * (np.cos(a_)[None, :, None] * n1[:, None] + np.sin(a_)[None, :, None] * n2[:, None]); grid('back rim', np.concatenate([tubes, tubes[:1]]), FRAME, M, closed=True)
tube('spine', [(0, .12, .37), (0, .235, .48), (0, .245, .72)], .020, FRAME).matrix_world = M; cylinder(.026, .26, M @ T((0, -.06, .27)), ALU)
for k in range(5): a = k * 2 * math.pi / 5 + .3; c_, s_ = math.cos(a), math.sin(a); tube('foot', [(0, -.06, .13), (c_ * .15, -.06 + s_ * .15, .115), (c_ * .31, -.06 + s_ * .31, .075)], .017, ALU).matrix_world = M; cylinder(.028, .036, M @ T((c_ * .31, -.06 + s_ * .31, .029)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X'), FRAME, 28)
for s in (-1, 1): tube('arm post', [(s * .22, -.02, .42), (s * .285, -.02, .46), (s * .29, -.03, .62)], .013, FRAME).matrix_world = M; slab('arm pad', .075, .24, .022, .03, FRAME, M @ T((s * .29, -.07, .625)), low=.006, high=.009)
CHAIR = list(set(bpy.data.objects) - before); bpy.context.view_layer.update(); REST = {o: o.matrix_world.copy() for o in CHAIR}
def chair_to(yaw, back):
    for o in CHAIR: o.matrix_world = T((0, DY - .50 + back, 0)) @ turn(180 + math.degrees(yaw)) @ REST[o]
chair_to(0, 0)

# ---------- round the room ----------
shelf(-1.98, -1.02, d, 1.62); books(-1.93, d - .012, 1.62, .52, 1); lathe('vase', [(0, 0), (.04, 0), (.066, .05), (.060, .12), (.028, .165), (.034, .19), (.026, .19), (0, .02)], CERAMIC, (-1.22, d - .1, 1.62))
shelf(-1.98, -1.02, d, 2.02); books(-1.66, d - .012, 2.02, .56, 5, .19); lathe('bowl', [(0, 0), (.04, 0), (.09, .05), (.10, .085), (.094, .085), (.08, .05), (0, .012)], GREEN_GLAZE, (-1.83, d - .1, 2.02))
def poster(x, z, pw, ph, c, f): box('frame', (x - pw / 2, d - .026, z - ph / 2), (x + pw / 2, d - .002, z + ph / 2), OAK_Z, .003); box('print', (x - pw / 2 + .014, d - .029, z - ph / 2 + .014), (x + pw / 2 - .014, d - .025, z + ph / 2 - .014), mat('paper', c, .8), 0); f(x, z, d - .031)
poster(1.30, 1.86, .46, .62, (.78, .76, .71), lambda x, z, y: [cylinder(r_, .001, T((x + a, y - .0004 * k, z + b)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), mat('ink', c, .8)) for k, (a, b, r_, c) in enumerate(((-.05, .07, .105, INKS[0]), (.07, -.06, .085, INKS[1]), (-.06, -.15, .05, INKS[4])))])
poster(1.74, 1.78, .30, .40, INKS[1], lambda x, z, y: words('make\nit run\nitself', x - .105, y, z + .07, .062, mat('paper ink', (.80, .78, .73), .8)))
plant((-1.72, 2.10, 0), 1.35, seed=6); lathe('lamp base', [(0, 0), (.13, 0), (.135, .008), (.13, .018), (0, .018)], SOOT, (1.72, 1.98, 0)); tube('lamp pole', [(1.72, 1.98, .01), (1.72, 1.98, 1.45)], .008, SOOT); lathe('lamp shade', [(.10, 1.42), (.17, 1.42), (.172, 1.425), (.115, 1.66), (.11, 1.66)], linen('shade', (.78, .74, .66), 600, .0003, thin=.5), (1.72, 1.98, 0)); bulb((1.72, 1.98, 1.53), 2.2)
# ---------- late morning, from a window to the right, out of sight ----------
sky((.86, .92, 1), .50); area('front', (-1.8, -4.2, 3.2), (0, 1.4, .9), (3.2, 2.4), 125, (1, .98, .95)); area('over the desk', (0, 1.5, h - .05), (0, 2.0, 0), (2.4, .8), 14, (1, .97, .92)); area('sun patch', (2.3, -2.3, 2.15), (-1.45, 2.6, 1.15), (.6, .9), 8, (1, .86, .68), 30)
if sys.argv[1] == 'plate': from shoot import seen; json.dump({k: seen(v).round(5).ravel().tolist() for k, v in GLASS_AT.items()}, open(sys.argv[2].replace('.png', '-screens.json'), 'w'))
def move(f, him): yaw, back = f['chair']; chair_to(yaw, back); return CHAIR if abs(yaw) + abs(back) > 1e-4 else []
shoot('work', move, lambda: CHAIR, exposure=.2)
