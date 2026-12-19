import sys; sys.path.insert(0,'.')
from cloth import *
fresh()
def all_(f):
    with bpy.data.libraries.load(f'out/{f}.blend') as (s,d): d.objects=s.objects
    for o in d.objects: bpy.context.scene.collection.objects.link(o)
    return list(d.objects)
E=np.array(json.load(open('out/eye.json'))['E']); R=.0144; HC=np.array([0,-.03,1.60])
def mat(o,c,rough=.5,metal=0,alpha=1):
    weave(o,c,rough); p=o.data.materials[0].node_tree.nodes['Principled BSDF']; p.inputs['Metallic'].default_value=metal; p.inputs['Alpha'].default_value=alpha; p.inputs['Sheen Weight'].default_value=0
b,=all_('head'); skin(b); mt=b.data.materials[0]; a=mt.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name='Col'; mt.node_tree.links.new(a.outputs[0],mt.node_tree.nodes['Principled BSDF'].inputs['Base Color']); [setattr(p,'use_smooth',True) for p in b.data.polygons]
for o in all_('hoodie'): weave(o,(.6,.62,.6) if o.name.startswith('cord') else (.35,.36,.35) if o.name.startswith('tip') else (.018,.022,.020))
for o in all_('jeans'): weave(o,(.045,.075,.135))
for o in all_('worn'): mat(o,{'f':(.006,.006,.007),'l':(.8,.9,.9),'p':(.85,.86,.87)}[o.name[0]],.25,0,.06 if o.name[0]=='l' else 1)
def ribbons(H,w,col,rough=.45):
    n,s,_=H.shape; t=np.gradient(H,axis=1); t/=np.maximum(np.linalg.norm(t,axis=2),1e-9)[...,None]; out=(H-HC); sd=np.cross(t,out); sd/=np.maximum(np.linalg.norm(sd,axis=2),1e-9)[...,None]; wd=w*(1-np.linspace(0,1,s)**2*.85)[None,:,None]
    V=np.stack([H-sd*wd,H+sd*wd],2).reshape(-1,3); i=(np.arange(n)[:,None]*s+np.arange(s-1)[None]).ravel()*2; f=np.stack([i,i+1,i+3,i+2],1); m=bpy.data.meshes.new('h'); m.from_pydata(V.tolist(),[],f.tolist()); o=bpy.data.objects.new('h',m); bpy.context.scene.collection.objects.link(o); mat(o,col,rough)
ribbons(np.load('out/hair.npy'),.0010,(.010,.007,.006)); f=np.load('out/fur.npz'); ribbons(f['beard'],.00042,(.010,.0075,.006)); ribbons(f['brow'],.00042,(.010,.007,.006)); ribbons(f['lash'],.0003,(.005,.004,.004))
for s in(1,-1):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=R,location=E*np.array([s,1,1]),segments=48,ring_count=32); mat(bpy.context.object,(.75,.72,.70),.08)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.0070,location=E*np.array([s,1,1])+np.array([0,-R+.0007,0]),segments=32,ring_count=16); o=bpy.context.object; o.scale=(1,.18,1); mat(o,(.035,.015,.008),.05)
studio(40,strength=.7)
shot('a1.png',(0,-.04,1.56),(.55,-1.75,1.62),(620,700),105); shot('a2.png',(0,-.04,1.56),(1.75,-.5,1.62),(620,700),105); shot('a3.png',(0,0,.87),(1.4,-4.6,1.2),(620,1000),85); shot('a4.png',(0,0,.87),(-1.8,4.4,1.4),(620,1000),85)
