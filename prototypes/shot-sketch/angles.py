from motions import *
import motions as MM
INK_='#222222'
C6=["3","3-7","7","2-3","3-4"]
def cpos(m,c):
    x0,x1,y0,y1,z0,z1=m["B"];e=.05;zm=(z0+z1)/2;xm=(x0+x1)/2;ym=(y0+y1)/2
    return {"3":(x1-e,y1-e,z1-e),"3-7":(x1-e,y1-e,zm),"7":(x1-e,y1-e,z0+.1),"2-3":(x1-e,ym,z1-e),"3-4":(xm,y1-e,z1-e),"1":(x0+e,y0+e,z1-e)}[c]
def keypts(m):
    K=[]
    for (x,y,z),_ in m["kf"]:K+=[(x,y,max(z,0)),(x,y,z+.6)]
    for f,c,s in m["doors"]:
        if f in"アイ":
            q=wallq(f,m["B"],c-.22,c+.22,s,s+.82);K+=q
    if "ladder" in m:
        f,a,b=m["ladder"];K+=[(.05,.5,z) if f=="ア" else(.5,.05,z) for z in(0,min(b,1))]
    if "hole" in m and m["hole"][3]==0:K+=hz(*m["hole"][:3],0)
    return K
def fit(m,c):
    pos=cpos(m,c);d=[tuple(a-b for a,b in zip(q,pos)) for q in keypts(m)]
    d=[q for q in d if math.sqrt(sum(i*i for i in q))>.45]
    x0,x1,y0,y1,z0,z1=m["B"];t=[(x0+x1)/2,(y0+y1)/2,(z0+z1)/2];f=300
    for _ in range(40):
        p=Cam(pos,tuple(t),1,0,0,0,0);V=[p.v(tuple(a+b for a,b in zip(q,pos))) for q in d];V=[(a/max(z,.12),b/max(z,.12)) for a,b,z in V]
        u=(min(a for a,_ in V)+max(a for a,_ in V))/2;w=(min(b for _,b in V)+max(b for _,b in V))/2
        n=[p.fw[i]+.4*(u*p.rt[i]+w*p.up[i]) for i in range(3)];t=[pos[i]+n[i] for i in range(3)]
    W=max(max(abs(a) for a,_ in V)/198,max(abs(b) for _,b in V)/165)
    return pos,tuple(t),max(150,min(620,1/W))
cur=[None]
def cp(m,side): return fit(m,side)
MM.campos=cp
def aframe(m,c,x,y,w,h,ts=(0,1,2),extra=None):
    """3つの瞬間を1枚に重ねる(前の瞬間ほど薄い)"""
    N[0]+=1;i=N[0];k=w/440;pos,tgt,f=fit(m,c);p=Cam(pos,tgt,f*k,x,y,w,h);x0,x1,y0,y1,z0,z1=m["B"];ce=((x0+x1)/2,(y0+y1)/2,(z0+z1)/2)
    o=f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#fff"/>'
    dr=lambda pts,cc,lw=2:(lambda q:P(q,cc,INK,lw*k) if len(q)>2 else "")(p.poly(pts))
    see=lambda pts:(lambda g:sum((a-b)*(q-b) for a,b,q in zip(ce,g,pos))>-1e9 and p.front(g,nrm(pts,ce))>1e-6)(tuple(sum(q[j] for q in pts)/len(pts) for j in range(3)))
    def nrm(pts,ce):
        g=tuple(sum(q[j] for q in pts)/len(pts) for j in range(3));a=[max(q[j] for q in pts)-min(q[j] for q in pts) for j in range(3)];j=a.index(min(a));n=[0,0,0];n[j]=1 if ce[j]>g[j] else -1;return n
    F=[];mix=lambda c,t:"#"+"".join(f"{round(int(c[j:j+2],16)*(1-t)+255*t):02x}" for j in(1,3,5))
    raw=lambda pts,cc:(lambda q:P(q,cc,cc,1) if len(q)>2 else "")(p.poly(pts))
    for f_ in "アイウエ":
        a,b=(y0,y1) if f_ in"アウ" else (x0,x1);q=wallq(f_,m["B"],a,b,z0,z1)
        if see(q) and f_ not in m.get('open',()):
            if m.get('noceil'):
                for j in range(12):o+=raw(wallq(f_,m['B'],a,b,z1+j*.08,z1+(j+1)*.08+.004),mix(COL[f_],1-(1-j/12)**2.2))
            F.append(f_);o+=dr(q,COL[f_])
            for df,cc,s in m["doors"]:
                if df==f_:o+=dr(wallq(f_,m["B"],cc-.22,cc+.22,s,s+.82),"#fff")
    for q,cc in(([(x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0)],COL["床"]),([(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)],COL["天"])):
        if see(q) and not(m.get('noceil') and q[0][2]==z1):o+=dr(q,cc)
    hq=m.get("hole")
    if hq and not m.get("noceil"):
        q=hz(*hq)
        if p.front(q[0],(0,0,-1 if hq[3] else 1))>0:o+=dr(q,"#fff" if hq[3] else "#4a4a4a")
    if "stairs" in m:
        a,b,zb=m["stairs"];n=8;bx=[]
        for j in range(n+(10 if m.get('more') else 0)):
            u,v=a+(b-a)*j/n,a+(b-a)*(j+1)/n;bx.append((min(u,v),max(u,v),.12,.88,zb,zb+(j+1)/n))
        if "land" in m:l0,l1,lz=m["land"];bx.append((l0,l1,0,1,0,lz))
        fs=[]
        for X0,X1,Y0,Y1,Z0,Z1 in bx:
            for pts,nr,cc in(([(X0,Y0,Z1),(X1,Y0,Z1),(X1,Y1,Z1),(X0,Y1,Z1)],(0,0,1),"#f1ede2"),([(X0,Y0,Z0),(X0,Y1,Z0),(X0,Y1,Z1),(X0,Y0,Z1)],(-1,0,0),"#d9cfb8"),([(X1,Y0,Z0),(X1,Y1,Z0),(X1,Y1,Z1),(X1,Y0,Z1)],(1,0,0),"#d9cfb8"),([(X0,Y0,Z0),(X1,Y0,Z0),(X1,Y0,Z1),(X0,Y0,Z1)],(0,-1,0),"#e4dcc9"),([(X0,Y1,Z0),(X1,Y1,Z0),(X1,Y1,Z1),(X0,Y1,Z1)],(0,1,0),"#e4dcc9")):
                ct=tuple(sum(q[j] for q in pts)/4 for j in range(3))
                if p.front(ct,nr)>1e-6:
                    g=max(0,min(1,(x0-ct[0])/1.0)) if m.get('more') else 0;fs.append((sum((a-b)**2 for a,b in zip(ct,pos)),pts,mix(cc,1-(1-g)**2.2),mix(INK_,1-(1-g)**2.2)))
        for _,pts,cc,ic in sorted(fs,key=lambda q:-q[0]):
            q=p.poly(pts);o+=P(q,cc,ic,1.3*k) if len(q)>2 else ''
    if "ladder" in m:
        f_,l0,l1=m["ladder"];g=(lambda u,z:(.05,.5+u,z)) if f_=="ア" else (lambda u,z:(.5+u,.05,z));z_=max(l0,0) if hq[3]==0 else l0;zt=l1 if m.get('noceil') else min(l1,1)
        for a,b in[(g(s*.13,z_),g(s*.13,zt)) for s in(-1,1)]+[(g(-.13,z_+.08+.13*j),g(.13,z_+.08+.13*j)) for j in range(9) if z_+.08+.13*j<zt]:
            if p.v(a)[2]>.05 and p.v(b)[2]>.05:o+=L([p(a),p(b)],"#8a5a2b",6*k)
    if extra:o+=extra(p,k)
    # 遠い人物から描く
    for t in sorted(ts,key=lambda t:-p.v(m["kf"][t][0])[2]):
        ps,lk=m["kf"][t];pr=person3(p,ps,D[lk],k)
        if hq and not m.get('noceil') and (ps[2]<0 or ps[2]+.6>1):
            q=hull([a for z in((0,.99) if hq[3]==0 else(0,1)) for a in p.poly(hz(*hq[:3],z))]);j=f"g{i}{t}"
            pr=f'<clipPath id="{j}"><polygon points="{" ".join(f"{a},{b}" for a,b in q)}"/></clipPath><g clip-path="url(#{j})">{pr}</g>'
        o+=f'<g opacity="{(.38,.68,1)[t] if len(ts)>1 else 1}">{pr}</g>'
    return clip(f"f{i}",x,y,w,h,o)
N8=["奥","右奥","右","右手前","手前","左手前","左","左奥"]
def ang(m,c,a):
    """映像での向き(奥=0度、右回り)。カメラの場所と空間の真ん中で決め、画角の微調整には左右されない"""
    v=m["vi"] if a=="i" else m["vo"]
    if not v:return None
    q=cpos(m,c);B=m["B"];s=dict(cam=q,tgt=((B[0]+B[1])/2,(B[2]+B[3])/2,.5));fx,fy=s["tgt"][0]-q[0],s["tgt"][1]-q[1];v=D[v]
    return math.degrees(math.atan2(RS*(v[0]*(-fy)+v[1]*fx),v[0]*fx+v[1]*fy))%360
def sdir(m,c,a):
    t=ang(m,c,a)
    return N8[round(t/45)%8] if t is not None else (m.get("verti") if a=="i" else m.get("vert"))
def sheetm(m):
    o=[T(30,50,m["id"]+"  "+m["name"],36,a="start",w=700),T(1050,50,m["io"],26,GRY,"end"),T(30,95,"人物は、入る(薄い)→ 途中 → 出る(濃い)を重ねたもの",24,GRY,"start")]
    for i,c in enumerate(C6):
        x=30+(i%2)*520;y=130+(i//2)*475
        o+=[aframe(m,c,x,y,500,400),T(x+4,y+430,c,30,RED,"start",700),T(x+496,y+430,f"{sdir(m,c,'i')} → {sdir(m,c,'o')}",24,a="end")]
    o.append(T(810,1300,'どれも壁の内側に置いた場合',26,GRY));doc(1080,1560,"".join(o),"画角_"+m["id"].replace("/","と"))
def stage():
    """ステージの上(固定の等角投影)で、カメラが人物を隠すか"""
    m=M[1];o=[T(540,48,"ステージの上でのカメラの見え方",36,w=700),T(540,95,"1マスの「曲がる」。人物は入る、途中、出るの3か所",24,GRY)]
    for i,c in enumerate(C6):
        Z=215;ox=190+(i%3)*350;oy=360+(i//3)*560;q=iso(ox,oy,Z*.72)
        o+=[P([q(*V[a]) for a in FA["ア"]],COL["ア"],INK,2),P([q(*V[a]) for a in FA["イ"]],COL["イ"],INK,2),P([q(*V[a]) for a in FA["床"]],COL["床"],INK,2)]
        a=wallq("ア",B1,.28,.72,0,.82);o.append(P([q(*w) for w in a],"#fff",INK,2))
        for (pp,lk),op in zip(m["kf"],(.4,.7,1)):
            s=Z*.72;b=q(pp[0],pp[1],.24);h=q(pp[0],pp[1],.62)
            o.append(f'<g opacity="{op}"><ellipse cx="{b[0]}" cy="{b[1]}" rx="{.12*s}" ry="{.23*s}" fill="#777" stroke="{INK}" stroke-width="2"/><circle cx="{h[0]}" cy="{h[1]}" r="{.12*s}" fill="#fff" stroke="{INK}" stroke-width="2"/></g>')
        C=q(*cpos(m,c));t=q(.5,.5,.4);r=17
        if c in("7","3-7","3の外"):pass
        o+=[L([C,t],RED,2,"5 5"),f'<rect x="{C[0]-r}" y="{C[1]-r}" width="{2*r}" height="{2*r}" rx="4" fill="{RED}" stroke="{INK}" stroke-width="2"/><circle cx="{C[0]}" cy="{C[1]}" r="7" fill="#fff"/>',T(ox,oy+235,c,32,RED,w=700)]
    doc(1080,1220,"".join(o),"画角_ステージでの見え方")
if __name__=="__main__":
    for m in M:sheetm(m)
    stage()
