from gate import *
import cards as CA
mixc=lambda c,t:"#"+"".join(f"{round(int(c[j:j+2],16)*(1-t)+int('ffffff'[j-1:j+1],16)*t):02x}" for j in(1,3,5))
def outdoor(px,x,y,w,h):
    N[0]+=1;i=N[0];k=w/440;p=Cam(CAMP,TG,FF*k,x,y,w,h);o=f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#e3f1fa"/>'
    def raw(pts,c,ln=None):
        q=p.poly(pts);return P(q,c,ln or c,(1.5 if ln else 1)*k) if len(q)>2 else ""
    n=26;e=[-40*(1-j/n)**3+2.2 for j in range(n+1)]          # 遠いほど白へ
    for a,b in zip(e,e[1:]):
        t=max(0,min(1,(-(a+b)/2-1)/9));g=mixc("#cfe0b4",t)
        o+=raw([(a,-40,0),(b,-40,0),(b,1.6,0),(a,1.6,0)],g)+raw([(a,.24,0),(b,.24,0),(b,.76,0),(a,.76,0)],mixc("#ead9b5",t))
    for tx,ty,s in((-3.2,-1.6,1.25),(-2.2,.95,1.0),(-5.5,-.5,1.5),(-1.6,-2.3,1.1)):       # 木
        q=p((tx,ty,0));z=p.scale((tx,ty,.5))
        o+=f'<rect x="{q[0]-.05*z}" y="{q[1]-.45*s*z}" width="{.1*z}" height="{.45*s*z}" fill="#a98d68" stroke="{INK}" stroke-width="{1.2*k}"/><circle cx="{q[0]}" cy="{q[1]-.72*s*z}" r="{.36*s*z}" fill="#b5d19a" stroke="{INK}" stroke-width="{1.5*k}"/>'
    far=box(p,1-T0,1,.15-T1,.15,0,ZT,k);near=box(p,1-T0,1,.85,.85+T1,0,ZT,k);top=box(p,1-T0,1,.15-T1,.85+T1,ZT,ZT+.09,k);pr=person(p,(px,.5),D["ウ"],k)
    o+=(pr+far+near+top) if px<.9 else (far+pr+near+top) if px<1.12 else (far+near+top+pr)
    return clip(f"f{i}",x,y,w,h,o)
# ---- 正面の丸い口 → 真上から見た丸い穴
R_=.36;D_=.97;FC=330
def cube1(kind,s,x,y,w,h):
    """kind A:奥の壁に丸い口(カメラは手前の壁の真ん中) B:床に丸い穴(カメラは天井の真ん中)。画面の座標(u右,v上,d奥行き)で描く"""
    N[0]+=1;i=N[0];k=w/440;f=FC*k;cx,cy=x+w/2,y+h/2;pj=lambda u,v,d:(cx+u/d*f,cy-v/d*f)
    n=.2;q=lambda pts,c:P([pj(*a) for a in pts],c,INK,2*k)
    a=.5;C=(dict(l="#dfe8f1",r="#f4d9cf",t="#faf8f2",b="#f1ede2",e="#cddae8") if kind=="A" else dict(l="#dcebd5",r="#e8f1e2",t="#c9dfc0",b="#f3f7ec",e="#e6d9c0"))
    o=q([(-a,-a,n),(-a,a,n),(-a,a,D_),(-a,-a,D_)],C["l"])+q([(a,-a,n),(a,a,n),(a,a,D_),(a,-a,D_)],C["r"])+q([(-a,a,n),(a,a,n),(a,a,D_),(-a,a,D_)],C["t"])+q([(-a,-a,n),(a,-a,n),(a,-a,D_),(-a,-a,D_)],C["b"])+q([(-a,-a,D_),(a,-a,D_),(a,a,D_),(-a,a,D_)],C["e"])
    r=R_/D_*f
    if kind=="A":ins=f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="#fff"/><rect x="{cx-r}" y="{pj(0,-.5,2.2)[1]}" width="{2*r}" height="{2*r}" fill="#f1ede2"/><line x1="{cx-r}" x2="{cx+r}" y1="{pj(0,-.5,2.2)[1]}" y2="{pj(0,-.5,2.2)[1]}" stroke="#bbb" stroke-width="{1.5*k}"/>'
    else:
        ins="".join(f'<circle cx="{cx}" cy="{cy}" r="{R_/(D_+j*.16)*f}" fill="{mixc("#2b2b2b",.62*(1-j/11)**1.5)}"/>' for j in range(12))
    # 人物
    if kind=="A":     # s=カメラからの距離
        d=s;hz_=0;hd=pj(0,0,d);bd=pj(0,-.31,d);z=f/d
        pr=f'<ellipse cx="{bd[0]}" cy="{bd[1]}" rx="{.1*z}" ry="{.19*z}" fill="#777" stroke="{INK}" stroke-width="{3*k}"/><circle cx="{hd[0]}" cy="{hd[1]}" r="{.1*z}" fill="#fff" stroke="{INK}" stroke-width="{3*k}"/>'
    else:
        d,v=s;hd=pj(0,v,d);bd=pj(0,v,d+.31);pr=f'<circle cx="{bd[0]}" cy="{bd[1]}" r="{.11/(d+.31)*f}" fill="#777" stroke="{INK}" stroke-width="{3*k}"/><circle cx="{hd[0]}" cy="{hd[1]}" r="{.1/d*f}" fill="#fff" stroke="{INK}" stroke-width="{3*k}"/>';d=d
    inside=(d>=D_-.001);cp=f'<clipPath id="c{i}"><circle cx="{cx}" cy="{cy}" r="{r}"/></clipPath>'
    ring=f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{BL2}" stroke-width="{9*k}"/>'
    o+=cp+f'<g clip-path="url(#c{i})">{ins}{pr if inside else ""}</g>'+ring+("" if inside else pr)
    return clip(f"f{i}",x,y,w,h,o)
def isoc(ox,oy,s,kind):
    q=iso(ox,oy,s);col=("#dfe8f1","#cddae8","#f1ede2") if kind=="A" else("#dcebd5","#c9dfc0","#e6d9c0")
    o="".join(P([q(*V[i]) for i in FA[f]],c,INK,2.5) for f,c in zip(("ア","イ","床"),col));ring=[(.5+.36*math.cos(t*math.pi/18),.5+.36*math.sin(t*math.pi/18)) for t in range(36)]
    o+=P([q(a,0,b) for a,b in ring] if kind=="A" else [q(a,b,0) for a,b in ring],"#fff" if kind=="A" else "#4a4a4a",BL2,5)
    c=q(.5,1,.5) if kind=="A" else q(.5,.5,1);m=q(.5,.62,.35);t=q(.5,-.75,.35) if kind=="A" else q(.5,.5,-.75)
    st=q(.5,.6,.35) if kind=="A" else q(.5,.5,.35)
    return o+L([st,t],INK,5,m="k")+f'<rect x="{c[0]-12}" y="{c[1]-12}" width="24" height="24" fill="{RED}"/>'
if __name__=="__main__":
    o=[T(540,44,"1 門を屋外に置く(カメラは同じ場所)",34,a="middle",w=700)]
    o+=[CA.frame(S["視-1"],.5,20,85,500,417),outdoor(.5,560,85,500,417)]
    for j,(x,n) in enumerate(((.74,"門へ歩く"),(1.0,"くぐる"),(1.32,"手前へ出ていく"))):o+=[outdoor(x,20+j*350,520,340,283),T(190+j*350,828,n,25)]
    o+=[f'<line x1="20" x2="1060" y1="870" y2="870" stroke="#ddd" stroke-width="2"/>',T(540,915,"2 カメラの位置も変える:壁の丸い口 → 床の丸い穴",34,w=700),T(270,962,"前:正面の口をくぐる瞬間",25,GRY),T(810,962,"次:真上から、穴に落ちる瞬間",25,GRY)]
    o+=[cube1("A",D_,20,985,500,417),cube1("B",(D_,0),560,985,500,417)]
    o+=[cube1("A",.62,20,1450,270,225),T(155,1702,"奥へ歩いてきて…",24),cube1("B",(1.7,0),790,1450,270,225),T(925,1702,"…そのまま下へ",24)]
    o+=[isoc(420,1590,105,"A"),isoc(660,1590,105,"B"),T(420,1722,"横へ進む",24),T(660,1742,"",24)]
    doc(1080,1790,"".join(o),"形のグラフィックマッチ_2案")
    from join import mov2
    CA.mov=mov2;W_,H_=480,400
    def png(s):return Image.open(io.BytesIO(cairosvg.svg2png(bytestring=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W_} {H_}" width="{W_}" height="{H_}">{s}</svg>'.encode()))).convert("RGB")
    def gif(F_,n):F_[0].save(OUT+n+".gif",save_all=True,append_images=F_[1:],duration=85,loop=0)
    A=[png(CA.frame(S["視-1"],i/28,0,0,W_,H_)) for i in range(15)]
    gif(A+[A[-1]]*4+[png(outdoor(.5,0,0,W_,H_))]*6+[png(outdoor(.5+i*.045,0,0,W_,H_)) for i in range(1,21)],"動き1_窓から屋外の門")
    A=[png(cube1("A",.42+(D_-.42)*i/15,0,0,W_,H_)) for i in range(16)]
    B=[png(cube1("B",(D_+.004*i*i+.03*i,0),0,0,W_,H_)) for i in range(1,17)]
    gif(A+[png(cube1("B",(D_,0),0,0,W_,H_))]*2+B+[B[-1]]*3,"動き2_壁の口から床の穴")
