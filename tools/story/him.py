"""Him, from the story's frames (story.mjs), with skin, cloth and hair that light behaves properly in."""
from kit import *

def linear(c): return c * (c * (c * .305306011 + .682171111) + .012522878)

def mesh(name, p, m, weld=False):
    me = bpy.data.meshes.new(name); me.from_pydata(p['position'].tolist(), [], p['index'].tolist()); o = bpy.data.objects.new(name, me); C.objects.link(o); me.materials.append(m)
    if 'color' in p:
        c = np.ones((len(p['position']), 4), 'f4'); c[:, :3] = linear(p['color'][:, :3]) if p['channels'] == 4 else p['color'][:, :3]; me.attributes.new('tone', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', c.ravel())
    if 'rest' in p: me.attributes.new('rest', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', p['rest'].ravel())
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.update(); return o
def printed(name, path): m = mat(name, (1, 1, 1), .5); t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path); m.node_tree.links.new(t.outputs['Color'], m.node_tree.nodes['Principled BSDF'].inputs['Base Color']); return m
def eyeball(m): g = m.node_tree.nodes.new('ShaderNodeGamma'); g.inputs['Gamma'].default_value = 1.7; m.node_tree.links.new(attribute(m, 'tone'), g.inputs['Color']); m.node_tree.links.new(g.outputs[0], m.node_tree.nodes['Principled BSDF'].inputs['Base Color']); return m
def attribute(m, name): a = m.node_tree.nodes.new('ShaderNodeAttribute'); a.attribute_name = name; return a.outputs['Color']
def tint(m, hue, sat, value):
    n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF'].inputs['Base Color']; h = n.new('ShaderNodeHueSaturation'); h.inputs['Hue'].default_value, h.inputs['Saturation'].default_value, h.inputs['Value'].default_value = hue, sat, value; l.new(b.links[0].from_socket, h.inputs['Color']); l.new(h.outputs[0], b)
def toned(name, rough, bumps, **more):
    """Its painted colours, with fine relief that moves with him. bumps: (scale, depth in metres)."""
    m = mat(name, (1, 1, 1), rough, **more); n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; a = n.new('ShaderNodeAttribute'); a.attribute_name = 'tone'; r = n.new('ShaderNodeAttribute'); r.attribute_name = 'rest'; last = None
    for scale, depth in bumps:
        x = n.new('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = scale; x.inputs['Detail'].default_value = 2; k = n.new('ShaderNodeBump'); k.inputs['Strength'].default_value = 1; k.inputs['Distance'].default_value = depth; l.new(r.outputs['Vector'], x.inputs['Vector']); l.new(x.outputs['Fac'], k.inputs['Height'])
        if last: l.new(last.outputs['Normal'], k.inputs['Normal'])
        last = k
    l.new(last.outputs['Normal'], b.inputs['Normal']); l.new(a.outputs['Color'], b.inputs['Base Color']); return m

class Hair:
    """Each sculpted strand is a lock: it grows into several real hairs."""
    def __init__(self, name, points, n, root, tip, children, spread, color, rough=.28):
        s = self.s = round(points); rng = np.random.default_rng(5); lean = np.linspace(.55, 1.25, s)[None, None, :, None]
        self.off = rng.normal(0, 1, (n, children, 1, 3)) * spread * lean + rng.normal(0, spread * .18, (n, children, s, 3)) * np.linspace(0, 1, s)[None, None, :, None]
        hc = self.data = bpy.data.hair_curves.new(name); hc.add_curves([s] * (n * children)); w = np.tile(np.linspace(root, tip, s), n * children).astype('f4'); (hc.attributes.get('radius') or hc.attributes.new('radius', 'FLOAT', 'POINT')).data.foreach_set('value', w); hc.set_types(type='CATMULL_ROM')
        m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.remove(t.nodes['Principled BSDF']); b = t.nodes.new('ShaderNodeBsdfHairPrincipled'); b.parametrization = 'COLOR'; b.inputs['Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Radial Roughness'].default_value = .5; t.links.new(b.outputs[0], t.nodes['Material Output'].inputs['Surface'])
        self.o = bpy.data.objects.new(name, hc); C.objects.link(self.o); hc.materials.append(m)
    def move(self, P): self.data.points.foreach_set('position', (P.reshape(-1, self.s, 2, 3).mean(2)[:, None] + self.off).astype('f4').ravel()); self.data.update_tag()
class Mesh:
    def __init__(self, name, f, n, m):
        p = {**f, 'position': np.zeros((n, 3), 'f4')}; self.o = mesh(name, p, m)
        if 'uv' in f: u = self.o.data.uv_layers.new(); u.data.foreach_set('uv', f['uv'][f['index'].ravel()].astype('f4').ravel())
    def move(self, P): self.o.data.vertices.foreach_set('co', P.ravel()); self.o.data.update()

class Him:
    def __init__(self, room):
        base = f"{os.environ['DAY']}/{room}"; info = json.load(open(base + '.json')); self.raw = np.memmap(base + '.bin', np.uint8, 'r'); self.frames = info['frames']; F = {}
        for name, f in info['fixed'].items(): F[name] = {k: a if not isinstance(a, list) else self.get(a, '<u4' if k == 'index' else '<f4').reshape(-1, {'index': 3, 'rest': 3, 'uv': 2, 'arm': 1}.get(k, f.get('channels', 3))) for k, a in f.items()}
        size = {}; [size.setdefault(k, a[1]) for f in self.frames for k, a in f['parts'].items()]; n = lambda k: size[k] // 3
        skin = toned('skin', .46, ((900, .00012), (260, .00018)), Subsurface_Weight=.22, Subsurface_Scale=.006, Subsurface_Radius=(1, .36, .18), Coat_Weight=.06, Coat_Roughness=.35); tint(skin, .50, 1.05, .93)
        cloth = toned('fleece', .92, ((1400, .00035), (420, .0005), (60, .0009), (14, .0022)), Sheen_Weight=.35, Sheen_Roughness=.45); tint(cloth, .5, .62, .80)
        ball = lambda k: eyeball(mat(k, (1, 1, 1), .06, Coat_Weight=1., Coat_Roughness=.02))
        m = bpy.data.materials.new('lens'); m.use_nodes = True; t = m.node_tree; g = t.nodes.new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value = .02; c = t.nodes.new('ShaderNodeBsdfTransparent'); x = t.nodes.new('ShaderNodeMixShader'); x.inputs[0].default_value = .06; t.links.new(c.outputs[0], x.inputs[1]); t.links.new(g.outputs[0], x.inputs[2]); t.links.new(x.outputs[0], t.nodes['Material Output'].inputs['Surface'])
        rubber = mat('slides', (.012, .013, .0125), .55, grain=(500, .25, .0004)); made = {'skin': skin, 'cloth': cloth, 'eye': ball('eye'), 'eye2': ball('eye2'), 'frame': mat('acetate', (.006, .0065, .007), .16, Coat_Weight=1., Coat_Roughness=.04), 'lens': m, 'pods': mat('earbuds', (.82, .83, .84), .2, Coat_Weight=.6), 'sole': rubber, 'strap': printed('strap', f'{HERE}/strap.png')}
        dark = (.016, .0105, .008); look = {'hair': (.00016, .00005, 14, .0011, dark), 'beard': (.00009, .00004, 4, .0008, (.02, .0135, .0105)), 'brow': (.00008, .00003, 3, .0004, (.022, .015, .011)), 'lash': (.00011, .00004, 2, .0002, (.006, .0045, .004)), 'shut': (.00011, .00004, 2, .0002, (.006, .0045, .004))}
        self.parts = {k: Hair(k, F[k]['points'], size[k] // 3 // round(F[k]['points']) // 2, *look[k]) if k in look else Mesh(k, F[k], n(k), made[k]) for k in size}; self.at = None; self.fixed = F
    def get(self, at, kind='<f4'): return np.frombuffer(self.raw, kind, at[1], at[0])
    def body(self, i): f = self.frames[i]['parts']; return np.concatenate([self.get(f[k]).reshape(-1, 3) for k in ('skin', 'cloth', 'sole')])
    def move(self, i, t=0):
        """To frame i, or t of the way to the one after it."""
        a = self.frames[i]; b = self.frames[min(i + 1, len(self.frames) - 1)]; self.at = a
        for k, p in self.parts.items():
            p.o.hide_render = k not in a['parts']
            if k in a['parts']: P = self.get(a['parts'][k]).reshape(-1, 3); p.move(P + (self.get(b['parts'][k]).reshape(-1, 3) - P) * t if t and k in b['parts'] else P)
        self.hands = [{k: Vector(v) for k, v in j.items()} for j in a['joints']]; return a
    def hide(self): [setattr(p.o, 'hide_render', True) for p in self.parts.values()]
