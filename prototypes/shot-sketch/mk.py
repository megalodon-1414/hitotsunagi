import math, cairosvg
F="font-family=\"'Noto Sans CJK JP',sans-serif\""
INK="#222";RED="#d0452b";BLU="#2a6fb5";GRY="#8a8a8a"
def T(x,y,s,sz=26,c=INK,a="middle",w=400): return f'<text x="{x}" y="{y+sz*.36}" font-size="{sz}" fill="{c}" text-anchor="{a}" font-weight="{w}">{s}</text>'
def L(p,c=INK,w=3,d="",m=""): 
    return f'<polyline points="{" ".join(f"{a:.1f},{b:.1f}" for a,b in p)}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linejoin="round" {f"stroke-dasharray=\"{d}\"" if d else ""} {f"marker-end=\"url(#{m})\"" if m else ""}/>'
def P(p,f="none",c=INK,w=3,o=1): return f'<polygon points="{" ".join(f"{a:.1f},{b:.1f}" for a,b in p)}" fill="{f}" fill-opacity="{o}" stroke="{c}" stroke-width="{w}" stroke-linejoin="round"/>'
def mk(i,c): return f'<marker id="{i}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="22" markerHeight="22" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0L10,5L0,10z" fill="{c}"/></marker>'
DEF="<defs>"+mk("r",RED)+mk("b",BLU)+mk("k",INK)+"</defs>"
def badge(x,y,n): return f'<circle cx="{x}" cy="{y}" r="21" fill="#fff" stroke="{INK}" stroke-width="3"/>'+T(x,y,n,26,w=700)
# x=右下 y=左下 z=上
def iso(ox,oy,s): 
    c=math.cos(math.pi/6)
    return lambda x,y,z:(ox+(x-y)*c*s, oy+(x+y)*.5*s-z*s)
V={1:(0,0,1),2:(1,0,1),3:(1,1,1),4:(0,1,1),5:(0,0,0),6:(1,0,0),7:(1,1,0),8:(0,1,0)}
FA={"ア":(1,4,8,5),"イ":(1,2,6,5),"ウ":(2,3,7,6),"エ":(3,4,8,7),"天":(1,2,3,4),"床":(5,6,7,8)}
def cen(p): return (sum(a for a,_ in p)/len(p),sum(b for _,b in p)/len(p))
def cube(ox,oy,s,faces,hide):
    q=iso(ox,oy,s);o=[]
    for f in faces:
        p=[q(*V[i]) for i in FA[f]]; o.append(P(p,{"ア":"#dfe8f1","イ":"#cddae8","床":"#f1ede2","ウ":"#f4d9cf","エ":"#f9e8e1","天":"#f1ede2"}[f])); o.append(T(*cen(p),f,54,w=700))
    for i in V:
        if i!=hide: o.append(badge(*q(*V[i]),i))
    return "".join(o)
def sheet():
    o=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1500" width="1080" height="1500" {F}>{DEF}<rect width="1080" height="1500" fill="#fff"/>',T(540,50,"会話用の記号シート(1マス)",38,w=700)]
    o+=[T(280,120,"奥の面",30,w=700),T(280,158,"手前と天井を外した図",24,GRY),cube(280,430,215,["床","ア","イ"],3)]
    o+=[T(800,120,"手前の面と天井",30,w=700),T(800,158,"外から見た図",24,GRY),cube(800,430,215,["天","ウ","エ"],5)]
    o+=[T(540,705,"3 と 5 は、画面では同じ場所に重なる。3=手前の上、5=奥の下",26,RED)]
    # 平面
    o+=[f'<line x1="40" x2="1040" y1="750" y2="750" stroke="#ddd" stroke-width="2"/>',T(290,790,"真上から見た図",30,w=700)]
    cx,cy,r=290,1020,120
    d={1:(cx,cy-r),2:(cx+r,cy),3:(cx,cy+r),4:(cx-r,cy)}
    o.append(P([d[i] for i in d],"#f1ede2"))
    for i,l in((1,"1(下に5)"),(2,"2(6)"),(3,"3(7)"),(4,"4(8)")): o.append(badge(*d[i],i))
    for n,sx,sy,w in(("ア",-1,-1,"左上へ"),("イ",1,-1,"右上へ"),("ウ",1,1,"右下へ"),("エ",-1,1,"左下へ")):
        o+=[L([(cx+sx*66,cy+sy*66),(cx+sx*118,cy+sy*118)],RED,5,m="r"),T(cx+sx*36,cy+sy*36,n,36,w=700),T(cx+sx*168,cy+sy*132,w,26,RED)]
    o+=[T(cx,cy-r-48,"奥",26,GRY),T(cx,cy+r+48,"手前",26,GRY)]
    x=560
    for k,(a,b) in enumerate([("面","ア イ ウ エ 天 床"),("角","1〜8(上が1〜4、下が5〜8)"),("辺","角2つで「3-7」"),("向き","「ウへ歩く」「ウを見る」"),("隣のマス","「ウの隣」"),("カメラ","「3から」「ウの隣の3から」"),("映像の中","「映像の右」のように必ず付ける")]):
        o+=[T(x,810+k*50,a,26,a="start",w=700),T(x+130,810+k*50,b,24,a="start")]
    o+=[f'<line x1="40" x2="1040" y1="1240" y2="1240" stroke="#ddd" stroke-width="2"/>',T(60,1285,"書き方の例",30,a="start",w=700)]
    for k,s in enumerate(["曲がる：エから入って、アへ出る。カメラは1から","窓を見る：エから入って、歩きながらウを見て、イへ出る","前のマスのウの隣に、後のマスを置く"]): o.append(T(60,1340+k*46,"・"+s,26,a="start"))
    o.append("</svg>");return "".join(o)
# ---- 透視の映像
def cam(pos,tgt,f,bx,by,w,h):
    def sub(a,b):return tuple(i-j for i,j in zip(a,b))
    def dot(a,b):return sum(i*j for i,j in zip(a,b))
    def cr(a,b):return(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
    def n(a):
        l=math.sqrt(dot(a,a));return tuple(i/l for i in a)
    fw=n(sub(tgt,pos)); rt=n(cr((0,0,1),fw)); up=cr(fw,rt)   # 左手系
    def p(q):
        d=sub(q,pos);z=max(dot(d,fw),.02);return(bx+w/2+dot(d,rt)/z*f,by+h/2-dot(d,up)/z*f)
    p.scale=lambda q:f/dot(sub(q,pos),fw); p.front=lambda c,dirv:dot(dirv,sub(pos,c)); return p
def person(p,c,walk,gaze,col):
    b=(*c,.24);hd=(*c,.62);R=.12;o=[]
    s=p.scale(b);x,y=p(b);o.append(f'<ellipse cx="{x}" cy="{y}" rx="{.12*s}" ry="{.23*s}" fill="{col}" stroke="{INK}" stroke-width="3"/>')
    s=p.scale(hd);x,y=p(hd);o.append(f'<circle cx="{x}" cy="{y}" r="{R*s}" fill="#fff" stroke="{INK}" stroke-width="3"/>')
    for a in(-.42,.42):
        g=(gaze[0]*math.cos(a)-gaze[1]*math.sin(a),gaze[0]*math.sin(a)+gaze[1]*math.cos(a),.05)
        e=tuple(h+R*i for h,i in zip(hd,g))
        if p.front(e,g)>0: ex,ey=p(e);o.append(f'<circle cx="{ex}" cy="{ey}" r="{.02*s}" fill="{INK}"/>')
    return "".join(o)
def clip(i,x,y,w,h,s): return f'<clipPath id="{i}"><rect x="{x}" y="{y}" width="{w}" height="{h}"/></clipPath><g clip-path="url(#{i})"><rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#fff"/>{s}</g><rect x="{x}" y="{y}" width="{w}" height="{h}" fill="none" stroke="{INK}" stroke-width="4"/>'
def under():
    H=1330
    o=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 {H}" width="1080" height="{H}" {F}>{DEF}<rect width="1080" height="{H}" fill="#fff"/>',T(540,50,"Claudeの理解(スケッチ2枚目)",38,w=700),T(540,98,"真上から見た図。上が奥",26,GRY)]
    S=150;c=math.sqrt(.5)
    pl=lambda x,y:(330+(x-y)*c*S,255+(x+y)*c*S)
    def cell(x,f,d=""): return P([pl(x,0),pl(x+1,0),pl(x+1,1),pl(x,1)],f,INK if not d else GRY,3).replace("/>",f' stroke-dasharray="{d}"/>') if d else P([pl(x,0),pl(x+1,0),pl(x+1,1),pl(x,1)],f)
    o+=[cell(0,"#dfe8f1"),cell(1,"#fff","8 7"),cell(3,"#f4d9cf")]
    o+=[L([pl(1,.2),pl(1,.8)],BLU,11),L([pl(3,.2),pl(3,.8)],BLU,11)]
    A=(.5,.5);B=(3.5,.5)
    for q,(xx) in(((2,1),0),((4,1),3)):   # カメラと写る範囲
        a=pl(*q); o+=[L([a,pl(xx+.05,.05)],RED,2,"6 6"),L([a,pl(*((.35,.95) if xx==0 else (3.05,.95)))],RED,2,"6 6") if xx==0 else L([a,pl(3.95,.05)],RED,2,"6 6")]
    o+=[L([pl(3.95+.05,1),pl(3.02,.9)],RED,2,"6 6")]
    for n,(x,y),g in(("前",A,.42),("後",B,-.42)):
        a=pl(x,y);o+=[L([pl(x,y+.95),pl(x,y-.95)],INK,5,m="k"),L([a,pl(x+(.88 if g>0 else -.88),y)],BLU,5,"10 7","b"),f'<circle cx="{a[0]}" cy="{a[1]}" r="27" fill="#fff" stroke="{INK}" stroke-width="3"/>',T(*a,n,28,w=700)]
    for q in((2,1),(4,1)):
        a=pl(*q);o.append(f'<rect x="{a[0]-13}" y="{a[1]-13}" width="26" height="26" fill="{RED}"/>')
    a=pl(2,1);o.append(T(a[0]-24,a[1]+38,"前のマスの、ウの隣の3",26,RED,"end"))
    a=pl(4,1);o.append(T(a[0]-24,a[1]+14,"後のマス自身の3",26,RED,"end"))
    lx,ly=690,190
    for k,(c_,d,t) in enumerate([(RED,None,"カメラ"),(BLU,"10 7","視線"),(INK,"","歩く向き(イへ)"),(BLU,"w","窓")]):
        y=ly+k*42
        if d is None:o.append(f'<rect x="{lx+14}" y="{y-12}" width="24" height="24" fill="{c_}"/>')
        elif d=="w":o.append(L([(lx,y),(lx+52,y)],BLU,11))
        else:o.append(L([(lx,y),(lx+52,y)],c_,5,d,"b" if d else "k"))
        o.append(T(lx+70,y,t,26,a="start"))
    # 映像
    y0=930;w=440;h=330
    o+=[f'<line x1="40" x2="1040" y1="845" y2="845" stroke="#ddd" stroke-width="2"/>',T(280,890,"前の映像(窓の外から)",28,w=700),T(800,890,"後の映像(室内から)",28,w=700)]
    p=cam((2,1,1),(.72,.5,.52),480,60,y0,w,h)
    win=[(1,.14,.2),(1,.86,.2),(1,.86,.9),(1,.14,.9)];pw=[p(q) for q in win]
    room="".join(P([p(q) for q in f],c_,INK,2) for f,c_ in(([(0,0,0),(1,0,0),(1,1,0),(0,1,0)],"#f1ede2"),([(0,0,0),(0,1,0),(0,1,1),(0,0,1)],"#dfe8f1"),([(0,0,0),(1,0,0),(1,0,1),(0,0,1)],"#cddae8")))
    s=f'<rect x="60" y="{y0}" width="{w}" height="{h}" fill="#d8d8d8"/><clipPath id="wn"><polygon points="{" ".join(f"{a},{b}" for a,b in pw)}"/></clipPath><g clip-path="url(#wn)">{room}{person(p,(.72,.5),None,(1,0),"#777")}</g>'+P(pw,"none",BLU,9)
    o.append(clip("f1",60,y0,w,h,s))
    p=cam((1.05,1.05,1),(.42,.42,.45),300,580,y0,w,h)
    W=lambda f,c_:P([p(q) for q in f],c_,INK,2)
    s=W([(0,0,0),(1,0,0),(1,.95,0),(.95,1,0),(0,1,0)],"#f1ede2")+W([(0,0,0),(0,1,0),(0,1,1),(0,0,1)],"#dfe8f1")+W([(0,0,0),(1,0,0),(1,0,1),(0,0,1)],"#cddae8")+P([p(q) for q in[(0,.2,.25),(0,.8,.25),(0,.8,.85),(0,.2,.85)]],"#fff",BLU,9)+person(p,(.55,.42),None,(-1,0),"#777")
    o.append(clip("f2",580,y0,w,h,s))
    o.append(T(540,1296,"向きと写り方を確かめるための、おおまかな絵",24,GRY))
    o.append("</svg>");return "".join(o)
for n,s in(("記号シート",sheet()),("理解の図",under())):
    open(n+".svg","w").write(s);cairosvg.svg2png(bytestring=s.encode(),write_to=n+".png",output_width=1080)
