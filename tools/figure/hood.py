# The hood, down: a soft collar round the neck that swells into a pouch hanging on his back.
from cloth import *
def curve(C,v):
    """A smooth line through control points (n, 2), read off at v in 0..1."""
    C=np.vstack([2*C[0]-C[1],C,2*C[-1]-C[-2]]); n=len(C)-3; t=np.clip(v,0,1-1e-9)*n; i=t.astype(int); f=(t-i)[:,None]; a,b,c,d=C[i],C[i+1],C[i+2],C[i+3]
    return .5*(2*b+(c-a)*f+(2*a-5*b+4*c-d)*f**2+(3*b-a-3*c+d)*f**3)
# from the seam: down against him, round the bottom, up the outside, over the rim, in beside the neck; (out, up)
COLLAR=np.array([[0,0],[.008,-.003],[.016,-.004],[.025,.000],[.032,.009],[.036,.020],[.035,.032],[.029,.042],[.020,.046],[.011,.042],[.006,.031],[.004,.014],[.002,-.012]])
POUCH=np.array([[0,0],[.006,-.055],[.008,-.115],[.014,-.162],[.030,-.180],[.048,-.163],[.060,-.122],[.064,-.075],[.060,-.028],[.048,.012],[.028,.028],[.011,.018],[.004,-.012]])
def make_hood(o,ring):
    """o: the hoodie; ring: its neckline. A closed grid of points round the neck."""
    U,Vn=160,44; c=ring.mean(0); ang=np.arctan2(ring[:,0],-(ring[:,1]-c[1])); i=np.argsort(ang); ring=ring[i]; ang=ang[i]
    phi=np.linspace(-np.pi,np.pi,U,endpoint=False); A=np.stack([np.interp(phi,np.r_[ang-2*np.pi,ang,ang+2*np.pi],np.tile(ring[:,d],3)) for d in range(3)],1)
    for _ in range(10): A=(np.roll(A,1,0)+2*A+np.roll(A,-1,0))/4
    th=np.pi-np.abs(phi); b=np.clip(1-(th/1.45)**2.3,0,1)**.75; b=np.convolve(np.r_[b[-6:],b,b[:6]],np.hanning(13)/np.hanning(13).sum(),'valid')
    front=step(1.2,.25,np.abs(phi)); out=np.stack([np.sin(phi),-np.cos(phi),0*phi],1); v=np.linspace(0,1,Vn)
    S=curve(COLLAR,v); B=curve(POUCH,v); T=tree(o); H=np.zeros((U,Vn,3)); D=np.zeros((U,Vn))
    for u in range(U):
        p=S*(1-b[u])+B*b[u]; p=p*np.array([1-.25*front[u],1-.30*front[u]])
        outer=np.exp(-((v-.56)/.17)**2); lap=p[:,1]/.18
        p[:,0]+=b[u]*outer*(.0085*np.sin(lap*13+2.6*np.cos(th[u]*1.4)+.35*np.sin(2.1*phi[u])+.9)+.0040*np.sin(lap*29+3*th[u]*np.sign(phi[u])))  # it sags in soft swags
        p[:,0]-=outer*b[u]*.0065*np.exp(-(th[u]/.05)**2)                                                                  # the seam down its middle
        H[u]=A[u]+out[u]*p[:,:1]+np.array([0,0,1])*p[:,1:]; D[u]=p[:,0]
    # his back leans out below the neck: what hangs there follows it
    for u in range(U):
        if b[u]<=0: continue
        for k in range(Vn):
            dz=H[u,k,2]-A[u,2]
            if dz>0: continue
            h=T.ray_cast(Vector((H[u,k,0],.6,H[u,k,2])),Vector((0,-1,0)))
            if h[0]: H[u,k,1]+=b[u]*step(0,-.03,dz)*(h[0].y+.004-(H[u,k,1]-D[u,k]*-np.cos(phi[u])))
    hood=grid('hood',H); net=Net(hood.data); P=H.reshape(-1,3); pin=(np.tile(np.arange(Vn),U)>0)*1.
    P=net.smooth(P,4,.5,mask=pin)
    for _ in range(4):
        push=np.zeros_like(P)
        for i in np.flatnonzero((np.tile(np.arange(Vn),U)>1)&(np.tile(np.arange(Vn),U)<Vn-6)):
            q,n,_i,_d=T.find_nearest(Vector(P[i])); g=(Vector(P[i])-q).dot(n)
            if _d<.05 and g<.0045: push[i]=np.array(n)*(.0045-g)
        P=net.smooth(P+push,2,.4,mask=pin)
    put(hood.data,P); return hood
