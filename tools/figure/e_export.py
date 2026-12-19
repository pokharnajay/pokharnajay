# Packs him for the web: one gzipped file, bind pose in scene units.
import sys; sys.path.insert(0,'.')
from cloth import *
import gzip, struct, time
K=1.95; HIPZ=.872
to=lambda P:np.stack([P[...,0]*K,(P[...,2]-HIPZ)*K+.98,-P[...,1]*K],-1)
fresh()
def all_(f):
    with bpy.data.libraries.load(f'out/{f}.blend') as (s,d): d.objects=s.objects
    for o in d.objects: bpy.context.scene.collection.objects.link(o)
    return list(d.objects)
body,=all_('head'); hood=all_('hoodie'); jeans,=all_('jeans'); worn={o.name[:4]:o for o in all_('worn')}
JJ,FF=J['J'],J['F']; SIDES=(('L',1),('R',-1)); FN=['thumb','index','middle','ring','pinky']
BONES=['hips','spine','chest','neck','head','hem']+[f'{b}.{S}' for S,_ in SIDES for b in ['clav','upper','upperT','elbow','fore','foreT','hand']+[f'{f}{i}' for f in FN for i in range(3)]+['thigh','thighT','knee','shin','foot','toe']]
BI={b:i for i,b in enumerate(BONES)}; NB=len(BONES)
def tris(me): me.calc_loop_triangles(); t=np.zeros(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('vertices',t); return t.reshape(-1,3)
def dense(o):
    W=np.zeros((len(o.data.vertices),NB)); names=[g.name for g in o.vertex_groups]
    for v in o.data.vertices:
        for g in v.groups:
            n=names[g.group]
            if n in BI: W[v.index,BI[n]]+=g.weight
    return W
def move(W,src,dst,k=1):
    for a in src: m=W[:,BI[a]]*k; W[:,BI[a]]-=m; W[:,BI[dst]]+=m
def finish(W,P,kind,arm=None):
    for S,s in SIDES:
        q=P*np.array([s,1,1]); A=lambda n:np.array(JJ[n])
        if kind=='cloth': move(W,[f'hand.{S}']+[f'{f}{i}.{S}' for f in FN for i in range(3)],f'fore.{S}'); move(W,[f'thigh.{S}',f'shin.{S}',f'foot.{S}',f'toe.{S}'],'hips')
        if kind=='jeans': move(W,[f'foot.{S}',f'toe.{S}'],f'shin.{S}')
        along_=lambda a,b:np.clip(((q-A(a))@(A(b)-A(a)))/((A(b)-A(a))@(A(b)-A(a))),0,1)
        for a,b,x,y in(('upper','upperT','upper','fore'),('fore','foreT','fore','hand'),('thigh','thighT','thigh','shin')): move(W,[f'{a}.{S}'],f'{b}.{S}',step(.05,.95,along_(x,y)))
        for h,j,r,up,dn in(('elbow','fore',.05,'upperT','fore'),('knee','shin',.065,'thighT','shin')):
            k=.75*np.exp(-(np.linalg.norm(q-A(j),axis=1)/r)**2*.5); move(W,[f'{up}.{S}',f'{dn}.{S}'],f'{h}.{S}',k)
    if kind=='cloth': move(W,['head','neck'],'chest'); z=P[:,2]; k=step(.99,.90,z)*(np.abs(P[:,0])<.21)*(1-(arm if arm is not None else 0))*.85; move(W,['hips','spine'],'hem',k)
    if kind=='jeans': move(W,['spine','chest'],'hips')
    if kind=='skin':  # the skull is rigid: all above the jaw's underside goes with the head, or a turn would slide the face off the eyes and beard
        y,z=-P[:,1],P[:,2]; jaw=1.432+np.clip(.15-y,0,.2)*.42; k=step(-.022,.004,z-jaw)*(np.abs(P[:,0])<.14); rest=[b for b in BONES if b!='head']; move(W,rest,'head',k)
    W/=np.maximum(W.sum(1),1e-9)[:,None]; i=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,i,1); w/=w.sum(1)[:,None]; w=np.round(w*255).astype(int); w[:,0]+=255-w.sum(1); return i.astype(np.uint8),w.astype(np.uint8)
# every separate piece faces outward
def outward(o):
    bm=bmesh.new(); bm.from_mesh(o.data); seen=set()
    for f0 in bm.faces:
        if f0 in seen: continue
        st=[f0]; seen.add(f0); comp=[]
        while st:
            f=st.pop(); comp.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g not in seen: seen.add(g); st.append(g)
        c=sum((f.calc_center_median() for f in comp),Vector())/len(comp)
        if sum(f.calc_area()*(f.calc_center_median()-c).dot(f.normal) for f in comp)<0: bmesh.ops.reverse_faces(bm,faces=comp)
    bm.to_mesh(o.data); bm.free()
for o in hood[:]+list(worn.values()):
    if not o.name.startswith('hoodie'): outward(o)
# the hood falls down his back instead of standing off it
hd=next(o for o in hood if o.name=='hood'); P=get(hd.data); kk=np.clip(P[:,1]-.05,0,None)
P[:,2]-=kk*.86+1.6*kk*kk; P[:,1]=np.where(kk>0,.05+kk*.56,P[:,1]); P[:,0]*=1-.5*np.clip(kk,0,.16)
back=next(o for o in hood if o.name=='hoodie'); bt=BVHTree.FromPolygons([v.co for v in back.data.vertices],[tuple(p.vertices) for p in back.data.polygons])
for _ in range(3):
    push=np.zeros_like(P)
    for i in np.flatnonzero(kk>.005):
        c,n,_i,_d=bt.find_nearest(Vector(P[i]))
        if n.y<.1: continue
        gap=(Vector(P[i])-c).dot(n)
        if gap<.007: push[i]=np.array(n)*(.007-gap)
    P+=push
put(hd.data,Net(hd.data).smooth(P,2,.4,mask=(kk>.01)*1.))
# the waist of the jeans is tucked in under the hoodie
P=get(jeans.data); NJ=get(jeans.data,3,'normal'); k=step(.875,.93,P[:,2]); P-=NJ*(.016*k)[:,None]; put(jeans.data,P)
bm=bmesh.new(); bm.from_mesh(jeans.data); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.z>.965],context='VERTS'); bm.to_mesh(jeans.data); bm.free()
# the hem and the pocket sit outside the jeans
TJ=tree(jeans)
for o in hood:
    P=get(o.data); lo=np.where((P[:,2]<.95)&(np.abs(P[:,0])<.23))[0]; gap=.0075 if not o.name.startswith('pocket') else .013
    for i in lo:
        h=TJ.find_nearest(Vector(P[i])); n=np.array(h[1]); n[2]*=.2; n/=np.linalg.norm(n); d=(P[i]-np.array(h[0]))@n
        if d<gap+.004 and h[3]<.05: P[i]+=n*(gap-d+.004*np.clip((d+.01)/.02,0,1)) if d<gap else 0
    put(o.data,Net(o.data).smooth(P,1,.3,mask=np.isin(np.arange(len(P)),lo)*1.) if o.name.startswith('hoodie') else P)
srgb=lambda *c:np.array(c,float)/255
# --- skin: only what shows
P=get(body.data); ax=np.array(JJ['hand'])-np.array(JJ['fore']); L=np.linalg.norm(ax); ax/=L; q=P*np.where(P[:,:1]<0,-1,1)*np.array([1,0,0])+P*np.array([0,1,1]); past=(q-np.array(JJ['fore']))@ax
keep=(P[:,2]>1.385)&(np.abs(P[:,0])<.14)|((np.abs(P[:,0])>.30)&(past>L-.05))|(P[:,2]<.20)
W=dense(body); i4,w4=finish(W,P,'skin'); Bl=np.zeros(len(P)*3); body.data.shape_keys.key_blocks['blink'].data.foreach_get('co',Bl); Bl=Bl.reshape(-1,3)-P
c=np.zeros(len(P)*4,np.float32); body.data.color_attributes['Col'].data.foreach_get('color_srgb',c); C=c.reshape(-1,4)[:,:3]
T=tris(body.data); T=T[keep[T].all(1)]; used=np.unique(T); re=np.full(len(P),-1); re[used]=np.arange(len(used))
meshes=[dict(name='skin',P=P[used],T=re[T],i=i4[used],w=w4[used],C=C[used],blink=Bl[used])]
# --- cloth, all in one
PP=[];TT=[];I=[];Wt=[];CC=[];n=0
for o in hood+[jeans]:
    P=get(o.data); nm=o.name; arm=None
    if nm.startswith('hoodie'): print('waist',np.abs(P[P[:,2]<.99][:,0]).max().round(3),np.sort(np.abs(P[(P[:,2]<.99)][:,0]))[::400].round(2))
    if nm.startswith('cuff'): arm=1.
    ii,ww=finish(dense(o),P,'jeans' if o is jeans else 'cloth',arm)
    if o is jeans:
        z=P[:,2]; M=P.copy(); M[:,0]=np.abs(M[:,0]); S,Q,R,D=along(M,[JJ['thigh'],JJ['shin'],JJ['foot']]); d=(M-Q)/np.maximum(R,1e-4)[:,None]; fr=-d[:,1]; sd=d[:,0]
        col=np.tile(srgb(54,74,104),(len(P),1)); f=.55*step(.1,.9,fr)*(np.exp(-((z-.66)/.12)**2)+.8*np.exp(-((z-.43)/.07)**2))+.35*step(.3,.9,-fr)*np.exp(-((z-.80)/.08)**2); col=col*(1-f[:,None])+srgb(112,136,168)*f[:,None]
        seam=np.exp(-((d[:,1])/.10)**2)*(np.abs(sd)>.8)*(z<.82); col*=(1-.28*seam)[:,None]; col*=(1-.25*step(.105,.09,z))[:,None]; col*=(1+.03*np.random.default_rng(1).normal(size=len(P)))[:,None]
    else: col=np.tile(srgb(*((222,228,224) if nm.startswith('cord') else (150,156,158) if nm.startswith('tip') else (38,44,41) if nm[:3] in('hem','cuf') else (48,55,52))),(len(P),1))
    PP.append(P);TT.append(tris(o.data)+n);I.append(ii);Wt.append(ww);CC.append(np.clip(col,0,1)); n+=len(P)
meshes.append(dict(name='cloth',P=np.vstack(PP),T=np.vstack(TT),i=np.vstack(I),w=np.vstack(Wt),C=np.vstack(CC)))
for nm in('fram','lens','pods'):
    o=worn[nm]; P=get(o.data); meshes.append(dict(name={'fram':'frame'}.get(nm,nm),P=P,T=tris(o.data),C=np.tile({'fram':srgb(22,23,25),'lens':srgb(255,255,255),'pods':srgb(246,247,248)}[nm],(len(P),1))))
# --- how much sky each point sees
t=time.time(); V=np.vstack([m['P'] for m in meshes[:2]]); F=np.vstack([meshes[0]['T'],meshes[1]['T']+len(meshes[0]['P'])]); bvh=BVHTree.FromPolygons(V.tolist(),F.tolist())
g=np.arange(48)+.5; ph=np.pi*(1+5**.5)*g; rz=np.sqrt(1-g/48); dirs=np.stack([np.sqrt(1-rz**2)*np.cos(ph),np.sqrt(1-rz**2)*np.sin(ph),rz],1)
for m in meshes[:2]:
    P=m['P'];T=m['T']; fn=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); N=np.zeros_like(P); [np.add.at(N,T[:,k],fn) for k in range(3)]; N/=np.maximum(np.linalg.norm(N,axis=1),1e-12)[:,None]
    a=np.where(np.abs(N[:,:1])<.9,[[1.,0,0]],[[0,1.,0]]); u=np.cross(N,a); u/=np.linalg.norm(u,axis=1)[:,None]; v=np.cross(N,u); ao=np.zeros(len(P)); org=P+N*.0012
    for d in dirs:
        D=u*d[0]+v*d[1]+N*d[2]
        for k in range(len(P)):
            h=bvh.ray_cast(org[k],D[k],.22)[3]
            if h is not None: ao[k]+=1-h/.22*.6
    ao=1-ao/48; nt=np.zeros((len(P),1)); e=np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); dg=np.bincount(e.ravel(),minlength=len(P)).astype(float)[:,None]; x=ao[:,None]
    for _ in range(2): y=np.zeros_like(x); np.add.at(y,e[:,0],x[e[:,1]]); np.add.at(y,e[:,1],x[e[:,0]]); x=.5*x+.5*y/np.maximum(dg,1)
    if m['name']=='cloth':  # the seat of the jeans is only dark while the hoodie hangs over it
        z=P[:,2]; seat=np.arange(len(P))>=len(P)-len(jeans.data.vertices); x[:,0]=np.where(seat,np.maximum(x[:,0],.84*step(.80,.86,z)),x[:,0])
    m['ao']=np.clip(x[:,0],0,1); print(m['name'],'ao',m['ao'].min().round(2),m['ao'].mean().round(2),round(time.time()-t),'s')
# --- pack
blob=bytearray(); head={'k':K,'bones':BONES,'parts':{}}
def put_(a):
    while len(blob)%4: blob.append(0)
    at=len(blob); blob.extend(a.tobytes()); return [at,len(a.tobytes())]
def d16(A):  # columns, differences, high and low bytes apart
    A=A.astype(np.int64).T; d=np.diff(A,axis=1,prepend=0)&0xffff; return np.concatenate([(d&255).astype(np.uint8).ravel(),(d>>8).astype(np.uint8).ravel()])
def d8(A): A=A.astype(np.int64).T; return (np.diff(A,axis=1,prepend=0)&255).astype(np.uint8).ravel()
def order(m):  # neighbours next to each other, in the order the triangles use them
    T=m['T']; _,f=np.unique(T.ravel(),return_index=True); o=T.ravel()[np.sort(f)]; r=np.zeros(len(m['P']),int); r[o]=np.arange(len(o)); m['T']=r[T]
    for k in('P','i','w','C','blink','ao'):
        if k in m: m[k]=m[k][o]
for m in meshes:
    order(m); Q=to(m['P']); lo=Q.min(0); sc=(Q.max(0)-lo).max()/65535; n=len(Q); C=np.round(np.clip(m['C'],0,1)*255); A=np.round(m.get('ao',np.ones(n))*255)
    p=dict(n=n,t=len(m['T']),lo=lo.tolist(),sc=float(sc),pos=put_(d16(np.round((Q-lo)/sc))),idx=put_(d16(m['T'].reshape(-1,1))),col=put_(d8(np.c_[C,A])))
    if 'i' in m: p['bi']=put_(d8(m['i'])); p['bw']=put_(d8(m['w']))
    if 'blink' in m:
        B=to(m['blink']+np.array([0,0,HIPZ]))-np.array([0,.98,0]); s=np.abs(B).max()/127; p['blink']=put_(d8(np.round(B/s))); p['bs']=float(s)
    head['parts'][m['name']]=p; print(m['name'],n,'verts',p['t'],'tris')
hair=to(np.load('out/hair.npy').astype(float)); fur=np.load('out/fur.npz'); rg=np.random.default_rng(3)
for nm,H in(('hair',hair),('beard',to(fur['beard'].astype(float))),('brow',to(fur['brow'].astype(float))),('lash',to(fur['lash'].astype(float))),('shut',to(fur['shut'].astype(float)))):
    H=H[np.lexsort((H[:,0,2],np.round(H[:,0,0]/.04)))]; lo=H[:,0].min(0); sc=(H[:,0].max(0)-lo).max()/65535; st=np.abs(np.diff(H,axis=1)).max()/127; R=np.round((H[:,0]-lo)/sc); cur=R*sc+lo; D=[]
    for k in range(1,H.shape[1]): q=np.clip(np.round((H[:,k]-cur)/st),-127,127); cur=cur+q*st; D.append(q)
    head['parts'][nm]=dict(n=len(H),s=H.shape[1],lo=lo.tolist(),sc=float(sc),st=float(st),root=put_(d16(R)),step=put_(np.concatenate([x.T.astype(np.int8).ravel() for x in D]))); print(nm,H.shape)
tj=lambda p:[round(v,5) for v in to(np.array(p,float)).tolist()]
head['joints']={k:tj(v) for k,v in JJ.items()}; head['fingers']={k:[tj(p) for p in v] for k,v in FF.items()}
ey=json.load(open('out/eye.json')); head['eye']={'at':tj(ey['E']),'r':ey['R']*K}; head['skull']=tj([0,-.03,1.60])
hj=json.dumps(head,separators=(',',':')).encode(); hj+=b' '*(-len(hj)%4); raw=struct.pack('<I',len(hj))+hj+bytes(blob); gz=gzip.compress(raw,9,mtime=0); open('out/jay.bin','wb').write(gz); print('raw',len(raw)//1024,'KB  gz',len(gz)//1024,'KB')
