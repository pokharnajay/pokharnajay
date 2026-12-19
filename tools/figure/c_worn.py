# Glasses and AirPods, fitted to the head.
import sys; sys.path.insert(0,'.')
from cloth import *
fresh()
def sweep(name,path,w,d,up,closed=False,n=12):
    """A soft-cornered bar along a path: w across, d along `up`."""
    P=np.array(path,float); L=len(P); t=(np.roll(P,-1,0)-np.roll(P,1,0)) if closed else np.gradient(P,axis=0); t/=np.linalg.norm(t,axis=1)[:,None]
    u=np.array(up,float); u=np.broadcast_to(u,P.shape); s=np.cross(t,u); s/=np.linalg.norm(s,axis=1)[:,None]; u=np.cross(s,t)
    w=np.broadcast_to(np.asarray(w,float),(L,)); d=np.broadcast_to(np.asarray(d,float),(L,)); a=np.arange(n)/n*2*np.pi+np.pi/n; c,q=np.cos(a),np.sin(a); f=lambda v: np.sign(v)*np.abs(v)**.45
    G=P[:,None]+s[:,None]*(f(c)[None,:,None]*w[:,None,None]/2)+u[:,None]*(f(q)[None,:,None]*d[:,None,None]/2); return grid(name,G,closed,True)
def spline(pts,n):
    P=np.array(pts,float); P=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]); out=[]
    for i in range(1,len(P)-2):
        for t in np.linspace(0,1,n,endpoint=False): a,b,c,d=P[i-1:i+3]; out.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return np.array(out+[P[-2]])
Y=lambda x:-.1735+1.0*x*x
CX,CZ,HW,HH,RR=.0365,1.5965,.0275,.0178,.0075
frame=[];lens=[]
for s in(1,-1):
    out=[]
    for cx,cz,a0 in((HW-RR,HH-RR,0),(-HW+RR,HH-RR,90),(-HW+RR,-HH+RR*1.25,180),(HW-RR,-HH+RR*1.25,270)):
        r=RR*(1.25 if a0>=180 else 1)
        for a in np.radians(np.linspace(a0,a0+90,9)): out.append((cx+(r*np.cos(a)),cz+r*np.sin(a)))
    o=np.array(out); x=(CX+o[:,0])*s; path=np.stack([x,Y(x),CZ+o[:,1]],1)
    thick=.0026+.0014*step(-.002,.014,o[:,1]); frame.append(sweep('rim',path,thick,.0042,(0,-1,0),True))
    c=path.mean(0); lens.append(grid('lens',np.stack([path*(1-k)+c*k for k in np.linspace(.02,1,8)],1),True))
    h=np.array([.0655*s,Y(.0655)+.001,1.6075]); tp=spline([h,(.0735*s,-.160,1.6085),(.0835*s,-.120,1.6085),(.0945*s,-.062,1.6085),(.0945*s,-.034,1.6065),(.0905*s,-.014,1.595),(.087*s,-.004,1.578)],10)
    k=np.linspace(0,1,len(tp)); frame.append(sweep('temple',tp,.0026,.0056-.0016*k,(0,0,1)))
    frame.append(sweep('hinge',[(.060*s,Y(.060),1.6075),(.0665*s,Y(.0665)+.0005,1.6075),(.0715*s,-.163,1.608)],.004,.0062,(0,0,1)))
br=spline([(-.0105,Y(.0105),1.6035),(-.005,-.1752,1.6062),(.005,-.1752,1.6062),(.0105,Y(.0105),1.6035)],8); frame.append(sweep('bridge',br,.0036,.0034,(0,0,1)))
pods=[]
for s in(1,-1):
    u=np.linspace(0,1,14); ax=np.array([1*s,-.25,.05]); ax/=np.linalg.norm(ax); c=np.array([.0865*s,-.0405,1.5665]); e1=np.cross(ax,[0,0,1]); e1/=np.linalg.norm(e1); e2=np.cross(ax,e1); a=np.arange(20)/20*2*np.pi
    prof=[(t*.0125-.0075,np.sqrt(max(0,1-(2*t-1)**2))*.0078) for t in u]; pods.append(grid('bud',np.array([[c+ax*h+(e1*np.cos(q)+e2*np.sin(q)*1.05)*max(r,1e-5) for q in a] for h,r in prof]),False,True))
    st=spline([(.0925*s,-.0425,1.5690),(.0935*s,-.0440,1.5600),(.0928*s,-.0462,1.5450),(.0918*s,-.0478,1.5315)],6); r=.0036*np.sqrt(np.clip(np.minimum(np.linspace(0,1,len(st))*8,(1-np.linspace(0,1,len(st)))*14),0.02,1))*2; pods.append(sweep('stem',st,r,r,(1*s,0,0),n=14))
for n,l in(('frame',frame),('lens',lens),('pods',pods)):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in l]; bpy.context.view_layer.objects.active=l[0]; bpy.ops.object.join(); l[0].name=n; 
bpy.data.libraries.write('out/worn.blend',{frame[0],lens[0],pods[0]},fake_user=True)
