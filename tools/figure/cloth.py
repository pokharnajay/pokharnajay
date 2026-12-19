import os
# Helpers shared by the garment stages.
from kit import *
import numpy as np, json
def step(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def get(me,n=3,a='co'): v=np.zeros(len(me.vertices)*n); me.vertices.foreach_get(a,v); return v.reshape(-1,n)
def put(me,P): me.vertices.foreach_set('co',P.ravel()); me.update()
def edges(me): e=np.zeros(len(me.edges)*2,int); me.edges.foreach_get('vertices',e); return e.reshape(-1,2)
class Net:
    def __init__(s,me):
        s.E=edges(me); n=len(me.vertices); s.deg=np.bincount(s.E.ravel(),minlength=n).astype(float)[:,None]; s.n=n
    def mean(s,P):
        out=np.zeros_like(P); np.add.at(out,s.E[:,0],P[s.E[:,1]]); np.add.at(out,s.E[:,1],P[s.E[:,0]]); return out/np.maximum(s.deg,1)
    def smooth(s,P,it,l=.5,mu=0,mask=None):
        for _ in range(it):
            for k in ((l,) if not mu else (l,mu)):
                d=(s.mean(P)-P)*k; P=P+(d if mask is None else d*mask[:,None])
        return P
def along(P,pts):
    """Distance along a polyline, the nearest point on it, and the gap."""
    best=np.full(len(P),1e9); S=np.zeros(len(P)); Q=np.zeros_like(P); D=np.zeros_like(P); at=0
    for i,(a,b) in enumerate(zip(pts,pts[1:])):
        a,b=np.array(a),np.array(b); L=np.linalg.norm(b-a); d=(b-a)/L
        t=(P-a)@d; lo=-9 if i==0 else 0; hi=9 if i==len(pts)-2 else L
        t=np.clip(t,lo,hi); q=a+t[:,None]*d; r=np.linalg.norm(P-q,axis=1); m=r<best
        best[m]=r[m]; S[m]=at+t[m]; Q[m]=q[m]; D[m]=d; at+=L
    return S,Q,best,D
def cut(src,keep_vertex,name):
    """A copy of the faces whose corners are all kept."""
    me=src.data.copy(); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
    for g in src.vertex_groups: o.vertex_groups.new(name=g.name)
    import bmesh
    bm=bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if not keep_vertex[v.index]],context='VERTS')
    # the biggest piece only
    seen=set(); parts=[]
    for v in bm.verts:
        if v in seen: continue
        st=[v]; seen.add(v); comp=[]
        while st:
            x=st.pop(); comp.append(x)
            for e in x.link_edges:
                y=e.other_vert(x)
                if y not in seen: seen.add(y); st.append(y)
        parts.append(comp)
    parts.sort(key=len); 
    for c in parts[:-1]: bmesh.ops.delete(bm,geom=c,context='VERTS')
    bm.to_mesh(me); bm.free(); return o
def simulate(o,body,start,end,pin,frames=40,move=24,**k):
    """Cloth from `start`; pinned vertices travel to `end`."""
    C=bpy.context; put(o.data,start); o.shape_key_add(name='Basis'); key=o.shape_key_add(name='end'); key.data.foreach_set('co',end.ravel())
    key.value=0; key.keyframe_insert('value',frame=1); key.value=1; key.keyframe_insert('value',frame=move)
    g=o.vertex_groups.new(name='pin')
    for w in np.unique(np.round(pin,2)):
        if w>0: g.add([int(i) for i in np.where(np.round(pin,2)==w)[0]],float(w),'REPLACE')
    m=o.modifiers.new('cloth','CLOTH'); s=m.settings; s.vertex_group_mass='pin'; s.use_internal_springs=False
    for a,v in dict(quality=6,mass=.3,tension_stiffness=20,compression_stiffness=20,shear_stiffness=8,bending_stiffness=1.0,tension_damping=8,compression_damping=8,shear_damping=8,bending_damping=.6,air_damping=1.5,pin_stiffness=20).items(): setattr(s,a,k.get(a,v))
    c=m.collision_settings; c.collision_quality=3; c.distance_min=k.get('gap',.004); c.use_self_collision=k.get('self',True); c.self_distance_min=k.get('sgap',.002); c.self_friction=5; c.friction=k.get('friction',8)
    m.point_cache.frame_start=1; m.point_cache.frame_end=frames; C.scene.frame_end=frames
    t=time.time()
    for f in range(1,frames+1): C.scene.frame_set(f)
    me=o.evaluated_get(C.evaluated_depsgraph_get()).data; P=get(me).copy(); print(o.name,'sim',len(P),'verts',round(time.time()-t,1),'s')
    o.modifiers.remove(m); o.shape_key_clear(); o.vertex_groups.remove(o.vertex_groups['pin']); put(o.data,P); return P
def weave(o,col,rough=.9):
    m=bpy.data.materials.new('w'); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough; b.inputs['Sheen Weight'].default_value=.3
    o.data.materials.clear(); o.data.materials.append(m); [setattr(p,'use_smooth',True) for p in o.data.polygons]
def load(*names):
    with bpy.data.libraries.load(os.path.abspath('out/a.blend')) as (s,d): d.objects=list(names)
    for o in d.objects: bpy.context.scene.collection.objects.link(o)
    return d.objects
J=json.load(open('out/joints.json'))
def sets(me): f=np.zeros(len(me.polygons),int); me.attributes['.sculpt_face_set'].data.foreach_get('value',f); return f
def in_sets(me,ids):
    f=sets(me); k=np.zeros(len(me.vertices),bool)
    for p in me.polygons:
        if f[p.index] in ids: k[list(p.vertices)]=True
    return k
def export(o,name): bpy.data.libraries.write(f'out/{name}.blend',{o},fake_user=True)
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
def slice_at(o,planes):
    """Straight cuts: (point, normal, which faces), drops the side the normal points to."""
    bm=bmesh.new(); bm.from_mesh(o.data)
    for p,n,pick in planes:
        f=[f for f in bm.faces if pick(f.calc_center_median())]; g=list({*f,*[e for x in f for e in x.edges],*[v for x in f for v in x.verts]})
        bmesh.ops.bisect_plane(bm,geom=g,dist=1e-5,plane_co=p,plane_no=n,clear_outer=False)
        n=Vector(n).normalized(); p=Vector(p)
        bmesh.ops.delete(bm,geom=[x for x in bm.faces if pick(x.calc_center_median()) and (x.calc_center_median()-p).dot(n)>1e-6],context='FACES')
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
    bm.to_mesh(o.data); bm.free()
def loops(me):
    """Boundary loops as ordered vertex lists."""
    cnt={}
    for p in me.polygons:
        for e in p.edge_keys: cnt[e]=cnt.get(e,0)+1
    nb={}
    for (a,b),c in cnt.items():
        if c==1: nb.setdefault(a,[]).append(b); nb.setdefault(b,[]).append(a)
    out=[]; seen=set()
    for s in nb:
        if s in seen: continue
        l=[s]; seen.add(s)
        while True:
            n=[x for x in nb[l[-1]] if x not in seen]
            if not n: break
            l.append(n[0]); seen.add(n[0])
        out.append(l)
    return sorted(out,key=len,reverse=True)
def grid(name,G,close_u=True,close_v=False):
    """A mesh from a [u][v] grid of points."""
    U,V=G.shape[:2]; f=[]
    for u in range(U if close_u else U-1):
        for v in range(V if close_v else V-1):
            a,b=u*V+v,((u+1)%U)*V+v; c,d=((u+1)%U)*V+(v+1)%V,u*V+(v+1)%V; f.append((a,b,c,d))
    me=bpy.data.meshes.new(name); me.from_pydata(G.reshape(-1,3).tolist(),[],f); me.update()
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); return o
def tree(*obs):
    V=[];F=[]
    for o in obs:
        n=len(V); V+= [o.matrix_world@v.co for v in o.data.vertices]; F+=[[i+n for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(V,F)
def weights_from(o,src,smooth=0):
    for g in src.vertex_groups:
        if g.name not in o.vertex_groups: o.vertex_groups.new(name=g.name)
    d=o.modifiers.new('w','DATA_TRANSFER'); d.object=src; d.use_vert_data=True; d.data_types_verts={'VGROUP_WEIGHTS'}; d.vert_mapping='POLYINTERP_NEAREST'; d.layers_vgroup_select_src='ALL'; d.layers_vgroup_select_dst='NAME'
    bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='w')
def thicken(o,t):
    """Turns open edges in: a lip, so cloth has a thickness where it ends."""
    bm=bmesh.new(); bm.from_mesh(o.data); bm.normal_update()
    for rnd,(inw,_) in enumerate([(t,0),(t*1.5,1)]):
        pass
    bm.free()
def resample(P,n):
    P=np.vstack([P,P[:1]]); d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; t=np.linspace(0,d[-1],n,endpoint=False)
    return np.stack([np.interp(t,d,P[:,i]) for i in range(3)],1)

def oval(R,off,h=3):
    """A ring made smooth: its outline with only the broad shape left, and never inside the original."""
    c=R.mean(0); q=R-c; a=np.arctan2(q[:,0],q[:,1]); r=np.hypot(q[:,0],q[:,1]); A=np.stack([np.ones_like(a)]+[f(k*a) for k in range(1,h+1) for f in(np.cos,np.sin)],1)
    w=np.linalg.lstsq(A,r,rcond=None)[0]; f=A@w; f+=max(0,np.percentile(r-f,90))+off
    out=R.copy(); out[:,0]=c[0]+np.sin(a)*f; out[:,1]=c[1]+np.cos(a)*f; out[:,2]=c[2]; return out
