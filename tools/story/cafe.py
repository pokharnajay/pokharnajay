"""Late afternoon: an hour off, in the cafe."""
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from house import *; from shoot import shoot
w, h, d = 4.2, 2.62, 2.8; CLAYWALL = mat('clay plaster', (.56, .33, .21), .9, grain=(40, .25, .003)); shell(w, h, d, window=(-1.12, 1.38, 1.50, 1.62), plaster=CLAYWALL)
# a floor of small terrazzo tiles
TERRA = mat('terrazzo', (.66, .62, .55), .30, Coat_Weight=.3, Coat_Roughness=.15); n, l = TERRA.node_tree.nodes, TERRA.node_tree.links; t = n.new('ShaderNodeTexCoord'); v = n.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 62; r_ = n.new('ShaderNodeValToRGB'); r_.color_ramp.interpolation = 'CONSTANT'; r_.color_ramp.elements[0].color = (.66, .62, .55, 1); r_.color_ramp.elements[1].position = .62; r_.color_ramp.elements[1].color = (.40, .22, .13, 1); r_.color_ramp.elements.new(.74).color = (.10, .16, .12, 1); r_.color_ramp.elements.new(.84).color = (.80, .77, .71, 1)
sep = n.new('ShaderNodeSeparateColor'); l.new(t.outputs['Object'], v.inputs['Vector']); l.new(v.outputs['Color'], sep.inputs[0]); l.new(sep.outputs[0], r_.inputs[0]); l.new(r_.outputs[0], n['Principled BSDF'].inputs['Base Color'])
for i in range(7):
    for j in range(5): box('floor tile', (-w / 2 + i * .6 + .0015, j * .56 + .0015, -.022), (-w / 2 + (i + 1) * .6 - .0015, (j + 1) * .56 - .0015, 0), TERRA, .002)

# ---------- the counter ----------
cx0, cx1, cy, ch = .02, 2.09, 1.92, 1.04; box('counter', (cx0, cy + .012, 0), (cx1, cy + .50, ch - .04), SOOT, 0); box('counter top', (cx0 - .04, cy - .04, ch - .04), (cx1, cy + .52, ch), oak('walnut', 'X', (.26, .135, .065), (.11, .052, .024), .34), .008); r = np.random.default_rng(3)
TILES = [mat(f'zellige {k}', (c * .9, .085 + c * 4, .045 + c * 2), .12 + k * .03, grain=(22, .25, .003), Coat_Weight=1., Coat_Roughness=.05) for k, c in enumerate((.006, .010, .014, .019))]
for i in range(32):
    for j in range(5): x = cx0 + i * .0647; box('tile', (x + .0012, cy, .035 + j * .194), (x + .0635, cy + .013, .035 + j * .194 + .1916), TILES[r.integers(4)], .0022)
STEEL = mat('steel', (.62, .62, .61), .20, 1); CREAM = mat('cream enamel', (.76, .70, .58), .18, Coat_Weight=1., Coat_Roughness=.04); ex, ey = 1.45, cy + .25
box('machine', (ex - .34, ey - .17, ch + .06), (ex + .34, ey + .20, ch + .44), CREAM, .035); box('machine base', (ex - .33, ey - .22, ch + .025), (ex + .33, ey + .20, ch + .07), STEEL, .008); box('splash', (ex - .30, ey - .182, ch + .10), (ex + .30, ey - .168, ch + .30), STEEL, .004); box('cup rail', (ex - .33, ey - .16, ch + .44), (ex + .33, ey + .19, ch + .452), STEEL, .004)
for s in (-.15, .15): cylinder(.034, .055, T((ex + s, ey - .20, ch + .275)), STEEL); tube('handle', [(ex + s, ey - .21, ch + .245), (ex + s, ey - .29, ch + .240), (ex + s, ey - .35, ch + .228)], .0115, OAK_Z); cup((ex + s, ey - .20, ch + .072), CERAMIC, .032, .05)
cylinder(.022, .012, T((ex, ey - .176, ch + .37)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), mat('gauge', (.82, .80, .75), .3)); tube('steam wand', [(ex + .29, ey - .19, ch + .33), (ex + .31, ey - .24, ch + .28), (ex + .315, ey - .25, ch + .13)], .005, STEEL)
for i in range(6): cup((ex - .26 + i * .104, ey + .02, ch + .452), CERAMIC if i % 3 else GREEN_GLAZE, .036, .055, handle=40 * i)
gx = .92; box('grinder', (gx - .07, ey - .10, ch), (gx + .07, ey + .12, ch + .27), SOOT, .014); lathe('hopper', [(.045, .27), (.085, .40), (.085, .44), (.078, .44), (.04, .275)], mat('smoked glass', (.10, .05, .025), .06, Coat_Weight=1.), (gx, ey + .01, ch))
# pastries under glass
px = .42; lathe('stand', [(0, 0), (.06, 0), (.02, .02), (.02, .07), (.15, .085), (.155, .095), (0, .095)], CERAMIC, (px, ey, ch)); BUN = mat('bun', (.48, .20, .055), .42, grain=(26, .3, .004), Coat_Weight=.4, Coat_Roughness=.3)
for k in range(6): a = k * 1.05; ball('bun', (.042, .036, .028), BUN, T((px + .085 * math.cos(a), ey + .085 * math.sin(a), ch + .118)) @ Matrix.Rotation(a, 4, 'Z'), 2.2)
ball('bun', (.042, .036, .028), BUN, T((px, ey, ch + .155)), 2.2)
GL = bpy.data.materials.new('glass'); GL.use_nodes = True; nt = GL.node_tree; a, b, c = nt.nodes.new('ShaderNodeBsdfTransparent'), nt.nodes.new('ShaderNodeBsdfGlossy'), nt.nodes.new('ShaderNodeMixShader'); f = nt.nodes.new('ShaderNodeLayerWeight'); f.inputs[0].default_value = .25; b.inputs['Roughness'].default_value = .02; nt.links.new(f.outputs['Fresnel'], c.inputs[0]); nt.links.new(a.outputs[0], c.inputs[1]); nt.links.new(b.outputs[0], c.inputs[2]); nt.links.new(c.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
lathe('cloche', [(.140, .097), (.142, .15), (.125, .205), (.075, .240), (.0, .250)], GL, (px, ey, ch)); ball('knob', (.013, .013, .013), OAK_Z, T((px, ey, ch + .262)), 2)
# the wall behind it
shelf(.55, 2.02, d, 1.86, .17); [cup((.66 + i * .115, d - .085, 1.86), [CERAMIC, GREEN_GLAZE, CREAM][i % 3], .037, .066, handle=-60) for i in range(5)]
for i, c in enumerate((INKS[0], INKS[5], INKS[1], INKS[0])): box('coffee bag', (1.30 + i * .135, d - .135, 1.86), (1.41 + i * .135, d - .06, 2.05), mat('bag', c, .65, grain=(90, .3, .003)), .012); box('label', (1.32 + i * .135, d - .1362, 1.91), (1.39 + i * .135, d - .134, 1.975), mat('label', (.80, .77, .70), .7), 0)
lathe('vase', [(0, 0), (.035, 0), (.055, .05), (.045, .11), (.022, .15), (.028, .165), (.02, .165), (0, .02)], CERAMIC, (1.92, d - .09, 1.86))
box('menu', (.60, d - .030, 1.30), (1.16, d - .002, 1.72), mat('menu board', (.010, .012, .011), .8), .004); CHALK = mat('chalk', (.70, .68, .62), .9)
for i, (a, b) in enumerate((('Espresso', '140'), ('Flat white', '190'), ('Filter', '180'), ('Cold brew', '210'))): words(a, .64, d - .031, 1.635 - i * .088, .052, CHALK); words(b, 1.12, d - .031, 1.635 - i * .088, .052, CHALK, align='RIGHT')
for x in (.45, 1.05, 1.65): pendant(x, 1.80, 2.02, h, .125, GREEN_GLAZE, 4.5)

# ---------- him, at his table ----------
chair((-.79, 1.08, 0), 20, .455)
def table(x, y, r_=.33, z=.735): lathe('table top', [(0, z - .022), (r_ - .004, z - .022), (r_, z - .018), (r_, z - .004), (r_ - .004, z), (0, z)], mat('marble', (.76, .745, .72), .16, grain=(6, .02, .002), Coat_Weight=.6, Coat_Roughness=.08), (x, y, 0)); lathe('table foot', [(0, 0), (.20, 0), (.205, .008), (.19, .018), (.04, .03), (.022, .06), (.022, z - .06), (.06, z - .022), (0, z - .022)], SOOT, (x, y, 0))
TX, TY = .0, 1.14; table(TX, TY, .30); ON = Vector((-.175, 1.06, .747)); lathe('saucer', [(0, 0), (.035, 0), (.062, .007), (.074, .013), (.073, .0145), (.058, .010), (0, .006)], CERAMIC, (ON.x, ON.y, .735)); CUP = cup((0, 0, 0), CERAMIC, .038, .066, (.10, .045, .018), handle=10); lathe('plate', [(0, 0), (.06, 0), (.092, .010), (.094, .013), (.06, .005), (0, .004)], CREAM, (.06, 1.03, .735))
for k in range(7): ball('croissant', (.0175, .022 - .0019 * abs(k - 3) * 1.6, .018 - .002 * abs(k - 3)), BUN, T((.06 + (k - 3) * .0165, 1.03 - .0042 * (k - 3) ** 2 + .012, .735 + .022)) @ turn((k - 3) * -14), 2.1)
box('notebook', (.02, 1.18, .735), (.14, 1.34, .748), mat('notebook', INKS[0], .55), .003); chair((.66, 1.22, 0), -62, .455)
plant((-1.80, 2.28, 0), 1.55, seed=9, pot=mat('clay pot', (.42, .19, .095), .8, grain=(40, .3, .003))); chair((1.62, 1.05, 0), -28, .455); 
box('mat', (-1.86, 1.62, .0005), (-.40, 2.36, .006), linen('jute', (.36, .26, .15), 260, .0012), .002)

phone(.205, 1.04, .735, -8, 'cafe')

# ---------- late sun through the shop window ----------
window(-1.16, d + .42, 1.40, 1.95, 2.05, [(1, .66, .34), (.95, .80, .62), (.36, .58, .84)], DAY_HILLS, 1.25)
sun((.46, -.62, -.44), 15, (1, .66, .34), 1.0); area('window', (-1.12, d - .12, 1.4), (.3, 0, .6), (1.4, 1.55), 32, (1, .84, .64)); sky((.95, .90, .86), .50); area('front', (-1.6, -4.2, 3.4), (0, 1.4, .9), (3.2, 2.4), 105, (1, .92, .82))
bpy.context.view_layer.update(); REST = {o: o.matrix_world.copy() for o in CUP}; PLAN = json.load(open(os.environ['DAY'] + '/plan.json'))['cafe']; start = None
def cup_to(p):
    for o in CUP: o.matrix_world = T(p) @ REST[o]
cup_to(ON); grip = lambda h: h['wrist'].lerp(h['tip'], .80)
def move(f, him):
    global start
    if not f['cup']: cup_to(ON); return []
    if start is None: n = PLAN['lift'][0] - 1; j = him.frames[n]['joints'][1]; start = ON - Vector(j['wrist']).lerp(Vector(j['tip']), .80)
    lift = f.get('seg') == 'lift' and (him.frames.index(f) - PLAN['lift'][0] + 1) / PLAN['lift'][1]; k = 1 if lift is False else lift; k = k * k * (3 - 2 * k); hold = Vector((-.034, -.030, -.036)); cup_to(grip(him.hands[1]) + start.lerp(hold, k)); return CUP
shoot('cafe', move, lambda: CUP, exposure=.15, margin=(.14, .12, .30, .12))
