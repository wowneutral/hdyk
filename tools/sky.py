# The colour of the sky for every height of the sun, worked out from how air scatters light (after Bruneton, and Hillaire 2020).
# Spherical Earth, Rayleigh + haze + ozone, light bounced more than once. Saved as one small 3D picture.
import numpy as np, struct
RG,RT=6360.,6460.; BR=np.array([5.802,13.558,33.1])*1e-3; BO=np.array([.650,1.881,.085])*1e-3; BM=3.996e-3; BMe=4.44e-3; G=.76; HAZE=.55
def dens(h): h=np.maximum(h,0); return np.exp(-h/8.),HAZE*np.exp(-h/1.2),np.maximum(0,1-np.abs(h-25)/15)
def ext(h): r,m,o=dens(h); return r[...,None]*BR+m[...,None]*BMe+o[...,None]*BO
def ray(r,mu,R): d=r*r*(mu*mu-1)+R*R; return d
NH,NM=96,512
hs=np.linspace(0,1,NH)**2*(RT-RG); mus=np.linspace(-.35,1,NM)
def trans_table():
    H,M=np.meshgrid(hs,mus,indexing='ij'); r=RG+H; top=-r*M+np.sqrt(np.maximum(0,r*r*(M*M-1)+RT*RT)); hit=(r*r*(M*M-1)+RG*RG>0)&(M<0)
    n=300; od=np.zeros(H.shape+(3,))
    for i in range(n):
        t=top*(i+.5)/n; rr=np.sqrt(r*r+t*t+2*r*M*t); od+=ext(rr-RG)*(top/n)[...,None]
    # the edge of the sun goes behind the edge of the Earth, softly
    hor=-np.sqrt(np.maximum(0,1-(RG/r)**2)); vis=np.clip((M-hor)/.0093+.5,0,1); vis=vis*vis*(3-2*vis)
    return np.exp(-np.where(hit[...,None],np.minimum(od,60),od)),vis
T0,V=trans_table()
# just below the horizon the ray clips the ground: use the last clear value there, faded by how much of the sun shows
for i in range(NH):
    h=-np.sqrt(max(0,1-(RG/(RG+hs[i]))**2)); k=np.searchsorted(mus,h)+1; T0[i,:k]=T0[i,min(k,NM-1)]
T=T0*V[...,None]
def look(tab,h,mu):
    a=np.sqrt(np.clip(h/(RT-RG),0,1))*(NH-1); b=np.clip((mu+.35)/1.35,0,1)*(NM-1); i=np.minimum(a.astype(int),NH-2); j=np.minimum(b.astype(int),NM-2); u=(a-i)[...,None]; v=(b-j)[...,None]
    return tab[i,j]*(1-u)*(1-v)+tab[i+1,j]*u*(1-v)+tab[i,j+1]*(1-u)*v+tab[i+1,j+1]*u*v
# light that has bounced: Hillaire's table
MH,MS=24,48; mh=np.linspace(0,1,MH)**1.5*99+.05; ms=np.linspace(-.35,1,MS); PSI=np.zeros((MH,MS,3))
nd=64; ii=np.arange(nd)+.5; ph=np.arccos(1-2*ii/nd); th=np.pi*(1+5**.5)*ii; D=np.stack([np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)],1)
for a,h in enumerate(mh):
    r=RG+h; mu=D[:,1]; disc=r*r*(mu*mu-1)+RG*RG; g=(disc>0)&(mu<0); L=np.where(g,-r*mu-np.sqrt(np.maximum(disc,0)),-r*mu+np.sqrt(r*r*(mu*mu-1)+RT*RT))
    for b,m in enumerate(ms):
        S=np.array([np.sqrt(1-m*m),m,0]); Lu=np.zeros(3); F=np.zeros(3); thr=np.ones((nd,3)); n=24
        for i in range(n):
            t=L*(i+.5)/n; p=np.array([0,r,0])+D*t[:,None]; rr=np.linalg.norm(p,axis=1); hh=rr-RG; rd,md,_=dens(hh); sca=rd[:,None]*BR+(md*BM)[:,None]; e=ext(hh); dt=(L/n)[:,None]; st=np.exp(-e*dt); I=(1-st)/np.maximum(e,1e-9)
            su=look(T,hh,(p@S)/rr); Lu+=(thr*sca*su*I).sum(0)/(nd*4*np.pi)*4*np.pi/(4*np.pi); F+=(thr*sca*I).sum(0)/nd; thr=thr*st
        PSI[a,b]=Lu/(1-np.minimum(F,.95))
def psi(h,mu):
    a=np.interp(h,mh,np.arange(MH)); b=np.clip((mu+.35)/1.35,0,1)*(MS-1); i=np.minimum(a.astype(int),MH-2); j=np.minimum(b.astype(int),MS-2); u=(a-i)[...,None]; v=(b-j)[...,None]
    return PSI[i,j]*(1-u)*(1-v)+PSI[i+1,j]*u*(1-v)+PSI[i,j+1]*(1-u)*v+PSI[i+1,j+1]*u*v
NE,NA,NS=64,40,56; el=np.radians(90*np.linspace(0,1,NE)**2.2); az=np.pi*np.linspace(0,1,NA)**1.6; se=np.linspace(-12,15,NS)
E,A=np.meshgrid(el,az,indexing='ij'); d=np.stack([np.cos(E)*np.cos(A),np.sin(E),np.cos(E)*np.sin(A)],-1); r=RG+.05; mu=d[...,1]; L=-r*mu+np.sqrt(r*r*(mu*mu-1)+RT*RT); out=np.zeros((NS,NA,NE,3)); n=90
for k,s in enumerate(se):
    a=np.radians(s); S=np.array([np.cos(a),np.sin(a),0]); c=d@S; pr=3/(16*np.pi)*(1+c*c); pm=3/(8*np.pi)*((1-G*G)*(1+c*c))/((2+G*G)*(1+G*G-2*G*c)**1.5); acc=np.zeros(E.shape+(3,)); thr=np.ones_like(acc)
    for i in range(n):
        x0,x1=(i/n)**2,((i+1)/n)**2; t=L*(x0+x1)/2; dt=(L*(x1-x0))[...,None]; p=np.array([0,r,0])+d*t[...,None]; rr=np.linalg.norm(p,axis=-1); hh=rr-RG; rd,md,_=dens(hh); e=ext(hh); st=np.exp(-e*dt); I=(1-st)/np.maximum(e,1e-9); m=(p@S)/rr
        sun=look(T,hh,m); R=rd[...,None]*BR; M=(md*BM)[...,None]; acc+=thr*I*((R*pr[...,None]+M*pm[...,None])*sun+(R+M)*psi(hh,m)); thr=thr*st
    out[k]=acc.transpose(1,0,2)
print('sky at sun -6,0,6 deg, looking 10 deg up at it',[out[np.argmin(abs(se-q)),0,24].round(5).tolist() for q in (-6,0,6)], 'max',out.max())
def e5(v):
    v=np.maximum(v,0); m=v.max(-1); e=np.clip(np.floor(np.log2(np.maximum(m,1e-30)))+1+15,0,31); q=2.**(e-24); mm=np.round(m/q); e=np.where(mm>=512,e+1,e); q=2.**(e-24); w=np.minimum(511,np.round(v/q[...,None])).astype(np.uint32); return w[...,0]|(w[...,1]<<9)|(w[...,2]<<18)|(e.astype(np.uint32)<<27)
# sunlight that reaches a cloud: by the height of the sun as seen there, at 0, 1.5, 3, 6 and 9 km
su=np.linspace(-6,15,128); tab=np.stack([look(T,np.full(128,h),np.sin(np.radians(su))) for h in (0.05,1.5,3,6,9)])
open('public/tex/sky.bin','wb').write(e5(out*20).tobytes()+e5(tab).tobytes())
