import sys; sys.path.insert(0,'.')
from cloth import *
fresh(); body,=load('body1'); B=get(body.data)
j=J['J']; NECK=(Vector((0,0,1.432)),Vector((0,-.35,1)))
up,fo,ha=[np.array(j[k]) for k in('upper','fore','hand')]; L1=np.linalg.norm(fo-up); L=L1+np.linalg.norm(ha-fo); ax=(ha-fo)/np.linalg.norm(ha-fo)
RIB=.058; HEM=.895
keep=in_sets(body.data,{20,21,11,12,1,19,18,9,10})&(B[:,2]>.80)|((np.abs(B[:,0])>.25)&in_sets(body.data,{11,12,9,10}))
o=cut(body,keep&(B[:,2]<1.5),'hoodie')
planes=[(NECK[0],NECK[1],lambda c:abs(c.x)<.2 and c.z>1.3),((0,0,HEM),(0,0,-1),lambda c:abs(c.x)<.21 and c.z<1.0)]
for s in(1,-1):
    p=ha-ax*RIB; planes.append(((p[0]*s,p[1],p[2]),(ax[0]*s,ax[1],ax[2]),lambda c,s=s:c.x*s>.28))
slice_at(o,planes); me=o.data; P=get(me); net=Net(me); print('hoodie',len(P),[len(l) for l in loops(me)])
# he is softer than the sculpt: no chest muscles through the fleece
soft_all=Net(body.data).smooth(B,90,.5,-.515); b2=body.copy(); b2.data=body.data.copy(); bpy.context.scene.collection.objects.link(b2); put(b2.data,soft_all)
fill=cut(b2,~in_sets(body.data,{9,10})&(B[:,2]<1.5)&(B[:,2]>.3),'skin'); Q=get(fill.data); 
def fall(X,gap=0):
    T0=tree(body); zs=(1.262,.93); xs=np.linspace(-.17,.17,35); pr=[]
    for zz in zs:
        y=[]
        for x in xs:
            h_=T0.ray_cast(Vector((x,-1,zz)),Vector((0,1,0))); y.append(h_[0].y if h_[0] else .02)
        y=np.array(y)
        for _ in range(12): y[1:-1]=(y[:-2]+2*y[1:-1]+y[2:])/4
        pr.append(y)
    t=np.clip((zs[0]-X[:,2])/(zs[0]-zs[1]),0,1); want=np.interp(X[:,0],xs,pr[0])*(1-t)+np.interp(X[:,0],xs,pr[1])*t-.006*np.sin(np.pi*t)-gap
    on=(X[:,1]<-.01)&(np.abs(X[:,0])<.165)&(X[:,2]<1.30)&(X[:,2]>.90); k=on*step(.165,.12,np.abs(X[:,0]))*step(1.30,1.25,X[:,2])
    Y=X.copy(); Y[:,1]=np.where(k>0,X[:,1]*(1-k)+np.minimum(X[:,1],want)*k,X[:,1]); return Y
Q=fall(Q); chest=np.exp(-((Q[:,0])/.05)**2)*step(1.0,1.1,Q[:,2])*step(1.38,1.28,Q[:,2])*(Q[:,1]<0); Q[:,1]-=.012*chest; belly=step(.93,1.02,Q[:,2])*step(1.2,1.08,Q[:,2])*(Q[:,1]<-.02)*step(.17,.06,np.abs(Q[:,0])); Q[:,1]-=.016*belly; put(fill.data,Q)
fill.modifiers.new('c','COLLISION'); fill.collision.thickness_outer=.003; fill.collision.cloth_friction=6
for x in(body,b2,fill): x.hide_render=True
M=P.copy(); M[:,0]=np.abs(M[:,0]); side=np.sign(P[:,0]); S,A,R,D=along(M,[up,fo,ha])
arm=np.where((M[:,0]>.19)&(R<.09),1.0,0)*step(-.02,.05,S); arm=net.smooth(arm[:,None],12)[:,0]
soft=net.smooth(fall(net.smooth(P,70,.5,-.515)),14,.5); me2=me.copy(); put(me2,soft); N=net.smooth(get(me2,3,'normal'),25); N/=np.linalg.norm(N,axis=1)[:,None]
z=P[:,2]; front=step(.02,-.06,P[:,1])
ease=.015+.012*step(1.34,1.15,z)+front*(.012*step(1.25,1.02,z))
ease=ease*(1-arm)+arm*(.016+.012*step(.05,.3,S))
pit=step(.11,.03,np.linalg.norm(M-np.array([.165,.02,1.25]),axis=1)); ease*=1-.45*pit
G=soft+N*ease[:,None]
B_loops=loops(me); ring=np.zeros(len(P)); kind=np.zeros(len(P),int)
for l in B_loops:
    c=P[l].mean(0); k=1 if c[2]>1.35 else 2 if abs(c[0])<.1 else 3; kind[l]=k
    if k==2: G[l]=oval(P[l],.011)
    if k==3: G[l]=P[l]+N[l]*.0095
    if k==1: G[l]=P[l]+N[l]*.009
near=net.smooth((kind>0)[:,None]*1.,3)[:,0]
end=net.smooth(G,4,.4,mask=(kind==0)*1.)
Dm=D.copy(); Dm[:,0]*=side
start=end+Dm*(arm*.085*step(.08,L-RIB,S))[:,None]; start[:,2]-=(1-arm)*.06*step(1.22,HEM,z)
out=simulate(o,fill,start,end,np.where(kind>0,1.0,0),frames=44,move=26,bending_stiffness=2.2,mass=.35,tension_stiffness=18,compression_stiffness=12)
out=net.smooth(out,2,.35,mask=(kind==0)*1.); put(me,out)
parts=[o]
# ribbed bands, knitted in real ridges
def band(name,ring,to,n,ribs,amp,rows=(0,.12,.5,.88,1,1.0,.86),depth=(0,1,1.15,1,.35,-1.6,-2.2)):
    R0=resample(ring,n); c0=R0.mean(0); out_=R0-c0; out_/=np.linalg.norm(out_,axis=1)[:,None]
    tri=np.sin(np.arange(n)/n*ribs*2*np.pi); G=np.zeros((n,len(rows),3))
    for k,(t,d) in enumerate(zip(rows,depth)):
        E=to(R0,t); G[:,k]=E+out_*(d*.0022+(tri*amp*(1 if 0<t<=1 and d>0 else 0)))[:,None]
    return grid(name,G)
for l in B_loops:
    k=kind[l[0]]; r=out[l]
    if k==2:
        parts.append(band('hem',r,lambda R0,t:(lambda c:c+(R0-c)*np.array([1-.015*t,1-.015*t,1])-np.array([0,0,RIB*t-.004]))(R0.mean(0)),360,90,.0012))
    if k==3:
        s=np.sign(r[:,0].mean()); a=ax*np.array([s,1,1]); w=ha*np.array([s,1,1])
        def to(R0,t,a=a):
            c=R0.mean(0); q=R0-c; return c+q*(1-.10*t)+a*(RIB*t-.004)
        parts.append(band('cuff',r,to,144,36,.0011))
for p in parts[1:]: weights_from(p,body)
# the hood: a bag hanging open from the neckline, dropped onto his back
nl=[l for l in B_loops if kind[l[0]]==1][0]; ring=out[nl]; c=ring.mean(0); ang=np.arctan2(ring[:,0],-(ring[:,1]-c[1])); i=np.argsort(ang); ring=ring[i]; ang=ang[i]
U,Vn=120,24; phi=np.linspace(-np.pi,np.pi,U,endpoint=False); A0=np.stack([np.interp(phi,np.r_[ang-2*np.pi,ang,ang+2*np.pi],np.tile(ring[:,d],3)) for d in range(3)],1)
back=.5-.5*np.cos(phi); b3=back**1.6; outd=np.stack([np.sin(phi),-np.cos(phi),0*phi],1)
v=np.linspace(0,1,Vn); H=np.zeros((U,Vn,3))
for u in range(U):
    b=back[u]; k=b3[u]
    pts=np.array([[0,0],[.016+.02*k,.010-.03*k],[.030+.050*k,.012-.15*k],[.040+.085*k,.022-.12*k],[.038+.10*k,.040+.0*k],[.024+.085*k,.058+.02*k]])
    d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]; d/=d[-1]
    r=np.interp(v,d,pts[:,0]); h=np.interp(v,d,pts[:,1]); H[u]=A0[u]+outd[u]*r[:,None]+np.array([0,0,1])*h[:,None]
hood=grid('hood',H); hn=Net(hood.data); Hs=hn.smooth(H.reshape(-1,3),6,.5,mask=(np.tile(np.arange(Vn),U)>0)*1.)
o.modifiers.new('c','COLLISION'); o.collision.thickness_outer=.003; o.collision.thickness_inner=.01; o.collision.cloth_friction=10
pinh=(np.tile(np.arange(Vn),U)<2)*1.; pinh=np.maximum(pinh,np.repeat(step(.30,.08,back),Vn)*.9)
hs=simulate(hood,o,Hs,Hs,pinh,frames=36,move=2,bending_stiffness=14,mass=.35,tension_stiffness=25,compression_stiffness=20,gap=.003,sgap=.0015)
hs=hn.smooth(hs,2,.35,mask=1-pinh)
o.modifiers.clear()
m=hood.modifiers.new('s','SOLIDIFY'); m.thickness=.006; m.offset=0; m.use_rim=True; bpy.context.view_layer.objects.active=hood; bpy.ops.object.modifier_apply(modifier='s'); bpy.ops.object.select_all(action='DESELECT')
weights_from(hood,o); parts.append(hood)
# the pocket, and the cords
T=tree(o); TH=tree(o,hood)
def hit(x,z,t=T): h=t.ray_cast(Vector((x,-1,z)),Vector((0,1,0))); return np.array(h[0]) if h[0] else None
gx,gz=41,25; G=np.zeros((gx,gz,3))
for a in range(gx):
    for b in range(gz):
        t=b/(gz-1); zz=HEM+.004+t*.165; half=.118-.044*step(.28,1,t); x=(a/(gx-1)*2-1)*half; G[a,b]=hit(x,zz)
pk=grid('pocket',G,False); pn=Net(pk.data); g=pn.smooth(G.reshape(-1,3),8,.5).reshape(gx,gz,3)
e=np.minimum(np.linspace(0,1,gx),1-np.linspace(0,1,gx))*2; tt=np.linspace(0,1,gz)
g[:,:,1]-=.0045+.007*np.sqrt(np.clip(e*2.2,0,1))[:,None]*np.sqrt(np.clip((1-tt)*3,0,1))[None]*np.clip(.25+tt*2,0,1)
put(pk.data,g.reshape(-1,3)); m=pk.modifiers.new('s','SOLIDIFY'); m.thickness=.005; m.offset=1; bpy.context.view_layer.objects.active=pk; bpy.ops.object.modifier_apply(modifier='s'); weights_from(pk,o); parts.append(pk)
def tube(name,path,r,n=8):
    path=np.array(path); t=np.gradient(path,axis=0); t/=np.linalg.norm(t,axis=1)[:,None]; G=np.zeros((len(path),n,3)); ref=np.array([1.,0,0])
    for k in range(len(path)):
        a=np.cross(t[k],ref); a/=np.linalg.norm(a); b=np.cross(t[k],a); rr=r[k] if hasattr(r,'__len__') else r
        for q in range(n): w=q/n*2*np.pi; G[k,q]=path[k]+(a*np.cos(w)+b*np.sin(w))*rr
    return grid(name,G,False,True)
cords=[]
for s,ln in((1,.185),(-1,.165)):
    top=hit(.030*s,1.395,TH); path=[]
    for t in np.linspace(0,1,40):
        zz=1.405-ln*t; x=s*(.030+.012*np.sin(t*2.4)); h=hit(x,zz,TH); path.append(h+np.array([0,-.0045,0]))
    path=np.array(path); 
    for _ in range(6): path[1:-1]=(path[:-2]+path[2:]+2*path[1:-1])/4
    path[0]+=np.array([0,.012,.006]); c_=tube('cord',path,.0031); weights_from(c_,o); cords.append(c_)
    tip=tube('tip',path[-1]+np.linspace(0,1,6)[:,None]*np.array([0,0,-.026]),[.0036,.0040,.0040,.0040,.0040,.0030]); weights_from(tip,o); cords.append(tip)
bpy.data.libraries.write('out/hoodie.blend',set(parts+cords),fake_user=True)
for p in parts: weave(p,(.022,.025,.023))
for p in cords: weave(p,(.6,.62,.6))
for x in (body,): x.hide_render=False; skin(x); [setattr(q,'use_smooth',True) for q in x.data.polygons]
studio(24,strength=.9)
shot('h1.png',(0,0,1.2),(0,-4,1.3),(620,700),140); shot('h2.png',(0,0,1.2),(3.4,-2,1.4),(620,700),140); shot('h3.png',(0,0,1.2),(1.5,3.7,1.6),(620,700),140)
