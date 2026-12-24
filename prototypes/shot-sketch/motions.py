from cards import *
D=DIR;PK=.81
class Cam:
    def __init__(s,pos,tgt,f,x,y,w,h):
        n=lambda a:(lambda l:tuple(i/l for i in a))(math.sqrt(sum(i*i for i in a)))
        cr=lambda a,b:(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
        s.pos=pos;s.fw=n(tuple(b-a for a,b in zip(pos,tgt)));s.rt=n(cr((0,0,1),s.fw));s.up=cr(s.fw,s.rt);s.f=f;s.c=(x+w/2,y+h/2)
    def v(s,q): d=[a-b for a,b in zip(q,s.pos)];return tuple(sum(i*j for i,j in zip(d,k)) for k in(s.rt,s.up,s.fw))
    def pj(s,v): return (s.c[0]+v[0]/v[2]*s.f,s.c[1]-v[1]/v[2]*s.f)
    def __call__(s,q): return s.pj(s.v(q))
    def scale(s,q): return s.f/max(s.v(q)[2],.05)
    def front(s,c,d): return sum(a*(p-b) for a,p,b in zip(d,s.pos,c))
    def poly(s,pts):
        V=[s.v(q) for q in pts];o=[];e=.04
        for a,b in zip(V,V[1:]+V[:1]):
            if a[2]>=e:o.append(a)
            if (a[2]>=e)!=(b[2]>=e):k=(e-a[2])/(b[2]-a[2]);o.append(tuple(i+(j-i)*k for i,j in zip(a,b)))
        return [s.pj(q) for q in o]
def hull(p):
    p=sorted(set((round(a,2),round(b,2)) for a,b in p));h=[]
    for q in(p,p[::-1]):
        u=[]
        for c in q:
            while len(u)>1 and (u[-1][0]-u[-2][0])*(c[1]-u[-2][1])-(u[-1][1]-u[-2][1])*(c[0]-u[-2][0])<=0:u.pop()
            u.append(c)
        h+=u[:-1]
    return h
def person3(p,pos,look,k):
    x,y,z=pos;b=(x,y,z+.24*PK);hd=(x,y,z+.62*PK);R=.12*PK
    if min(p.v(b)[2],p.v(hd)[2])<.1:return ""
    a,s=p(b),p.scale(b);e1=f'<ellipse cx="{a[0]}" cy="{a[1]}" rx="{.12*PK*s}" ry="{.23*PK*s}" fill="#777" stroke="{INK}" stroke-width="{3*k}"/>'
    a,s=p(hd),p.scale(hd);e2=f'<circle cx="{a[0]}" cy="{a[1]}" r="{R*s}" fill="#fff" stroke="{INK}" stroke-width="{3*k}"/>'
    for t in(-.42,.42):
        g=(look[0]*math.cos(t)-look[1]*math.sin(t),look[0]*math.sin(t)+look[1]*math.cos(t),.05);e=tuple(h+R*i for h,i in zip(hd,g))
        if p.front(e,g)>0:c=p(e);e2+=f'<circle cx="{c[0]}" cy="{c[1]}" r="{.02*s}" fill="{INK}"/>'
    return e1+e2
def wallq(f,B,u0,u1,z0,z1):
    x0,x1,y0,y1=B[:4]
    return {"ア":[(x0,u0,z0),(x0,u1,z0),(x0,u1,z1),(x0,u0,z1)],"イ":[(u0,y0,z0),(u1,y0,z0),(u1,y0,z1),(u0,y0,z1)],"ウ":[(x1,u0,z0),(x1,u1,z0),(x1,u1,z1),(x1,u0,z1)],"エ":[(u0,y1,z0),(u1,y1,z0),(u1,y1,z1),(u0,y1,z1)]}[f]
def hz(cx,cy,r,z): return [(cx-r,cy-r,z),(cx+r,cy-r,z),(cx+r,cy+r,z),(cx-r,cy+r,z)]
B1=(0,1,0,1,0,1)
# doors:(面,中心,敷居) holes:(中心x,y,床か天) kf:3つの瞬間(位置,向く方) 向きv:入る/出る
M=[
dict(id="動-3",name="まっすぐ歩く",io="エ → イ",B=B1,doors=[("エ",.5,0),("イ",.5,0)],kf=[((.5,.9,0),"イ"),((.5,.5,0),"イ"),((.5,.1,0),"イ")],vi="イ",vo="イ",path=[(.5,1.4),(.5,-.4)]),
dict(id="動-1/2",name="左上へ曲がる",io="エ → ア",B=B1,doors=[("エ",.5,0),("ア",.5,0)],kf=[((.5,.9,0),"イ"),((.5,.5,0),"ア"),((.1,.5,0),"ア")],vi="イ",vo="ア",path=[(.5,1.4),(.5,.5),(-.4,.5)]),
dict(id="動-4",name="右下へ曲がる",io="エ → ウ",B=B1,doors=[("エ",.5,0),("ウ",.5,0)],kf=[((.5,.9,0),"イ"),((.5,.5,0),"ウ"),((.9,.5,0),"ウ")],vi="イ",vo="ウ",path=[(.5,1.4),(.5,.5),(1.4,.5)]),
dict(id="動-5",name="階段を上り始める",io="エ → アへ上る",B=(-1,1,0,1,0,2),doors=[("エ",.5,0)],open=("ア",),more=1,stairs=(0,-1,0),kf=[((.5,.9,0),"イ"),((.5,.5,0),"ア"),((-.55,.5,.6),"ア")],vi="イ",vo="ア",up="上",path=[(.5,1.4),(.5,.5),(-1.4,.5)]),
dict(id="動-6",tz=1.1,name="階段を上りきる",io="ウから上る → イ",B=(-1,1,0,1,0,2),doors=[("イ",-.5,1)],open=("ウ",),stairs=(1,0,0),land=(-1,0,1),kf=[((.75,.5,.25),"ア"),((-.5,.5,1),"ア"),((-.5,.12,1),"イ")],vi="ア",vo="イ",upi="上",path=[(1.4,.5),(-.5,.5),(-.5,-.4)]),
dict(id="動-7",noceil=1,name="梯子を上り始める",io="エ → 天",B=B1,doors=[("エ",.5,0)],ladder=("イ",0,1.6),hole=(.5,.2,.2,1),kf=[((.5,.9,0),"イ"),((.5,.2,.1),"イ"),((.5,.2,.4),"イ")],vi="イ",vo=None,vert="上",path=[(.5,1.4),(.5,.2)]),
dict(id="動-8",name="梯子を上りきる",io="床 → イ",B=B1,doors=[("イ",.5,0)],ladder=("ア",-.6,.75),hole=(.2,.5,.2,0),kf=[((.2,.5,-.45),"ア"),((.35,.5,0),"イ"),((.5,.1,0),"イ")],vi=None,verti="上",vo="イ",path=[(.2,.5),(.5,.5),(.5,-.4)]),
dict(id="動-9",name="落ちる",io="エ → 床",B=B1,doors=[("エ",.5,0)],hole=(.5,.42,.24,0),kf=[((.5,.92,0),"イ"),((.5,.42,.02),"イ"),((.5,.42,-.45),"イ")],vi="イ",vo=None,vert="下",path=[(.5,1.4),(.5,.42)]),
dict(id="動-10",noceil=1,name="着地",io="天 → イ",B=B1,doors=[("イ",.5,0)],hole=(.5,.5,.24,1),kf=[((.5,.5,.6),"イ"),((.5,.5,0),"イ"),((.5,.1,0),"イ")],vi=None,verti="下",vo="イ",path=[(.5,.5),(.5,-.4)]),
]
def campos(m,side):
    x0,x1,y0,y1,z0,z1=m["B"];e=.06;big=z1>1
    pos=(x0+e,y0+e,z1-.08) if side=="奥" else (x1-e,y1-e,z1-.08)
    c=((x0+x1)/2,(y0+y1)/2,z0+(m.get("tz",.75) if big else .36));return pos,c,(250 if big else 235)
def mframe(m,side,t,x,y,w,h):
    N[0]+=1;i=N[0];k=w/440;pos,tgt,f=campos(m,side);p=Cam(pos,tgt,f*k,x,y,w,h);x0,x1,y0,y1,z0,z1=m["B"];o=f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#fff"/>'
    def dr(pts,c,lw=2,ins=None):
        q=p.poly(pts);return P(q,c,INK,lw*k) if len(q)>2 else ""
    for f_ in "アイウエ":
        a,b=(y0,y1) if f_ in"アウ" else (x0,x1);o+=dr(wallq(f_,m["B"],a,b,z0,z1),COL[f_])
        for df,c,s in m["doors"]:
            if df==f_:o+=dr(wallq(f_,m["B"],c-.22,c+.22,s,s+.82),"#fff")
    o+=dr([(x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0)],COL["床"])+dr([(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)],COL["天"])
    hq=None
    if "hole" in m:
        cx,cy,r,z=m["hole"];o+=dr(hz(cx,cy,r,z),"#fff" if z else "#4a4a4a");hq=(cx,cy,r)
    if "stairs" in m:
        a,b,zb=m["stairs"];n=8;bx=[]
        for j in range(n):
            u,v=a+(b-a)*j/n,a+(b-a)*(j+1)/n;bx.append((min(u,v),max(u,v),.12,.88,zb,zb+(j+1)/n))
        if "land" in m:l0,l1,lz=m["land"];bx.append((l0,l1,0,1,0,lz))
        fs=[]
        for X0,X1,Y0,Y1,Z0,Z1 in bx:
            for pts,nr,c in(([(X0,Y0,Z1),(X1,Y0,Z1),(X1,Y1,Z1),(X0,Y1,Z1)],(0,0,1),"#f1ede2"),([(X0,Y0,Z0),(X0,Y1,Z0),(X0,Y1,Z1),(X0,Y0,Z1)],(-1,0,0),"#d9cfb8"),([(X1,Y0,Z0),(X1,Y1,Z0),(X1,Y1,Z1),(X1,Y0,Z1)],(1,0,0),"#d9cfb8"),([(X0,Y0,Z0),(X1,Y0,Z0),(X1,Y0,Z1),(X0,Y0,Z1)],(0,-1,0),"#e4dcc9"),([(X0,Y1,Z0),(X1,Y1,Z0),(X1,Y1,Z1),(X0,Y1,Z1)],(0,1,0),"#e4dcc9")):
                ct=tuple(sum(q[j] for q in pts)/4 for j in range(3))
                if p.front(ct,nr)>1e-6:fs.append((sum((a-b)**2 for a,b in zip(ct,pos)),pts,c))
        for _,pts,c in sorted(fs,key=lambda q:-q[0]):o+=dr(pts,c,1.3)
        # 階段の横の出口は、段の後に描き直す
        for df,c,s in m["doors"]:
            if s>0:o+=dr(wallq(df,m["B"],c-.22,c+.22,s,s+.82),"#fff")
    lad=""
    if "ladder" in m:
        f_,l0,l1=m["ladder"];g=(lambda u,z:(.05,.5+u,z)) if f_=="ア" else (lambda u,z:(.5+u,.05,z))
        z_=max(l0,0) if m["hole"][3]==0 else l0;ztop=min(l1,1)
        sg=[(g(s*.13,z_),g(s*.13,ztop)) for s in(-1,1)]+[(g(-.13,z_+.08+.13*j),g(.13,z_+.08+.13*j)) for j in range(9) if z_+.08+.13*j<ztop]
        for a,b in sg:
            if p.v(a)[2]>.05 and p.v(b)[2]>.05:lad+=L([p(a),p(b)],"#8a5a2b",6*k)
    o+=lad;ps,lk=m["kf"][t];pr=person3(p,ps,D[lk],k)
    if hq and (ps[2]<0 or ps[2]+.74>1):
        cx,cy,r=hq;q=hull([a for z in((0,.99) if m["hole"][3]==0 else (0,1)) for a in p.poly(hz(cx,cy,r,z))])
        pr=f'<clipPath id="h{i}"><polygon points="{" ".join(f"{a},{b}" for a,b in q)}"/></clipPath><g clip-path="url(#h{i})">{pr}</g>'
    return clip(f"f{i}",x,y,w,h,o+pr)
def lab(m,side,a):
    v=m["vi"] if a=="i" else m["vo"];up=(m.get("upi") or m.get("verti") or "") if a=="i" else (m.get("up") or m.get("vert") or "")
    if not v:return up
    pos,t,_=campos(m,side);return scr(dict(cam=pos,tgt=t),D[v])+(f"(階段で{up})" if up else "")
def mplan(m,ox,oy,Z):
    c=math.sqrt(.5);pl=lambda x,y:(ox+(x-y)*c*Z,oy+(x+y)*c*Z);x0,x1,y0,y1=m["B"][:4];k=Z/125
    o=P([pl(x0,y0),pl(x1,y0),pl(x1,y1),pl(x0,y1)],"#eef2f6",INK,3)
    if "stairs" in m:
        a,b,_=m["stairs"]
        for j in range(9):u=a+(b-a)*j/8;o+=L([pl(u,.12),pl(u,.88)],GRY,2)
    if "hole" in m:
        cx,cy,r,z=m["hole"];o+=P([pl(a,b) for a,b,_ in hz(cx,cy,r,0)],"#fff" if z else "#4a4a4a",INK,2)
    o+=L([pl(*q) for q in m["path"]],INK if not("hole" in m and not m["hole"][3]) else "#111",5,m="k")
    for s in("奥","手前"):
        q=campos(m,s)[0];a=pl(q[0],q[1]);o+=f'<rect x="{a[0]-13}" y="{a[1]-13}" width="26" height="26" fill="{RED if s=="手前" else BLU}"/>'
    return o
def mcard(m):
    o=[T(40,55,m["id"],42,a="start",w=700),T(230,57,m["name"],32,a="start",w=700),mplan(m,250 if len(m["path"]) and m["B"][0]==0 else 330,150 if m["B"][0]==0 else 190,140 if m["B"][0]==0 else 105)]
    o+=[T(560,150,"入口 → 出口",24,GRY,"start"),T(720,150,m["io"],26,a="start",w=700),f'<rect x="560" y="190" width="24" height="24" fill="{BLU}"/>',T(600,202,"奥のカメラ(今の形)",25,a="start"),f'<rect x="560" y="236" width="24" height="24" fill="{RED}"/>',T(600,248,"手前のカメラ",25,a="start")]
    for r,s in enumerate(("奥","手前")):
        y=420+r*350;o+=[T(40,y-28,s+"から",28,BLU if r==0 else RED,"start",700),T(190,y-28,f"入る:{lab(m,s,'i')}   出る:{lab(m,s,'o')}",25,a="start")]
        o+=[mframe(m,s,t,40+t*310,y,300,253) for t in range(3)]
    o+=[T(190+t*310,1070,n,24,GRY) for t,n in enumerate(("入る","途中","出る"))]
    doc(1000,1110,"".join(o),"ショット_"+m["id"].replace("/","と"))
def overview():
    o=[T(540,46,"動きの一覧:奥と手前のカメラ",36,w=700),T(560,98,"奥から(今の形)",26,BLU,w=700),T(890,98,"手前から",26,RED,w=700)]
    for i,m in enumerate(M):
        y=125+i*335;o+=[T(20,y+40,m["id"],32,a="start",w=700),T(20,y+88,m["name"],28,a="start",w=700),T(20,y+132,m["io"],25,GRY,"start")]
        t=1 if m["id"] not in("動-5","動-9") else 2
        for j,s in enumerate(("奥","手前")):
            x=410+j*330;o+=[mframe(m,s,t,x,y,315,266),T(x+157,y+290,f"{lab(m,s,'i').split('(')[0]} → {lab(m,s,'o').split('(')[0]}",22,GRY)]
    doc(1080,125+len(M)*335+10,"".join(o),"見比べ_動き一覧")
if __name__=="__main__":
    for m in M:mcard(m);print(m["id"],[(s,lab(m,s,"i"),lab(m,s,"o")) for s in("奥","手前")])
    overview()
    # 視線の組を、奥のカメラで撮った場合
    S["奥視-1"]=sh(name="",i="エ",o="イ",gaze="ア",win="ア",shape="四角",cam=edge("ア",1,5),camn="",tgt=(0,.5,.54),f=470)
    S["奥視-2"]=sh(name="",i="エ",o="イ",gaze="ウ",win="ウ",shape="丸",cam=edge("ウ",2,6),camn="",tgt=(1,.5,.54),f=470)
    o=[T(540,46,"視線の組:手前から/奥から",36,w=700)]
    for r,(a,b,l,c) in enumerate((("視-1","視-2","手前から(仮決めの形)",RED),("奥視-1","奥視-2","奥から(前はアを見て、アの隣の1-5。後はウを見て、ウの隣の2-6)",BLU))):
        y=150+r*470;o.append(T(30,y-35,l,26,c,"start",700));o+=[frame(S[a],.5,30,y,500,421-60),frame(S[b],.5,550,y,500,361)]
        print(a,[scr(S[q],D[S[q]["gaze"]]) for q in(a,b)],[scr(S[q],D["イ"]) for q in(a,b)])
    doc(1080,1000,"".join(o),"見比べ_視線_奥と手前")
