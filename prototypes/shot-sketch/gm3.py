import join
from gate2 import *
from angles import *
from join import ID,_fit
HB={}
def gate_plain(px,x,y,w,h):
    N[0]+=1;i=N[0];k=w/440;p=Cam(CAMP,TG,FF*k,x,y,w,h);o=f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#fff"/>'
    def raw(pts,c):
        q=p.poly(pts);return P(q,c,c,k) if len(q)>2 else ""
    for j in range(24):
        a=-2.4+j*.2;t=max(0,min(1,(-a-.1)/2.2))**.8;o+=raw([(a,0,0),(a+.21,0,0),(a+.21,1,0),(a,1,0)],mixc("#e6d9c0",t))
    far=box(p,1-T0,1,.15-T1,.15,0,ZT,k);near=box(p,1-T0,1,.85,.85+T1,0,ZT,k);top=box(p,1-T0,1,.15-T1,.85+T1,ZT,ZT+.09,k);pr=person(p,(px,.5),D["ウ"],k)
    o+=(pr+far+near+top) if px<.9 else (far+pr+near+top) if px<1.12 else (far+near+top+pr)
    return clip(f"f{i}",x,y,w,h,o)
# ---- ポーズ
mL=dict(ID["動-7"]);mL["_f"]=_fit(mL,"3-7")
mR=dict(ID["動-1/2"]);mR["_f"]=mL["_f"]
def pose(m,pos,look,arm,x,y,w,h,tint=False):
    """arm:0=下ろす 1=両手を上げる"""
    old=dict(COL)
    if tint:COL.update({"ア":"#dcebd5","イ":"#c9dfc0","エ":"#e8f1e2","ウ":"#eef5e9","床":"#e6d9c0"})
    def ex(p,k):
        X,Y,Z=pos;s=p.scale((X,Y,Z+.6));dx,dy=look;sx,sy=-dy,dx;R=[]
        for e in(-1,1):
            sh_=(X+sx*.09*e,Y+sy*.09*e,Z+.36);hd=(X+sx*(.13+.02*(1-arm))*e+dx*.09*arm,Y+sy*(.13+.02*(1-arm))*e+dy*.09*arm,Z+.17+.61*arm);a,b=p(sh_),p(hd)
            R.append(L([a,b],INK,4*k)+f'<circle cx="{b[0]}" cy="{b[1]}" r="{.034*s}" fill="#fff" stroke="{INK}" stroke-width="{2.5*k}"/>')
        D["_"]=look;return "".join(R)+person3(p,pos,look,k) if arm<.5 else person3(p,pos,look,k)+"".join(R)
    r=aframe(m,"3-7",x,y,w,h,(),ex);COL.clear();COL.update(old);return r
# ---- 丸窓 → 床の丸(カメラは面から2マス)
Fz,Dz,Rz=640,2.0,.36
def ring(kind,u,x,y,w,h):
    N[0]+=1;i=N[0];k=w/440;f=Fz*k;cx,cy=x+w/2,y+h/2;pj=lambda a,b,d:(cx+a/d*f,cy-b/d*f);r=Rz/Dz*f;Q=lambda pts,c:P([pj(*a) for a in pts],c,INK,2*k)
    if kind=="A":
        o=f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#d8d8d8"/><clipPath id="c{i}"><circle cx="{cx}" cy="{cy}" r="{r}"/></clipPath>'
        ins=Q([(-.5,-.5,3),(.5,-.5,3),(.5,.5,3),(-.5,.5,3)],"#dfe8f1")+Q([(-.5,-.5,2),(.5,-.5,2),(.5,-.5,3),(-.5,-.5,3)],"#f1ede2")+Q([(-.5,-.5,2),(-.5,.5,2),(-.5,.5,3),(-.5,-.5,3)],"#f9e8e1")+Q([(.5,-.5,2),(.5,.5,2),(.5,.5,3),(.5,-.5,3)],"#cddae8")
        d=2.5;z=f/d;hd=pj(u,0,d);bd=pj(u,-.31,d);e="".join(f'<circle cx="{hd[0]+q*z}" cy="{hd[1]}" r="{.016*z}" fill="{INK}"/>' for q in(.035,.085))
        ins+=f'<ellipse cx="{bd[0]}" cy="{bd[1]}" rx="{.1*z}" ry="{.19*z}" fill="#777" stroke="{INK}" stroke-width="{3*k}"/><circle cx="{hd[0]}" cy="{hd[1]}" r="{.1*z}" fill="#fff" stroke="{INK}" stroke-width="{3*k}"/>'+e
        o+=f'<g clip-path="url(#c{i})">{ins}</g><circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{BL2}" stroke-width="{9*k}"/>'
    else:
        o=f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#fff"/>'+Q([(-3,-.5,2),(3,-.5,2),(3,.5,2),(-3,.5,2)],"#e6d9c0")+f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="#efe6d2" stroke="{BL2}" stroke-width="{9*k}"/>'
        z=f/1.5;hd=pj(u,0,1.5);zb=f/1.75;bd=pj(u,0,1.75)
        for s in(-1,1):o+=f'<circle cx="{bd[0]+.05*s*zb}" cy="{bd[1]+.15*s*zb}" r="{.036*zb}" fill="#fff" stroke="{INK}" stroke-width="{2.5*k}"/>'
        o+=f'<ellipse cx="{bd[0]}" cy="{bd[1]}" rx="{.1*zb}" ry="{.125*zb}" fill="#777" stroke="{INK}" stroke-width="{3*k}"/><circle cx="{hd[0]}" cy="{hd[1]}" r="{.1*z}" fill="#fff" stroke="{INK}" stroke-width="{3*k}"/>'+"".join(f'<circle cx="{hd[0]+.088*z}" cy="{hd[1]+s*.034*z}" r="{.014*z}" fill="{INK}"/>' for s in(-1,1))
    return clip(f"f{i}",x,y,w,h,o)
def world(ox,oy,s,kind):
    q=iso(ox,oy,s);rg=[(.5+.36*math.cos(t*math.pi/18),.5+.36*math.sin(t*math.pi/18)) for t in range(36)];o=""
    fig=lambda b,h,ang:f'<ellipse cx="{b[0]}" cy="{b[1]}" rx="{.1*s}" ry="{.19*s}" transform="rotate({ang} {b[0]} {b[1]})" fill="#777" stroke="{INK}" stroke-width="2.5"/><circle cx="{h[0]}" cy="{h[1]}" r="{.1*s}" fill="#fff" stroke="{INK}" stroke-width="2.5"/>'
    if kind=="A":
        o+="".join(P([q(*V[i]) for i in FA[f]],c,INK,2) for f,c in(("ア","#dfe8f1"),("イ","#cddae8"),("床","#f1ede2")))
        o+=L([q(.5,1.5,.02),q(.5,-.6,.02)],INK,4,m="k")+fig(q(.5,.5,.2),q(.5,.5,.5),0)
        o+=P([q(*V[i]) for i in FA["ウ"]],"#999",INK,2,.18)+P([q(1,a,b) for a,b in rg],"none",BL2,5)
    else:
        o+=P([q(1,1.7,0),q(1,-.7,0),q(1,-.7,1),q(1,1.7,1)],"#e6d9c0",INK,2)+P([q(1,a,b) for a,b in rg],"#efe6d2",BL2,5)+L([q(1,1.6,.5),q(1,-.62,.5)],INK,4,m="k")+fig(q(1.2,.5,.5),q(1.5,.5,.5),-60)
    c=q(2.3,.5,.5);t=q(1.75,.5,.5);return o+L([c,t],RED,2.5,"6 5")+f'<rect x="{c[0]-12}" y="{c[1]-12}" width="24" height="24" fill="{RED}"/>'
if __name__=="__main__":
    U,Lk=(0,-1),(-1,0);w,h=500,417
    ln=lambda y:f'<line x1="20" x2="1060" y1="{y}" y2="{y}" stroke="#ddd" stroke-width="2"/>'
    o=[T(540,44,"A 窓 → 屋外の門(背景なし)",34,w=700),CA.frame(S["視-1"],.5,20,80,w,h),gate_plain(.5,560,80,w,h),ln(525)]
    o+=[T(540,570,"B ポーズ:伸びをする → 梯子をつかむ",34,w=700),pose(mR,(.5,.24,0),U,1,20,605,w,h),pose(mL,(.5,.24,0),U,1,560,605,w,h,True)]
    o+=[pose(mR,(.5,.6,0),U,0,20,1040,330,275),T(185,1340,"歩いてきて、伸びをする",24),pose(mL,(.5,.22,.2),U,1,730,1040,330,275,True),T(895,1340,"そのまま上る",24),T(540,1160,"位置も姿勢も同じ",27,w=700),T(540,1205,"手の意味だけが変わる",27),ln(1375)]
    o+=[T(540,1420,"C 丸窓 → 床の丸い模様(壁が床になる)",34,w=700),T(270,1465,"前:外から、横切る人",25,GRY),T(810,1465,"次:真上から、横切る人",25,GRY),ring("A",0,20,1485,w,h),ring("B",0,560,1485,w,h)]
    o+=[T(270,1950,"空間(前)",26,w=700),T(810,1950,"空間(次)",26,w=700),world(230,2130,140,"A"),world(770,2130,140,"B"),T(540,2350,"赤いカメラは、どちらも同じ場所。窓のあった壁が、次の空間の床になる",26)]
    doc(1080,2385,"".join(o),"グラフィックマッチ_3種類")
    W_,H_=480,400
    def png(s):return Image.open(io.BytesIO(cairosvg.svg2png(bytestring=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W_} {H_}" width="{W_}" height="{H_}">{s}</svg>'.encode()))).convert("RGB")
    def gif(F_,n):F_[0].save(OUT+n+".gif",save_all=True,append_images=F_[1:],duration=85,loop=0)
    A=[png(pose(mR,(.5,.85-.61*i/9,0),U,0,0,0,W_,H_)) for i in range(10)]+[png(pose(mR,(.5,.24,0),U,i/5,0,0,W_,H_)) for i in range(1,6)];B=[png(pose(mL,(.5,.24-.02*min(1,i/4),i*.045),U,1,0,0,W_,H_,True)) for i in range(16)]
    gif(A+[A[-1]]*5+[B[0]]*5+B+[B[-1]]*3,"動きB_伸びから梯子")
    gif([png(ring("A",-.42+.03*i,0,0,W_,H_)) for i in range(15)]+[png(ring("B",.03*i,0,0,W_,H_)) for i in range(22)],"動きC_丸窓から床の丸")
