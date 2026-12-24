# ショットを記号で書くと、真上の図と映像(計算した透視)を描く。x=右下(ウ) y=左下(エ) z=上
import math,cairosvg
src=open('mk.py').read().split("def sheet():")[0]; exec(src)
exec("def cam("+open('mk.py').read().split("def cam(")[1].split("def person(")[0])
exec("def clip("+open('mk.py').read().split("def clip(")[1].split("def under(")[0])
DIR={"ア":(-1,0),"イ":(0,-1),"ウ":(1,0),"エ":(0,1)}
COL={"ア":"#dfe8f1","イ":"#cddae8","ウ":"#f4d9cf","エ":"#f9e8e1","床":"#f1ede2","天":"#faf8f2"}
CR={1:(0,0,1),2:(1,0,1),3:(1,1,1),4:(0,1,1),5:(0,0,0),6:(1,0,0),7:(1,1,0),8:(0,1,0)}
def edge(cell,a,b): return tuple((CR[a][i]+CR[b][i])/2+(DIR[cell][i] if cell and i<2 else 0) for i in range(3))
def winpts(face,shape):
    r=[(.15,.18),(.85,.18),(.85,.9),(.15,.9)] if shape=="四角" else [(.5+.37*math.cos(t*math.pi/24),.55+.37*math.sin(t*math.pi/24)) for t in range(48)]
    f={"ア":lambda u,z:(0,u,z),"イ":lambda u,z:(u,0,z),"ウ":lambda u,z:(1,u,z),"エ":lambda u,z:(u,1,z)}[face]
    return [f(*q) for q in r]
def person(p,c,look,k=1):
    b=(*c,.24);hd=(*c,.62);R=.12;s=p.scale(b);x,y=p(b)
    o=[f'<ellipse cx="{x}" cy="{y}" rx="{.12*s}" ry="{.23*s}" fill="#777" stroke="{INK}" stroke-width="{3*k}"/>']
    s=p.scale(hd);x,y=p(hd);o.append(f'<circle cx="{x}" cy="{y}" r="{R*s}" fill="#fff" stroke="{INK}" stroke-width="{3*k}"/>')
    for a in(-.42,.42):
        g=(look[0]*math.cos(a)-look[1]*math.sin(a),look[0]*math.sin(a)+look[1]*math.cos(a),.05)
        e=tuple(h+R*i for h,i in zip(hd,g))
        if p.front(e,g)>0:
            ex,ey=p(e);o.append(f'<circle cx="{ex}" cy="{ey}" r="{.022*s}" fill="{INK}"/>')
    return "".join(o)
N=[0]
def frame(sh,t,x,y,w,h):
    N[0]+=1;i=N[0];k=w/440
    p=cam(sh["cam"],sh["tgt"],sh["f"]*k,x,y,w,h)
    d=DIR[sh["out"]];s0=-.42+.84*t
    pos=(.5+d[0]*s0,.5+d[1]*s0); look=DIR[sh["gaze"]] if abs(t-.5)<.01 else d
    rm=""
    for f,vs in FA.items():
        q=[CR[v] for v in vs];c=[sum(a[j] for a in q)/4 for j in range(3)]
        n=[.5-c[j] for j in range(3)]
        if sum(n[j]*(sh["cam"][j]-c[j]) for j in range(3))>1e-6: rm+=P([p(a) for a in q],COL[f],INK,2*k)
    W=[p(a) for a in winpts(sh["win"],sh["shape"])]
    s=f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#d8d8d8"/><clipPath id="w{i}"><polygon points="{" ".join(f"{a},{b}" for a,b in W)}"/></clipPath><g clip-path="url(#w{i})">{rm}{person(p,pos,look,k)}</g>'+P(W,"none",BLU,9*k)
    # 壁の端(外側の面の輪郭)
    s+=P([p(CR[v]) for v in FA[sh["win"]]],"none","#9a9a9a",2*k)
    return clip(f"f{i}",x,y,w,h,s)
def plan(items,ox,oy,S):
    c=math.sqrt(.5);pl=lambda x,y:(ox+(x-y)*c*S,oy+(x+y)*c*S);o=[]
    for sh,x0 in items:
        sq=lambda a:[pl(a,0),pl(a+1,0),pl(a+1,1),pl(a,1)]
        o.append(P(sq(x0+DIR[sh["win"]][0]),"none",GRY,3).replace("/>",' stroke-dasharray="8 7"/>'))
    for sh,x0 in items:
        o.append(P([pl(x0,0),pl(x0+1,0),pl(x0+1,1),pl(x0,1)],sh["col"]))
        wx=x0+(1 if sh["win"]=="ウ" else 0);o.append(L([pl(wx,.15),pl(wx,.85)],BLU,11))
        C=pl(x0+sh["cam"][0],sh["cam"][1])
        for far in((.12,.03),(.12,.97)) : o.append(L([C,pl(x0+(far[0] if sh["win"]=="ウ" else 1-far[0]),far[1])],RED,2,"6 6"))
        g=DIR[sh["gaze"]];d=DIR[sh["out"]]
        o+=[L([pl(x0+.5-d[0]*.95,.5-d[1]*.95),pl(x0+.5+d[0]*.95,.5+d[1]*.95)],INK,5,m="k"),L([pl(x0+.5,.5),pl(x0+.5+g[0]*.88,.5)],BLU,5,"10 7","b")]
        a=pl(x0+.5,.5);o+=[f'<circle cx="{a[0]}" cy="{a[1]}" r="25" fill="#fff" stroke="{INK}" stroke-width="3"/>',T(*a,sh["n"],27,w=700),f'<rect x="{C[0]-13}" y="{C[1]-13}" width="26" height="26" fill="{RED}"/>']
    return "".join(o),pl
A=dict(n="前",col="#dfe8f1",out="イ",gaze="ウ",win="ウ",shape="四角",cam=edge("ウ",3,7),tgt=(1,.5,.54),f=470)
B=dict(n="後",col="#f4d9cf",out="イ",gaze="ア",win="ア",shape="丸",cam=edge("ア",4,8),tgt=(0,.5,.54),f=470)
if __name__=="__main__":
    H=1650;o=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 {H}" width="1080" height="{H}" {F}>{DEF}<rect width="1080" height="{H}" fill="#fff"/>',T(540,50,"視線:どちらも窓の外から",38,w=700),T(540,98,"真上から見た図。上が奥",26,GRY)]
    s,pl=plan([(A,0),(B,4)],290,190,125);o.append(s)
    a=pl(2,1);o.append(T(a[0]-24,a[1]+16,"前:ウの隣の 3-7",26,RED,"end"))
    a=pl(3,1);o.append(T(a[0]-24,a[1]+16,"後:アの隣の 4-8",26,RED,"end"))
    lx,ly=700,180
    for k,(c_,t) in enumerate([(RED,"カメラ(高さは真ん中)"),(BLU,"視線"),(INK,"歩く向き(イへ)"),(BLU,"窓")]):
        y=ly+k*42
        o.append(f'<rect x="{lx+14}" y="{y-12}" width="24" height="24" fill="{c_}"/>' if k==0 else L([(lx,y),(lx+52,y)],c_,[0,5,5,11][k],"10 7" if k==1 else "",["","b","k",""][k])); o.append(T(lx+70,y,t,26,a="start"))
    y0=890;o+=[f'<line x1="40" x2="1040" y1="800" y2="800" stroke="#ddd" stroke-width="2"/>',T(290,850,"前の映像(四角い窓)",28,w=700),T(790,850,"後の映像(丸い窓)",28,w=700)]
    o+=[frame(A,.5,55,y0,475,400),frame(B,.5,550,y0,475,400)]
    y1=1390;o.append(T(540,1330,"歩いている間の見え方(左から順に:入る、見る、出る)",26,GRY))
    for k,t in enumerate((.12,.5,.88)): o+=[frame(A,t,55+k*161,y1,153,129),frame(B,t,550+k*161,y1,153,129)]
    o.append(T(540,1590,"カメラの位置から計算した画。部屋と人物は仮の形",24,GRY)+"</svg>")
    s="".join(o);open("v.svg","w").write(s);cairosvg.svg2png(bytestring=s.encode(),write_to="/mnt/user-data/outputs/視線_どちらも窓の外から.png",output_width=1080)
