# ショットの一覧 → 1ショット1枚のカードと、見比べの画像
from shots import *
OUT="/mnt/user-data/outputs/"
def neg(v): return (-v[0],-v[1])
def sh(**k):
    d=dict(win=None,shape=None,gaze=None,tint=None,start="in");d.update(k);return d
INWARD=lambda c:tuple((CR[c][i]) for i in range(3))
S={
"視-1":sh(name="歩きながら窓の外を見る",i="エ",o="イ",gaze="ウ",win="ウ",shape="四角",cam=edge("ウ",3,7),camn="ウの隣の 3-7",tgt=(1,.5,.54),f=470),
"視-2":sh(name="歩きながら窓の外を見る(受け手)",i="エ",o="イ",gaze="ア",win="ア",shape="丸",cam=edge("ア",4,8),camn="アの隣の 4-8",tgt=(0,.5,.54),f=470),
"動-1":sh(name="曲がる(手前から撮る)",i="エ",o="ア",cam=(1,1,1),camn="3",tgt=(.42,.42,.42),f=290),
"動-2":sh(name="曲がる(奥から撮る)",i="エ",o="ア",cam=(0,0,1),camn="1",tgt=(.58,.58,.42),f=290),
"姿-1":sh(name="窓の外を見て、左上へ曲がる",i="エ",o="ア",gaze="ウ",win="ウ",shape="四角",cam=edge("ウ",3,7),camn="ウの隣の 3-7",tgt=(1,.5,.54),f=470,tint={"ア":"#dcebd5","イ":"#c9dfc0","エ":"#e8f1e2","床":"#e6d9c0","天":"#f6f8f2"}),
}
def mov(s,t):
    a=neg(DIR[s["i"]]);b=DIR[s["o"]]
    if t<.5: k=.84*(.5-t); return (.5-a[0]*k,.5-a[1]*k),a
    k=.84*(t-.5); return (.5+b[0]*k,.5+b[1]*k),(DIR[s["gaze"]] if s["gaze"] and t==.5 else (b if t>.5 else a))
def scr(s,v):
    dx,dy=s["tgt"][0]-s["cam"][0],s["tgt"][1]-s["cam"][1];l=math.hypot(dx,dy);fx,fy=dx/l,dy/l
    r=v[0]*(-fy)+v[1]*fx; r*=RS; d=v[0]*fx+v[1]*fy
    a="右" if r>.35 else "左" if r<-.35 else ""; b="奥" if d>.35 else "手前" if d<-.35 else ""
    return a+b
# cam() と同じ左右になるよう、符号を実際の投影で決める
_p=cam((2,1,.5),(1,.5,.5),100,0,0,0,0);RS=1
_r=1 if _p((1,0,.5))[0]>_p((1,.9,.5))[0] else -1
_v=(0,-1);_f=(-1,-.5);RS=_r*(1 if _v[0]*(-_f[1])+_v[1]*_f[0]>0 else -1)
def door(f):
    g=lambda u,z:{"ア":(0,u,z),"イ":(u,0,z),"ウ":(1,u,z),"エ":(u,1,z)}[f]
    return [g(.28,0),g(.72,0),g(.72,.82),g(.28,.82)]
def frame(s,t,x,y,w,h):
    N[0]+=1;i=N[0];k=w/440;p=cam(s["cam"],s["tgt"],s["f"]*k,x,y,w,h);col={**COL,**(s["tint"] or {})}
    pos,look=mov(s,t);rm=""
    for f,vs in FA.items():
        q=[CR[v] for v in vs];c=[sum(a[j] for a in q)/4 for j in range(3)]
        if sum((.5-c[j])*(s["cam"][j]-c[j]) for j in range(3))>1e-6:
            rm+=P([p(a) for a in q],col[f],INK,2*k)
            if f in(s["i"],s["o"]): rm+=P([p(a) for a in door(f)],"#fff",INK,2*k)
    body=rm+person(p,pos,look,k)
    if s["win"]:
        W=[p(a) for a in winpts(s["win"],s["shape"])]
        z=f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#d8d8d8"/><clipPath id="w{i}"><polygon points="{" ".join(f"{a},{b}" for a,b in W)}"/></clipPath><g clip-path="url(#w{i})">{body}</g>'+P(W,"none",BLU,9*k)+P([p(CR[v]) for v in FA[s["win"]]],"none","#9a9a9a",2*k)
    else: z=body
    return clip(f"f{i}",x,y,w,h,z)
def plan(items,ox,oy,Z,road=(),lab=True):
    c=math.sqrt(.5);pl=lambda x,y:(ox+(x-y)*c*Z,oy+(x+y)*c*Z);o=[];k=Z/125
    sq=lambda a,b:[pl(a,b),pl(a+1,b),pl(a+1,b+1),pl(a,b+1)]
    for a,b in road:o.append(P(sq(a,b),"#dedede","#bbb",2*k))
    for id,x0,y0,n,_ in items:
        s=S[id]
        if s["win"]:o.append(P(sq(x0+DIR[s["win"]][0],y0),"none",GRY,2.5*k).replace("/>",f' stroke-dasharray="{8*k} {7*k}"/>'))
    for id,x0,y0,n,fill in items:
        s=S[id];q=lambda x,y:pl(x0+x,y0+y);o.append(P(sq(x0,y0),fill,INK,3*k))
        if s["win"]:
            wx=1 if s["win"]=="ウ" else 0;o.append(L([q(wx,.15),q(wx,.85)],BLU,11*k))
    for id,x0,y0,n,fill in items:
        s=S[id];q=lambda x,y:pl(x0+x,y0+y);a=neg(DIR[s["i"]]);b=DIR[s["o"]]
        o.append(L([q(.5-a[0]*.92,.5-a[1]*.92),q(.5,.5),q(.5+b[0]*.92,.5+b[1]*.92)],INK,5*k,m="k"))
        if s["gaze"]:g=DIR[s["gaze"]];o.append(L([q(.5,.5),q(.5+g[0]*.88,.5+g[1]*.88)],BLU,5*k,f"{10*k} {7*k}","b"))
        C=q(s["cam"][0],s["cam"][1]);r=13*k;o.append(f'<rect x="{C[0]-r}" y="{C[1]-r}" width="{2*r}" height="{2*r}" fill="{RED}"/>')
        m=q(.5,.5);o+=[f'<circle cx="{m[0]}" cy="{m[1]}" r="{25*k}" fill="#fff" stroke="{INK}" stroke-width="{3*k}"/>']+([T(*m,n,27*k,w=700)] if n else [])
    return "".join(o)
def doc(W,H,body,name):
    s=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" {F}>{DEF}<rect width="{W}" height="{H}" fill="#fff"/>{body}</svg>'
    cairosvg.svg2png(bytestring=s.encode(),write_to=OUT+name+".png",output_width=W)
def card(id):
    s=S[id];o=[T(50,60,id,46,a="start",w=700),T(190,62,s["name"],32,a="start",w=700)]
    ox,oy=(300,265) if s["win"]=="ア" else (230,170) if s["win"] else (230,205)
    o.append(plan([(id,0,0,"","#eef2f6")],ox,oy,150))
    rows=[("入口 → 出口",f'{s["i"]} → {s["o"]}'),("視線",s["gaze"] or "なし"),("窓",f'{s["win"]} の面、{s["shape"]}' if s["win"] else "なし"),("カメラ",s["camn"])]
    for k,(a,b) in enumerate(rows):o+=[T(530,170+k*46,a,24,GRY,"start"),T(700,170+k*46,b,26,a="start",w=700)]
    o.append(T(530,385,"映像での向き",24,RED,"start",700))
    v=[("入る",scr(s,neg(DIR[s["i"]])))]+([("見る",scr(s,DIR[s["gaze"]]))] if s["gaze"] else [])+[("出る",scr(s,DIR[s["o"]]))]
    o.append(T(530,428,"  ".join(f"{a}:{b}" for a,b in v),25,a="start"))
    o.append(frame(s,.5,150,520,700,590))
    for k,t in enumerate((.12,.5,.88)):o+=[frame(s,t,50+k*307,1150,286,241),T(50+k*307+143,1420,["入る","途中","出る"][k],24,GRY)]
    doc(1000,1460,"".join(o),"ショット_"+id)
def compare():
    R=[("動き","動-1",.88,.12,"○ 映像の右奥へ出て、右奥へ入る","道が伸びる",[("視-1",0,0,"前","#dfe8f1"),("動-1",0,-3,"次","#f4d9cf")],[(0,-1),(0,-2)]),
       ("視線","視-2",.5,.5,"○ 右と左で見合う","向かい合い、人物が移る",[("視-1",0,0,"前","#dfe8f1"),("視-2",3,0,"次","#f4d9cf")],[]),
       ("姿勢","姿-1",.5,.5,"○ 位置、姿勢、窓の形が同じ","同じ場所に上書き。進む向きが変わる",[("姿-1",0,0,"次","#c9dfc0")],[]),
       ("動き","動-2",.88,.12,"× 映像の右奥へ出たのに、左手前へ入る","繋がらない",[],[])]
    o=[T(540,48,"同じ前ショット「視-1」に、4つを繋ぐ",36,w=700),T(165,105,"前の切れ目",26,GRY),T(485,105,"次の始まり",26,GRY),T(850,105,"空間",26,GRY)]
    for k,(g,id,ta,tb,why,res,it,rd) in enumerate(R):
        y=135+k*385;bad=why[0]=="×"
        o+=[frame(S["視-1"],ta,20,y,300,253),frame(S[id],tb,340,y,300,253),T(20,y+285,f"{g}:{id}",27,a="start",w=700),T(175,y+285,why,25,RED if bad else INK,"start"),T(20,y+325,"→ "+res,25,a="start")]
        if it:
            Z,ox,oy={"動-1":(62,770,y+185),"視-2":(62,770,y+45),"姿-1":(100,835,y+55)}[id];o.append(plan(it,ox,oy,Z,rd))
        else:o.append(T(850,y+126,"×",110,RED))
        o.append(f'<line x1="20" x2="1060" y1="{y+357}" y2="{y+357}" stroke="#ddd" stroke-width="2"/>')
    doc(1080,1680,"".join(o),"見比べ_視-1")
if __name__=="__main__":
    for i in S:card(i);s=S[i];print(i,scr(s,neg(DIR[s["i"]])),s["gaze"] and scr(s,DIR[s["gaze"]]),scr(s,DIR[s["o"]]))
    compare()
