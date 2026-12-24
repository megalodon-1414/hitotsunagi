from motions import *
import io
from PIL import Image
BL2="#2a6fb5"
CAMP=(2,1,.5);TG=(1,.5,.54);FF=470
OUTC={"ア":"#dcebd5","イ":"#c9dfc0","床":"#e6d9c0","天":"#f6f8f2"}
T0,T1,ZT=.06,.12,.9      # 門の厚みの半分、柱の幅、開口の高さ
def box(p,x0,x1,y0,y1,z0,z1,k):
    fs=[]
    for pts,nr,c in(([(x1,y0,z0),(x1,y1,z0),(x1,y1,z1),(x1,y0,z1)],(1,0,0),"#2a6fb5"),([(x0,y1,z0),(x1,y1,z0),(x1,y1,z1),(x0,y1,z1)],(0,1,0),"#1f568d"),([(x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1)],(0,-1,0),"#1f568d"),([(x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0)],(0,0,-1),"#17426d"),([(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)],(0,0,1),"#5b93cc")):
        ct=tuple(sum(q[j] for q in pts)/4 for j in range(3))
        if p.front(ct,nr)>1e-6:
            q=p.poly(pts)
            if len(q)>2:fs.append((sum((a-b)**2 for a,b in zip(ct,p.pos)),P(q,c,INK,1.5*k)))
    return "".join(s for _,s in sorted(fs,key=lambda a:-a[0]))
def gframe(px,x,y,w,h,ghost=False,look="ウ",who=True):
    """門の空間:2マス(x0〜2)。門は床の中心の線(x=1)"""
    N[0]+=1;i=N[0];k=w/440;p=Cam(CAMP,TG,FF*k,x,y,w,h);o=f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#fff"/>'
    dr=lambda pts,c,lw=2:(lambda q:P(q,c,INK,lw*k) if len(q)>2 else "")(p.poly(pts))
    o+=dr([(0,0,0),(0,1,0),(0,1,1),(0,0,1)],OUTC["ア"])+dr([(0,.28,0),(0,.72,0),(0,.72,.82),(0,.28,.82)],"#fff")
    o+=dr([(0,0,0),(2,0,0),(2,0,1),(0,0,1)],OUTC["イ"])+dr([(0,0,0),(2,0,0),(2,1,0),(0,1,0)],OUTC["床"])+dr([(0,0,1),(2,0,1),(2,1,1),(0,1,1)],OUTC["天"])
    far=box(p,1-T0,1,.15-T1,.15,0,ZT,k);near=box(p,1-T0,1,.85,.85+T1,0,ZT,k);top=box(p,1-T0,1,.15-T1,.85+T1,ZT,ZT+.09,k)
    pr=person(p,(px,.5),D[look],k) if who else ""
    o+=(pr+far+near+top) if px<.9 else (far+pr+near+top) if px<1.12 else (far+near+top+pr)
    if ghost:
        q=[p(a) for a in winpts("ウ","四角")];o+=f'<polygon points="{" ".join(f"{a},{b}" for a,b in q)}" fill="none" stroke="{RED}" stroke-width="{5*k}" stroke-dasharray="{14*k} {9*k}"/>'
    return clip(f"f{i}",x,y,w,h,o)
def gplan(ox,oy,Z):
    c=math.sqrt(.5);pl=lambda x,y:(ox+(x-y)*c*Z,oy+(x+y)*c*Z);k=Z/125
    o=P([pl(0,0),pl(2,0),pl(2,1),pl(0,1)],"#c9dfc0",INK,3*k)+L([pl(1,.03),pl(1,.15)],BL2,13*k)+L([pl(1,.85),pl(1,.97)],BL2,13*k)+L([pl(1,.15),pl(1,.85)],BL2,2.5*k,"5 5")
    o+=L([pl(.5,1.42),pl(.5,.5),pl(2.42,.5)],INK,5*k,m="k");C=pl(2,1);r=13*k;m=pl(.5,.5)
    return o+f'<rect x="{C[0]-r}" y="{C[1]-r}" width="{2*r}" height="{2*r}" fill="{RED}"/><circle cx="{m[0]}" cy="{m[1]}" r="{25*k}" fill="#fff" stroke="{INK}" stroke-width="{3*k}"/>'+T(*m,"次",27*k,w=700)
if __name__=="__main__":
    import cards as CA
    o=[T(540,46,"窓枠 → 門のグラフィックマッチ(案)",36,w=700),T(270,98,"前:窓を見た瞬間",26,GRY),T(810,98,"次:門の向こうに立つ瞬間",26,GRY)]
    o+=[CA.frame(S["視-1"],.5,20,120,500,417),gframe(.5,560,120,500,417),T(540,565,"↓ 次のショットの続き",26,GRY)]
    for j,(x,n) in enumerate(((.72,"門へ歩く"),(1.0,"くぐる"),(1.32,"手前へ出ていく"))):o+=[gframe(x,20+j*350,590,340,283),T(190+j*350,900,n,26)]
    o+=[T(190,960,"枠の重なり",28,w=700),gframe(.5,20,985,340,283,True,who=False),T(190,1296,"赤い点線が、前の窓枠",24,RED)]
    o+=[T(555,960,"空間(前)",28,w=700),T(880,960,"空間(次)",28,w=700),CA.plan([("視-1",0,0,"前","#dfe8f1")],520,1040,105),gplan(850,1040,105),T(700,1296,"窓のあった線に、門が立つ。カメラは同じ場所",24)]
    doc(1080,1330,"".join(o),"窓と門のグラフィックマッチ")
    # 動き
    from join import mov2
    CA.mov=mov2;fr=[];W_,H_=480,400
    def png(s):return Image.open(io.BytesIO(cairosvg.svg2png(bytestring=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W_} {H_}" width="{W_}" height="{H_}">{s}</svg>'.encode()))).convert("RGB")
    A=[png(CA.frame(S["視-1"],i/28,0,0,W_,H_)) for i in range(15)];A+= [A[-1]]*5
    B=[png(gframe(.5,0,0,W_,H_))]*6+[png(gframe(.5+i*.045,0,0,W_,H_)) for i in range(1,21)];B+=[B[-1]]*3
    F_=A+B;F_[0].save(OUT+"窓と門の動き.gif",save_all=True,append_images=F_[1:],duration=85,loop=0,optimize=False)
