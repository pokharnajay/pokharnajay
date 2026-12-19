import os
# Stage A: the body. Proportions, joints, skin weights.
import sys; sys.path.insert(0,'.')
from kit import *
import numpy as np, bmesh, json
from mathutils import Matrix
fresh()
N='GEO-body_male_realistic'
r=append(N,N+'.eye.L',N+'.eye.R'); body=r[N]; eyes=[r[N+'.eye.R'],r[N+'.eye.L']]
C=bpy.context
off=body.location.copy()
for o in r.values(): o.parent=None
bpy.context.view_layer.update()
for o in r.values():
    o.location-=off
bpy.context.view_layer.update()
def apply_level(o,l):
    m=o.modifiers[0]; m.levels=m.render_levels=m.sculpt_levels=l
    dg=C.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); return me
L1=apply_level(body,1); L0=body.data.copy()
# level 0 cage, moved to where the finest surface has it
co=lambda me:(lambda a:(me.vertices.foreach_get('co',a),a.reshape(-1,3))[1])(np.zeros(len(me.vertices)*3))
P0,P1=co(L0),co(L1)
HEAD=1.2
def step(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def shape(P):
    P=P.copy(); c=np.array([0,-.035,1.455]); k=step(1.40,1.475,P[:,2])
    # a slimmer frame than the sculpt's: narrower chest and thighs
    body_=1-step(1.36,1.42,P[:,2])
    P[:,0]*=1-.05*body_*step(.8,1.0,P[:,2])*(np.abs(P[:,0])<.2)
    P=c+(P-c)*(1+(HEAD-1)*k)[:,None]
    return P
P0,P1=shape(P0),shape(P1)
for me,P in((L0,P0),(L1,P1)): me.vertices.foreach_set('co',P.ravel()); me.update()
body.modifiers.clear(); body.data=L0; body.name='body0'
b1=bpy.data.objects.new('body1',L1); C.scene.collection.objects.link(b1)
eye=[]
for o in eyes:
    c=np.array(o.location); o.location=shape(c[None])[0]; o.scale=[s*HEAD for s in o.scale]; eye.append([*o.location, max(o.dimensions)/2*1.0])
C.view_layer.update()
print('eyes',eye,[tuple(o.dimensions) for o in eyes])
J={ # joints, left side (x>0), metres
 'hips':(0,-.012,.90),'spine':(0,-.005,1.03),'chest':(0,.015,1.18),'neck':(0,.018,1.415),'head':(0,-.012,1.505),'top':(0,-.02,1.72),
 'clav':(.025,-.005,1.375),'upper':(.165,.018,1.357),'fore':(.294,.004,1.091),'hand':(.376,-.063,.882),'handtip':(.415,-.10,.80),
 'thigh':(.092,-.008,.872),'shin':(.139,.008,.462),'foot':(.172,.052,.078),'toe':(.222,-.062,.018),'toetip':(.25,-.125,.012)}
F={'index':[(.410,-.130,.805),(.419,-.148,.783),(.420,-.160,.760),(.423,-.170,.745)],
   'middle':[(.419,-.111,.796),(.430,-.123,.769),(.432,-.136,.739),(.436,-.148,.722)],
   'ring':[(.419,-.088,.789),(.430,-.098,.759),(.428,-.106,.733),(.431,-.115,.716)],
   'pinky':[(.411,-.066,.786),(.421,-.063,.758),(.424,-.063,.739),(.429,-.062,.725)],
   'thumb':[(.370,-.100,.858),(.367,-.134,.841),(.370,-.158,.818),(.369,-.177,.812)]}
arm=bpy.data.armatures.new('rig'); rig=bpy.data.objects.new('rig',arm); C.scene.collection.objects.link(rig)
C.view_layer.objects.active=rig; bpy.ops.object.mode_set(mode='EDIT')
def bone(n,a,b,par=None):
    e=arm.edit_bones.new(n); e.head=a; e.tail=b
    if par: e.parent=arm.edit_bones[par]
bone('hips',J['hips'],J['spine']); bone('spine',J['spine'],J['chest'],'hips'); bone('chest',J['chest'],J['neck'],'spine'); bone('neck',J['neck'],J['head'],'chest'); bone('head',J['head'],J['top'],'neck')
for s,S in((1,'L'),(-1,'R')):
    m=lambda p:(p[0]*s,p[1],p[2])
    bone('clav.'+S,m(J['clav']),m(J['upper']),'chest'); bone('upper.'+S,m(J['upper']),m(J['fore']),'clav.'+S); bone('fore.'+S,m(J['fore']),m(J['hand']),'upper.'+S); bone('hand.'+S,m(J['hand']),m(J['handtip']),'fore.'+S)
    for f,p in F.items():
        for i in range(3): bone(f'{f}{i}.{S}',m(p[i]),m(p[i+1]),'hand.'+S if i==0 else f'{f}{i-1}.{S}')
    bone('thigh.'+S,m(J['thigh']),m(J['shin']),'hips'); bone('shin.'+S,m(J['shin']),m(J['foot']),'thigh.'+S); bone('foot.'+S,m(J['foot']),m(J['toe']),'shin.'+S); bone('toe.'+S,m(J['toe']),m(J['toetip']),'foot.'+S)
bpy.ops.object.mode_set(mode='OBJECT')
for o in C.scene.objects: o.select_set(False)
body.select_set(True); rig.select_set(True); C.view_layer.objects.active=rig
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
un=[v.index for v in L0.vertices if not v.groups]; print('unweighted',len(un),'groups',len(body.vertex_groups))
# the finer body takes its weights from the coarse one
for g in body.vertex_groups: b1.vertex_groups.new(name=g.name)
d=b1.modifiers.new('w','DATA_TRANSFER'); d.object=body; d.use_vert_data=True; d.data_types_verts={'VGROUP_WEIGHTS'}; d.vert_mapping='POLYINTERP_NEAREST'; d.layers_vgroup_select_src='ALL'; d.layers_vgroup_select_dst='NAME'
C.view_layer.objects.active=b1; bpy.ops.object.modifier_apply(modifier='w')
print('weighted L1', sum(1 for v in b1.data.vertices if v.groups), len(b1.data.vertices))
fs=np.zeros(len(L1.polygons),int); L1.attributes['.sculpt_face_set'].data.foreach_get('value',fs); print('L1 sets',len(set(fs)), 'polys',len(fs))
json.dump({'J':J,'F':F,'eye':eye},open('out/joints.json','w'))
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('out/a.blend'))
for o in (b1,*eyes): [setattr(p,'use_smooth',True) for p in o.data.polygons]
skin(b1); skin(eyes[0],(.8,.8,.8)); skin(eyes[1],(.8,.8,.8)); body.hide_render=True
studio(24)
shot('r1.png',(0,0,.88),(2.2,-5.4,1.1),(460,800),85); shot('r2.png',(0,-.03,1.6),(0,-1.6,1.6),(560,640),110); shot('r3.png',(0,-.03,1.6),(1.6,-.2,1.6),(560,640),110)
