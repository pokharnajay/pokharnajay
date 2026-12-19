import sys; sys.path.insert(0,'.')
from cloth import *
rng=np.random.default_rng(7)
fresh(); b,eR,eL=load('body1','GEO-body_male_realistic.eye.R','GEO-body_male_realistic.eye.L'); me=b.data; B=get(me); net=Net(me)
g=lambda P,c,r: np.exp(-(np.linalg.norm((P-np.array(c))/np.array(r),axis=1)**2))
mir=lambda P,c,r: g(P,c,r)+g(P,(-c[0],c[1],c[2]),r)
E=np.array(J['eye'][1][:3]); E[0]=(J['eye'][1][0]-J['eye'][0][0])/2; R=.0144
MOUTH=np.array([0,-.167,1.5126])
# ---- a younger, softer face: fuller lips, a hint of a smile, a lighter jaw
F=B.copy()
F[:,1]-=.0022*mir(B,(.010,-.168,1.5065),(.022,.02,.006))+.0016*mir(B,(.010,-.170,1.5185),(.020,.02,.005))
k=mir(B,(.037,-.145,1.5126),(.014,.03,.012)); F[:,2]+=.0030*k; F[:,1]+=.0012*k; F[:,0]+=np.sign(B[:,0])*.0012*k
k=mir(B,(.052,-.125,1.552),(.022,.03,.018)); F[:,1]-=.0022*k; F[:,0]+=np.sign(B[:,0])*.0015*k
k=mir(B,(.062,-.07,1.505),(.03,.05,.03)); F[:,0]-=np.sign(B[:,0])*.0035*k
k=mir(B,(.014,-.185,1.553),(.011,.016,.010)); F[:,0]+=np.sign(B[:,0])*.0012*k
B=F; put(me,B); me.update()
T=tree(b); N=get(me,3,'normal')
# ---- where the lids meet the eye, found by looking at it from the front
def eye_edges(s):
    c=E*np.array([s,1,1]); xs=np.linspace(-.0215,.0215,44)+c[0]; lo=[];hi=[];X=[]
    for x in xs:
        zs=np.linspace(-.014,.014,113)+c[2]; seen=[]
        for z in zs:
            dx,dz=x-c[0],z-c[2]; q=R*R-dx*dx-dz*dz
            if q<=0: continue
            h=T.ray_cast(Vector((x,-1,z)),Vector((0,1,0)))[0]
            if h is None or h.y>c[1]-np.sqrt(q): seen.append(z)
        if len(seen)>2: X.append(x-c[0]); lo.append(seen[0]-c[2]); hi.append(seen[-1]-c[2])
    return np.array(X),np.array(lo),np.array(hi)
X,lo,hi=eye_edges(1); print('eye opening',len(X),'x',X.min().round(4),X.max().round(4),'up',hi.max().round(4),'down',lo.min().round(4))
fit=lambda y: np.polyfit(X,y,4)
pl,ph=fit(lo),fit(hi); x0,x1=X.min(),X.max()
Bl=B.copy(); xm,hw=(x0+x1)/2,(x1-x0)/2
for s in(1,-1):
    c=E*np.array([s,1,1]); d=B-c; x=d[:,0]*s; y,z=d[:,1],d[:,2]
    xc=np.clip(x,x0,x1); zu=np.polyval(ph,xc); zl=np.polyval(pl,xc); mid=(zu+zl)/2; Rx=np.sqrt(np.maximum(R*R-xc*xc,1e-6))
    amp=np.clip(1-((x-xm)/(hw*1.10))**2,0,1)**.5*step(.006,-.003,y)
    full=(np.arcsin(np.clip(zu/Rx,-1,1))-np.arcsin(np.clip(zl/Rx,-1,1))+.05)
    up=(z>mid)&(z<zu+.020); w=up*step(.0175,.0005,z-zu)*amp; ang=-full*w
    ce,se=np.cos(ang),np.sin(ang); M2=np.stack([0*y,y*ce+z*se-y,-y*se+z*ce-z],1)
    marg=(w>.97)*1.; M2=net.smooth(M2,5,.5,mask=1-marg); Bl+=M2
    dn=(z<=mid)&(z>zl-.010); Bl[:,2]+=dn*step(.010,0,zl-z)*amp*.0010
    q=Bl-c; rr=np.linalg.norm(q,axis=1); k=(w>.02)&(q[:,1]<-.002); out=np.maximum(rr,R+.0013)/np.maximum(rr,1e-6); Bl[k]=(c+q*out[:,None])[k]
# ---- hair map: where it starts, all the way round
HC=np.array([0,-.03,1.60])
def sph(P): d=P-HC; return np.degrees(np.arctan2(np.abs(d[:,0]),-d[:,1])),np.degrees(np.arctan2(d[:,2],np.hypot(d[:,0],d[:,1]))),np.degrees(np.arctan2(d[:,0],-d[:,1]))
AZ=[0,20,36,46,53,60,68,75,82,90,100,108,118,135,155,180]; EL=[39.5,40,41,39,31,19,5,-16,-20,8,9,-6,-24,-38,-42,-42]
def above(P): a,e,_=sph(P); return e-np.interp(a,AZ,EL)
def top(P): a,e,_=sph(P); return step(24,50,e-8*step(60,150,a)*0)
ear=in_sets(me,{4,5}); face=B[:,2]>1.42
# ---- colour
srgb=lambda *c: np.array(c,float)/255
C=np.tile(srgb(238,198,170),(len(B),1))
def mix(c,k): 
    global C
    k=np.clip(k,0,1)[:,None]; C=C*(1-k)+np.array(c)/255*k
noise=net.smooth(rng.normal(size=(len(B),1)),4)[:,0]; noise/=noise.std(); fine=rng.normal(size=len(B))
C*=(1+.012*noise+.010*fine)[:,None]
mix((228,158,138),.36*mir(B,(.052,-.125,1.553),(.022,.05,.020))); mix((226,152,132),.36*g(B,(0,-.19,1.556),(.020,.03,.014)))
mix((222,150,130),.42*ear); mix((240,206,174),.35*g(B,(0,-.14,1.66),(.05,.05,.03)))
for s in(1,-1):
    c=E*np.array([s,1,1]); mix((186,132,114),.36*g(B,c+[.002*s,-.01,-.017],(.017,.03,.006))); mix((200,146,126),.38*g(B,c+[0,-.01,.013],(.020,.03,.007))); mix((190,110,98),.6*g(B,c+[-.019*s,-.004,-.002],(.005,.01,.005)))
lips=in_sets(me,{7,8,22}); t=B-MOUTH; ax=np.abs(t[:,0]); z=t[:,2]-.0030*(ax/.037)**2
up_=.0098*np.sqrt(np.clip(1-(ax/.034)**1.7,0,1))*(1-.16*np.exp(-(ax/.005)**2)); dn_=.0115*np.sqrt(np.clip(1-(ax/.032)**2,0,1))
lip=step(1.15,.85,np.where(z>0,z/np.maximum(up_,1e-5),-z/np.maximum(dn_,1e-5)))*(ax<.036)*(B[:,1]<-.12); mix((200,122,112),.72*lip); mix((120,58,54),.85*np.exp(-(z/.0011)**2)*(ax<.037)*(B[:,1]<-.12))
mix((150,92,76),.8*mir(B,(.0085,-.172,1.5465),(.0045,.012,.0028)))
# beard, dense at chin and lip, thin along the jaw
def beard(P):
    q=P-MOUTH; a=np.abs(q[:,0]); zz=q[:,2]; az=np.degrees(np.arctan2(a,-(P[:,1]+.05)))
    hi_=np.interp(az,[0,8,15,22,30,42,58,74,86,94,101],[.0275,.0265,.0205,.0130,.0045,.0005,.0020,.0120,.034,.062,.088])
    lo2=np.interp(az,[0,25,50,75,90,101],[1.4475,1.450,1.458,1.474,1.488,1.505])
    soft=np.interp(az,[0,20,35,90],[.0022,.0035,.011,.010])
    k=step(0,1,(hi_-zz)/soft)*step(0,.013,P[:,2]-lo2)*step(103,96,az)*(P[:,1]<.0)
    thin=1-.62*np.exp(-((a-.0185)/.0085)**2-((zz+.0185)/.0065)**2)-.35*np.exp(-(a/.0022)**2)*(zz>0)
    thin*=1-.30*step(26,44,az)*step(80,62,az)*step(-.02,.0,zz)
    return np.clip(k*thin,0,1)*(1-np.clip(lip_at(P)*1.5,0,1))
def lip_at(P):
    t=P-MOUTH; ax=np.abs(t[:,0]); z=t[:,2]-.003*(ax/.037)**2; u=.0098*np.sqrt(np.clip(1-(ax/.034)**1.7,0,1)); d=.0115*np.sqrt(np.clip(1-(ax/.032)**2,0,1)); return step(1.42,1.0,np.where(z>0,z/np.maximum(u,1e-5),-z/np.maximum(d,1e-5)))*(ax<.036)
bd=beard(B)*face*(~ear); mix((74,62,58),.72*net.smooth(bd[:,None],2)[:,0])
# brows
def brow(P):
    d=P-E*np.array([1,1,1]); x=np.abs(P[:,0])-E[0]; u=(x+.0265)/.054; line=.0205+.0050*np.sin(np.clip(u,0,1)*2.3)-.0065*step(.62,1,u); th=.0046*(1-.60*step(.45,1.0,u))*(.72+.28*step(0,.3,u))
    return step(1.25,.6,np.abs(P[:,2]-E[2]-line)/th)*step(-.04,.30,u)*step(1.04,.90,u)*(P[:,1]<-.09),u
bw,_=brow(B); mix((70,52,45),.62*net.smooth(bw[:,None],1)[:,0])
hm=step(-3,7,above(B)+noise*1.0)*(~ear)*face; mix((40,30,27),hm*(.50+.44*step(6,34,above(B))))
# hands and feet: rosy knuckles and tips, pale nails
NAIL={67,71,75,79,83,87,91,95,99,103, 42,43,44,45,47,51,55,59,63,37}; nail=in_sets(me,NAIL); TIP={66,70,74,78,82,86,90,94,98,102,46,50,54,58,62,36,38,39,40,41}; tip=net.smooth(in_sets(me,TIP)[:,None]*1.,4)[:,0]
KN={65,69,73,77,81,85,89,93,97,101}; kn=net.smooth(in_sets(me,KN)[:,None]*1.,5)[:,0]; mix((214,140,120),.40*tip); mix((206,138,116),.30*kn*(N[:,1]>0)); mix((236,190,176),.75*nail)
lo_=B[:,2]<.2; mix((205,146,120),.35*lo_*step(.05,.0,B[:,2]))
# ---- strands
F_=np.array([p.vertices[:] for p in me.polygons]) if all(len(p.vertices)==4 for p in me.polygons) else np.array([list(p.vertices)[:4] if len(p.vertices)>3 else list(p.vertices)+[p.vertices[2]] for p in me.polygons])
def scatter(mask,n,dens):
    f=F_[mask[F_].max(1)>0]; a=B[f]; ar=np.linalg.norm(np.cross(a[:,2]-a[:,0],a[:,3]-a[:,1]),axis=1); out=[];nn=[]
    tot=0
    while tot<n:
        i=rng.choice(len(f),n*2,p=ar/ar.sum()); u,v=rng.random((2,n*2,1)); p=(a[i,0]*(1-u)+a[i,1]*u)*(1-v)+(a[i,3]*(1-u)+a[i,2]*u)*v; nrm=N[f[i]].mean(1)
        k=rng.random(len(p))<dens(p); out.append(p[k]); nn.append(nrm[k]); tot+=k.sum()
    P=np.vstack(out)[:n]; M=np.vstack(nn)[:n]; return P,M/np.linalg.norm(M,axis=1)[:,None]
unit=lambda v: v/np.maximum(np.linalg.norm(v,axis=1),1e-9)[:,None]
def near_skin(P):
    q=np.zeros_like(P); n=np.zeros_like(P)
    for i,p in enumerate(P):
        h=T.find_nearest(Vector(p)); q[i]=h[0]; n[i]=h[1]
    return q,n
def lie(v,n): return unit(v-n*(v*n).sum(1)[:,None])
# the hair: swept up and over to his left, short at the sides
NH=3400; SEG=7
root,nr=scatter(hm*(~ear)>.05,NH,lambda p:step(-1,6,above(p))*(.55+.45*top(p))*(np.abs(p[:,0])<.2))
az,el,saz=sph(root); tp=top(root); frt=step(100,15,az)*tp; lay=rng.random(NH)
Ln=.006+.012*step(3,28,above(root))*(1-tp)+tp*(.046+.016*frt); Ln*=.85+.3*rng.random(NH)
down=np.tile([0,.30,-1.],(NH,1)); swept=np.stack([.62-.35*step(60,160,az)+0*tp,1.0-.25*frt,0*tp],1); fl=down*(1-tp)[:,None]+swept*tp[:,None]
nc=330; ci=rng.choice(NH,nc,replace=False); cl=ci[np.argmin(((root[:,None]-root[ci][None])**2).sum(-1),1)]
cn=(rng.normal(size=(NH,3))*.22)[cl]; own=rng.normal(size=(NH,3))*.10; tall=(.0045+.0185*lay+.008*(rng.random(NH)-.5)[cl])*(1+.55*frt)*tp+.0012*(1-tp)
P=root.copy(); S=[root-nr*.0004]
for i in range(1,SEG):
    t=i/(SEG-1); q,n=near_skin(P); f=lie(fl,n); go=.35+.95*t if True else 1
    d=unit(f+cn*tp[:,None]*(.5+t)+own*(.5+.5*tp[:,None])); P=P+d*(Ln/(SEG-1)*(go*tp+(1-tp)))[:,None]
    q,n=near_skin(P); h=tall*(1-(1-t)**2.4)*(1-.30*t*t)+.0007; P=q+n*h[:,None]; S.append(P.copy())
H=np.stack(S,1)
pull=(np.linspace(0,1,SEG)**1.5*.50)[None,:,None]*tp[:,None,None]; H=H+(H[cl]-H)*pull
np.save('out/hair.npy',H.astype(np.float32))
def short(mask,n,dens,ln,flow,seg,lift):
    r,nn=scatter(mask,n,dens); L=ln(r); f=flow(r); S=[r]; p=r
    for i in range(1,seg):
        t=i/(seg-1); d=unit(lie(f,nn)*(.6+.5*t)+nn*lift*(1-t*.7)+rng.normal(size=r.shape)*.16); p=p+d*(L/(seg-1))[:,None]; S.append(p)
    return np.stack(S,1).astype(np.float32)
bf=lambda r:np.stack([np.sign(r[:,0])*(.35+6*np.abs(r[:,0])*(r[:,2]>MOUTH[2])),-.25+0*r[:,0],-1+0*r[:,0]],1)
beard_=short((bd>.03),5200,lambda p:beard(p)**1.1,lambda r:.0036+.0030*step(.045,.0,np.abs(r[:,0]))*(r[:,2]<MOUTH[2])+.002*rng.random(len(r)),bf,3,.42)
def bflow(r): u=brow(r)[1]; return np.stack([np.sign(r[:,0])*(.35+1.0*step(0,.5,u)),0*u,1.0-1.25*step(0,.75,u)],1)
brow_=short(bw>.02,820,lambda p:brow(p)[0],lambda r:.0075+.002*rng.random(len(r)),bflow,3,.22)
la=[];lc=[]
for s in(1,-1):
    c=E*np.array([s,1,1])
    for k in range(46):
        x=x0*.93+(x1-x0)*.93*(k+rng.random()*.6)/46; z=np.polyval(ph,x); zz=np.polyval(pl,x); rx=np.sqrt(R*R-x*x); l=.0052+.002*max(0,x/x1)
        for z_,o_,to in((z,np.array([x*s*18,-1,.45]),la),(zz-.0004,np.array([x*s*18,-1,-.55]),lc)):
            y=-np.sqrt(max(R*R-x*x-z_*z_,1e-6))-.0014; r=c+np.array([x*s,y,z_]); o_=o_/np.linalg.norm(o_); to.append([r,r+o_*l*.55,r+o_*l*.95+np.array([0,0,l*.30])])
np.savez('out/fur.npz',beard=beard_,brow=brow_,lash=np.array(la,np.float32),shut=np.array(lc,np.float32))
ca=me.color_attributes.new('Col','BYTE_COLOR','POINT'); lin=np.where(C<=.04045,C/12.92,((C+.055)/1.055)**2.4); ca.data.foreach_set('color',np.c_[lin,np.ones(len(C))].ravel().astype(np.float32))
b.shape_key_add(name='Basis'); sk=b.shape_key_add(name='blink'); sk.data.foreach_set('co',Bl.ravel()); sk.value=0
json.dump({'up':ph.tolist(),'lo':pl.tolist(),'x':[x0,x1],'E':E.tolist(),'R':R},open('out/eye.json','w'))
bpy.data.libraries.write('out/head.blend',{b},fake_user=True)
# ---- look
def ribbons(name,H,w,col,rough=.45):
    n,s,_=H.shape; t=np.gradient(H,axis=1); t/=np.maximum(np.linalg.norm(t,axis=2),1e-9)[...,None]; out=unit((H-HC).reshape(-1,3)).reshape(H.shape); sd=np.cross(t,out); sd/=np.maximum(np.linalg.norm(sd,axis=2),1e-9)[...,None]; wd=w*(1-np.linspace(0,1,s)**2*.85)[None,:,None]
    V=np.stack([H-sd*wd,H+sd*wd],2).reshape(-1,3); i=(np.arange(n)[:,None]*s+np.arange(s-1)[None]).ravel()*2; f=np.stack([i,i+1,i+3,i+2],1); m=bpy.data.meshes.new(name); m.from_pydata(V.tolist(),[],f.tolist()); o=bpy.data.objects.new(name,m); bpy.context.scene.collection.objects.link(o); weave(o,col,rough); return o
ribbons('hair',H,.0010,(.010,.007,.006)); ribbons('beard',beard_,.00042,(.012,.008,.006)); ribbons('brow',brow_,.00042,(.010,.007,.006)); l1=ribbons('lash',np.array(la),.0003,(.005,.004,.004)); l2=ribbons('shut',np.array(lc),.0003,(.005,.004,.004)); l2.hide_render=True
skin(b); mt=b.data.materials[0]; a=mt.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name='Col'; mt.node_tree.links.new(a.outputs[0],mt.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
for s_,e in((-1,eR),(1,eL)):
    skin(e,(.8,.78,.76)); e.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.08
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.0070,location=E*np.array([s_,1,1])+np.array([0,-R+.0007,0]),segments=32,ring_count=16); o=bpy.context.object; o.scale=(1,.18,1); skin(o,(.035,.015,.008)); o.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.05
for o in(b,eR,eL): [setattr(p,'use_smooth',True) for p in o.data.polygons]
studio(40,strength=.7)
at=(0,-.03,1.595)
shot('f1.png',at,(0,-1.7,1.60),(560,640),115); shot('f2.png',at,(1.15,-1.2,1.63),(560,640),115); shot('f3.png',at,(1.7,0,1.62),(560,640),115)
sk.value=1; l1.hide_render,l2.hide_render=True,False; shot('f4.png',at,(0.5,-1.6,1.60),(560,640),115); sk.value=0; l1.hide_render,l2.hide_render=False,True; shot('f5.png',at,(-.9,1.4,1.75),(560,640),115)
