import sys; sys.path.insert(0,'.')
from cloth import *
fresh(); body,=load('body1'); B=get(body.data)
keep=in_sets(body.data,{1,18,19,23,24,15,16,13,14})&(B[:,2]<1.06)&(B[:,2]>.05)
o=cut(body,keep,'jeans'); slice_at(o,[((0,0,1.0),(0,0,1),lambda c:c.z>.9),((0,0,.082),(0,-.12,-1),lambda c:c.z<.25)]); me=o.data; P=get(me); net=Net(me); print('jeans',len(P))
hide=cut(body,in_sets(body.data,{1,18,19,23,24,15,16,13,14})&(B[:,2]<1.2)&(B[:,2]>.02),'skin'); hide.modifiers.new('c','COLLISION'); hide.collision.thickness_outer=.003; hide.collision.cloth_friction=6
body.hide_render=True; hide.hide_render=True
j=J['J']; sgn=np.sign(P[:,0]); M=P.copy(); M[:,0]=np.abs(M[:,0]); S,Q,R,D=along(M,[j['thigh'],j['shin'],j['foot']]); z=P[:,2]
leg=step(.84,.76,z); L=np.linalg.norm(np.subtract(j['shin'],j['thigh']))+np.linalg.norm(np.subtract(j['foot'],j['shin']))
soft=net.smooth(P,50,.5,-.52)
me2=me.copy(); put(me2,soft); N=net.smooth(get(me2,3,'normal'),15); N/=np.linalg.norm(N,axis=1)[:,None]
ease=.006+leg*(.009+.007*step(.65,.5,z))
G=soft+N*ease[:,None]
# below the knee a straight tube, wider than the ankle
shin=step(.50,.30,z)*leg; ax=M-Q; r=np.linalg.norm(ax,axis=1); want=.070-.006*step(.3,.1,z); tube=Q+ax/np.maximum(r,1e-4)[:,None]*np.maximum(want,r+.012)[:,None]; tube[:,0]*=sgn
G=G*(1-shin[:,None])+tube*shin[:,None]
end=net.smooth(G,4,.4); hemk=np.zeros(len(P)); hemk[[i for l in loops(me) for i in l if P[i,2]<.3]]=1
Dm=D.copy(); Dm[:,0]*=sgn
for l in loops(me):
    if P[l][:,2].mean()<.3: end[l]=oval(P[l],.011,2)
start=end+Dm*(leg*.036*step(.45,.12,z)+leg*.028*step(.80,.45,z))[:,None]
pin=np.where(hemk>.5,1.0,0); pin=np.maximum(pin,np.where(z>.96,1.0,0))
out=simulate(o,hide,start,end,pin,frames=44,move=26,bending_stiffness=20,mass=.4,tension_stiffness=40,compression_stiffness=25,shear_stiffness=15)
out=net.smooth(out,6,.4,mask=step(.45,.2,z)*(hemk==0)); put(me,out)
a=me.attributes.new('rib','FLOAT','POINT'); a.data.foreach_set('value',hemk)
export(o,'jeans')
weave(o,(.05,.085,.16)); studio(24,strength=.9)
shot('j1.png',(0,0,.5),(0,-4,.7),(460,640),95); shot('j2.png',(0,0,.5),(3.6,-1.6,.7),(460,640),95); shot('j3.png',(0,0,.5),(1.2,3.8,.7),(460,640),95)
