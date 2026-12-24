from angles import *
G="#1d8a5a"
MM_={m["id"]:m for m in M}
def ribbon(m,a,col):
    pts=[t[0] for t in m["kf"]]
    def f(p,k):
        W=.07
        vert=(m["vo"] is None and a=="o") or (m["vi"] is None and a=="i")
        c=(.5,.5,.012)
        if vert:
            if a=="o": s,e=(.5,.1,.15),(.5,.1,1.15)
            else: s,e=(.1,.5,.05),(.1,.5,.8)
            sd=(1,0,0) if a=="o" else (0,1,0);d=(0,0,1)
        else:
            v=D[m["vo"] if a=="o" else m["vi"]];d=(v[0],v[1],0);sd=(-v[1],v[0],0)
            s,e=(c,(.5+v[0]*.46,.5+v[1]*.46,.012)) if a=="o" else((.5-v[0]*.4,.5-v[1]*.4,.012),(.5+v[0]*.08,.5+v[1]*.08,.012))
        g=lambda q,u,l:tuple(q[i]+sd[i]*u+d[i]*l for i in range(3))
        q=p.poly([g(s,-W,0),g(s,W,0),g(e,W,-.16),g(e,W*2.2,-.16),e,g(e,-W*2.2,-.16),g(e,-W,-.16)])
        return P(q,col,INK,2*k) if len(q)>2 else ""
    return f
def dial(cx,cy,r,a,b,col,va,vb):
    o=[f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="#fafafa" stroke="#bbb" stroke-width="2"/>',T(cx,cy-r-16,"奥",20,GRY),T(cx,cy+r+18,"手前",20,GRY),T(cx+r+16,cy,"右",20,GRY),T(cx-r-16,cy,"左",20,GRY)]
    for t in range(8):
        w=math.radians(t*45);o.append(L([(cx+math.sin(w)*(r-7),cy-math.cos(w)*(r-7)),(cx+math.sin(w)*r,cy-math.cos(w)*r)],"#bbb",2))
    for t,c,wd,ds,off in((a,INK,8,"",0),(b,col,6,"",0)):
        if t is None:continue
        w=math.radians(t);x,y=math.sin(w),-math.cos(w);sh=5 if (a is not None and b is not None and abs(a-b)<1) else 0;sx,sy=(-y*sh,x*sh) if c==INK else (y*sh,-x*sh)
        o.append(L([(cx+sx,cy+sy),(cx+x*(r-12)+sx,cy+y*(r-12)+sy)],c,wd,m="k" if c==INK else("g" if col==G else "r")))
    return "".join(o)
R=[("動-3","3","動-1/2","3","矢印が同じ向き"),("動-3","3-4","動-1/2","3","まっすぐ奥は、右奥にも左奥にも続く"),
   ("動-4","3","動-3","3","右のままでも、手前と奥で食い違う"),("動-3","3","動-3","1","逆向き。ぶつかる"),
   ("動-7","3-7","動-8","3-7","上は上どうし"),("動-3","3-4","動-8","3-7","奥と上は別。床の線と、立った線で見分ける")]
def main():
    o=['<defs>'+mk("g",G)+'</defs>',T(540,46,"映像の上に出る線で、繋がるかを示す(案)",36,w=700),T(540,92,"線の向きの差が45度までなら繋がる。90度以上は繋がらない",26,w=700)]
    o+=[T(175,140,"前:出ていく線",24,GRY),T(525,140,"次:入ってくる線",24,GRY),T(890,140,"重ねると",24,GRY)]
    for i,(a,ca,b,cb,why) in enumerate(R):
        y=165+i*375;A_,B_=MM_[a],MM_[b];ta,tb=ang(A_,ca,"o"),ang(B_,cb,"i")
        if ta is None or tb is None:ok=(ta is None and tb is None);df=None
        else:df=min((ta-tb)%360,(tb-ta)%360);ok=df<=46
        col=G if ok else RED
        o+=[aframe(A_,ca,20,y,340,280,(2,) if A_["vo"] else (1,),ribbon(A_,"o",col)),aframe(B_,cb,370,y,340,280,(0,) if B_["vi"] else (1,),ribbon(B_,"i",col))]
        na,nb=sdir(A_,ca,"o"),sdir(B_,cb,"i")
        if df is not None:o.append(dial(890,y+130,82,ta,tb,col,None,None))
        else:o+=[T(890,y+130,f"{na}  /  {nb}",46,w=700)]
        o+=[T(890,y+262,(f"差 {round(df)}度" if df is not None else "種類が"+("同じ" if ok else "違う")),24,col,w=700),T(24,y+312,("○ " if ok else "× ")+f"{na} → {nb}",28,col,"start",700),T(290,y+312,why,24,a="start"),f'<line x1="20" x2="1060" y1="{y+348}" y2="{y+348}" stroke="#ddd" stroke-width="2"/>']
        print(a,ca,b,cb,na,nb,ok,df)
    doc(1080,2425,"".join(o),"判定の線")
if __name__=="__main__":main()
