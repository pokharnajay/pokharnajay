"""Evening: home, and dinner."""
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from house import *; from shoot import shoot
w, h, d = 4.2, 2.62, 2.8; shell(w, h, d, window=(1.22, 1.52, 1.10, 1.30), plaster=mat('warm plaster', (.66, .55, .42), .9, grain=(55, .16, .002))); planks(w, d)
STEEL = mat('steel', (.66, .65, .63), .18, 1); SAGE = mat('kitchen front', (.075, .135, .100), .5); STONE = mat('stone top', (.70, .675, .63), .22, grain=(9, .05, .002), Coat_Weight=.4, Coat_Roughness=.12); BRASS = mat('brass', (.72, .48, .18), .26, 1)
# ---------- the kitchen along the back ----------
kx0, kx1, ky, kz = -2.085, .42, d - .58, .88; box('plinth', (kx0, ky + .05, 0), (kx1 - .02, d, .10), SOOT, 0); box('carcass', (kx0, ky + .02, .10), (kx1, d, kz - .03), SAGE, .003); box('worktop', (kx0, ky - .02, kz - .03), (kx1 + .02, d, kz), STONE, .004)
for i in range(4): a = kx0 + i * (kx1 - kx0) / 4; b = a + (kx1 - kx0) / 4; box('door', (a + .003, ky, .11), (b - .003, ky + .022, kz - .20 if i != 1 else kz - .036), SAGE, .003); (box('drawer', (a + .003, ky, kz - .195), (b - .003, ky + .022, kz - .036), SAGE, .003) if i != 1 else None); tube('pull', [((a + b) / 2 - .05, ky - .002, kz - .115), ((a + b) / 2 - .05, ky - .020, kz - .115), ((a + b) / 2 + .05, ky - .020, kz - .115), ((a + b) / 2 + .05, ky - .002, kz - .115)], .004, BRASS)
r = np.random.default_rng(5); TL = [mat(f'wall tile {k}', (.70 + .03 * k, .655 + .03 * k, .57 + .03 * k), .14, grain=(20, .25, .003), Coat_Weight=1., Coat_Roughness=.05) for k in range(3)]
for i in range(25):
    for j in range(5): a = kx0 + i * .1; box('splash tile', (a + .001, d - .012, kz + .002 + j * .1), (min(a + .099, kx1), d, kz + .100 + j * .1), TL[r.integers(3)], .002)
shelf(-1.98, .34, d, 1.72, .21); 
for i, (c, r1, h1) in enumerate(((CERAMIC, .062, .06), (GREEN_GLAZE, .055, .055), (CERAMIC, .07, .075), (mat('clay bowl', (.42, .19, .095), .7), .06, .06))): x = -1.85 + i * .17; [lathe('bowl', [(0, 0), (r1 * .5, 0), (r1 * .92, h1 * .5), (r1, h1), (r1 * .94, h1), (r1 * .8, h1 * .45), (0, .01)], c, (x, d - .11, 1.72 + q * h1 * .36)) for q in range(3)]
JAR = mat('jar', (.62, .60, .55), .08, Coat_Weight=1., Coat_Roughness=.02)
for i, c in enumerate(((.55, .26, .035), (.40, .055, .02), (.30, .19, .09), (.62, .48, .24), (.10, .13, .05))): x = -1.06 + i * .125; lathe('jar', [(0, 0), (.042, 0), (.044, .004), (.044, .118), (0, .118)], mat('spice', c, .16, Coat_Weight=1., Coat_Roughness=.03), (x, d - .10, 1.72)); lathe('lid', [(0, .118), (.046, .118), (.046, .136), (0, .138)], OAK_Z, (x, d - .10, 1.72))
books(-.32, d - .04, 1.72, .34, 9, .20)
hx_, hy_ = -1.50, ky + .28; box('hob', (hx_ - .28, hy_ - .22, kz), (hx_ + .28, hy_ + .22, kz + .008), GLASS if 'GLASS' in globals() else SOOT, .003)
lathe('pot', [(0, 0), (.095, 0), (.105, .010), (.108, .115), (.112, .118), (.104, .118), (.100, .012), (0, .012)], mat('red enamel', (.30, .035, .018), .16, Coat_Weight=1., Coat_Roughness=.04), (hx_ - .12, hy_, kz + .009)); lathe('pot lid', [(.111, .119), (.106, .128), (.05, .146), (.012, .150), (.012, .160), (.02, .172), (0, .176)], mat('red enamel', (.30, .035, .018), .16, Coat_Weight=1., Coat_Roughness=.04), (hx_ - .12, hy_, kz + .009))
lathe('tawa', [(0, 0), (.115, 0), (.132, .014), (.128, .014), (.11, .004), (0, .004)], SOOT, (hx_ + .145, hy_ + .02, kz + .010)); tube('tawa handle', [(hx_ + .26, hy_ - .04, kz + .022), (hx_ + .36, hy_ - .09, kz + .034), (hx_ + .43, hy_ - .125, kz + .036)], .008, OAK)
box('board', (-.62, d - .05, kz), (-.36, d - .025, kz + .36), OAK_Z, .010); lathe('crock', [(0, 0), (.055, 0), (.06, .01), (.058, .13), (.052, .13), (.05, .02), (0, .02)], CERAMIC, (-.80, d - .17, kz))
for k, (a, b) in enumerate(((.03, .02), (-.03, .01), (.0, -.02), (.02, -.03))): tube('utensil', [(-.80 + a * .5, d - .17 + b, kz + .05), (-.80 + a * 1.4, d - .17 + b * 1.4, kz + .26 + k * .012)], .005, [OAK_Z, STEEL][k % 2]); ball('spoon', (.018, .006, .026), [OAK_Z, STEEL][k % 2], T((-.80 + a * 1.5, d - .17 + b * 1.5, kz + .285 + k * .012)), 2)
for k in range(4): ball('lemon', (.030, .027, .027), mat('lemon', (.70, .42, .03), .4, grain=(80, .2, .001)), T((.12 + .05 * (k % 2) * 1.1, ky + .20 + .05 * (k // 2), kz + .052)) @ turn(k * 50), 2); 
lathe('fruit bowl', [(0, 0), (.05, 0), (.10, .03), (.12, .065), (.114, .065), (.095, .034), (0, .012)], GREEN_GLAZE, (.15, ky + .23, kz))

# ---------- the table, and dinner ----------
tx0, tx1, ty0, ty1, tz = -.42, .64, .68, 1.34, .745; box('table', (tx0, ty0, tz - .034), (tx1, ty1, tz), OAK, .008); box('rail', (tx0 + .10, ty0 + .06, tz - .10), (tx1 - .10, ty0 + .08, tz - .034), OAK, .003)
for x in (tx0 + .07, tx1 - .07):
    for y in (ty0 + .07, ty1 - .07): box('leg', (x - .028, y - .028, 0), (x + .028, y + .028, tz - .034), OAK_Z, .008)
before = set(bpy.data.objects); chair((.10, 0, 0), 0, .455); CHAIR = list(set(bpy.data.objects) - before); bpy.context.view_layer.update(); REST = {o: o.matrix_world.copy() for o in CHAIR}; BACK = 1.87
def chair_to(y):
    for o in CHAIR: o.matrix_world = T((0, y + .03, 0)) @ REST[o]
chair_to(BACK); fx, fy = .08, ty1 - .165
runner = box('runner', (-.17, ty0 - .001, tz), (.37, ty1 + .001, tz + .0035), linen('runner', (.62, .56, .46), 420, .0008), .001)
lathe('thali', [(0, 0), (.135, 0), (.146, .004), (.152, .022), (.154, .022), (.150, .003), (0, -.001)][::-1], STEEL, (fx, fy, tz + .005)); SZ = tz + .007
for a, c in ((35, (.50, .21, .022)), (90, (.30, .045, .010)), (145, (.085, .12, .022))): x, y = fx + .088 * math.cos(math.radians(a)), fy + .088 * math.sin(math.radians(a)); lathe('katori', [(0, 0), (.026, 0), (.036, .010), (.038, .030), (.0365, .030), (.034, .011), (0, .003)], STEEL, (x, y, SZ)); lathe('curry', [(0, .025), (.037, .0235), (0, .020)], mat('curry', c, .22, grain=(150, .8, .004), Coat_Weight=.6), (x, y, SZ))
for k in range(3): lathe('roti', [(0, 0), (.062, 0), (.064, .0016), (.060, .0032), (0, .0036)], mat('roti', (.60, .40, .19), .85, grain=(48, .9, .003)), (fx - .050 + k * .004, fy - .058 + k * .003, SZ + k * .0036))
ball('rice', (.040, .034, .024), mat('rice', (.80, .77, .69), .7, grain=(420, 1, .004)), T((fx + .060, fy - .052, SZ + .004)), 2)
GL = bpy.data.materials.new('glass'); GL.use_nodes = True; nt = GL.node_tree; a, b, c = nt.nodes.new('ShaderNodeBsdfTransparent'), nt.nodes.new('ShaderNodeBsdfGlossy'), nt.nodes.new('ShaderNodeMixShader'); f = nt.nodes.new('ShaderNodeLayerWeight'); f.inputs[0].default_value = .3; b.inputs['Roughness'].default_value = .02; nt.links.new(f.outputs['Fresnel'], c.inputs[0]); nt.links.new(a.outputs[0], c.inputs[1]); nt.links.new(b.outputs[0], c.inputs[2]); nt.links.new(c.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
phone(.408, .90, tz, -8, 'dinner', .7); g = Vector((.300, 1.22, 0)); WATER = mat('water', (.55, .60, .60), .03, Transmission_Weight=.9, Coat_Weight=1.)
lathe('glass', [(0, 0), (.028, 0), (.034, .11), (.032, .11), (.026, .006), (0, .006)], GL, (g.x, g.y, tz + .001)); lathe('water', [(0, .007), (.026, .007), (.0305, .075), (0, .075)], WATER, (g.x, g.y, tz + .001))
lathe('jug', [(0, 0), (.05, 0), (.064, .04), (.060, .12), (.040, .175), (.048, .205), (.044, .205), (.035, .175), (0, .02)], CERAMIC, (.50, .98, tz)); tube('jug handle', [(.545, .98, tz + .18), (.605, .98, tz + .155), (.595, .98, tz + .08), (.558, .98, tz + .06)], .0065, CERAMIC)
lathe('dish', [(0, 0), (.06, 0), (.10, .03), (.115, .06), (.108, .06), (.09, .03), (0, .012)], mat('clay bowl', (.42, .19, .095), .7), (-.27, .92, tz)); ball('salad', (.085, .085, .03), mat('salad', (.09, .19, .035), .5, grain=(34, 1, .02)), T((-.27, .92, tz + .045)), 2)
chair((1.02, 1.02, 0), -78, .455)
pendant(.11, 1.02, 1.80, h, .23, BRASS, 26)
plant((1.78, 2.30, 0), 1.2, seed=12); 

# ---------- dusk outside, lamps in ----------
window(1.27, d + .42, 1.52, 1.45, 1.70, [(.42, .12, .10), (.16, .08, .16), (.012, .022, .075)], [(.05, .045, .08), (.022, .025, .045), (.008, .012, .016)], 1.0)
area('under the shelf', (-.82, d - .12, 1.68), (-.82, d - .25, kz), (2.2, .05), 9, (1, .70, .42)); bulb((.15, ky + .25, 1.45), .6); area('window', (1.22, d - .12, 1.5), (.4, 0, .8), (1.0, 1.2), 5, (.45, .50, .95)); sky((.52, .46, .58), .42); area('front', (-1.6, -4.2, 3.4), (0, 1.4, .9), (3.2, 2.4), 78, (1, .78, .60))
def move(f, him): chair_to(f['chair']); return CHAIR if abs(f['chair'] - BACK) > 1e-4 else []
shoot('dinner', move, lambda: CHAIR, exposure=.25)
