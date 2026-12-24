import base64,io,json
from PIL import Image
from angles import *
import angles as AG, cards as CA, motions as MO
W,H=360,300
_c=AG.cpos
def cp2(m,c):
    x0,x1,y0,y1,z0,z1=m["B"];e=.05
    if c=="1-5":return (x0+e,y0+e,(z0+z1)/2)
    if c=="1-2":return ((x0+x1)/2,y0+e,z1-e)
    return _c(m,c)
AG.cpos=cp2
_fit=AG.fit;AG.fit=lambda m,c:m["_f"] if "_f" in m else _fit(m,c)
ID={m["id"]:m for m in M}
def lerpk(m,t):
    j=min(int(t),1);u=t-j;(a,l0),(b,l1)=m["kf"][j],m["kf"][j+1]
    a0=math.atan2(D[l0][1],D[l0][0]);a1=math.atan2(D[l1][1],D[l1][0]);d=(a1-a0+math.pi)%(2*math.pi)-math.pi;w=a0+d*max(0,min(1,(u-.6)/.4))
    return tuple(p+(q-p)*u for p,q in zip(a,b)),(math.cos(w),math.sin(w))
def jpg(svg):
    s=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">{svg}</svg>'
    im=Image.open(io.BytesIO(cairosvg.svg2png(bytestring=s.encode()))).convert("RGB");b=io.BytesIO();im.save(b,"WEBP",quality=62);return "data:image/webp;base64,"+base64.b64encode(b.getvalue()).decode()
def mot(id,c):
    m=dict(ID[id]);m["_f"]=_fit(m,c);fr=[]
    for i in range(17):
        p,l=lerpk(m,i/8);D["_"]=l;n=dict(m);n["kf"]=[(p,"_")]*3;fr.append(jpg(aframe(n,c,0,0,W,H,(0,))))
    q=Cam(m["_f"][0],m["_f"][1],m["_f"][2]*W/440,0,0,W,H);pt=lambda t:q(tuple(a+(.25 if k==2 else 0) for k,a in enumerate(lerpk(m,t)[0])))
    P_=[pt(i/8) for i in range(17)]
    return dict(f=fr,p=[[round(a/W,3),round(b/H,3)] for a,b in P_])
# 窓のショット:見る瞬間に向けて首を回す
def mov2(s,t):
    a=neg(DIR[s["i"]]);b=DIR[s["o"]];k=.84*abs(t-.5);p=(.5-a[0]*k,.5-a[1]*k) if t<.5 else (.5+b[0]*k,.5+b[1]*k)
    base=a if t<.5 else b;g=DIR[s["gaze"]];u=max(0,1-max(0,abs(t-.5)-.08)/.18)
    a0=math.atan2(base[1],base[0]);a1=math.atan2(g[1],g[0]);d=(a1-a0+math.pi)%(2*math.pi)-math.pi;w=a0+d*u;return p,(math.cos(w),math.sin(w))
CA.mov=mov2
def win(id):
    s=S[id];fr=[jpg(CA.frame(s,i/16,0,0,W,H)) for i in range(17)]
    q=cam(s["cam"],s["tgt"],s["f"]*W/440,0,0,W,H);w=[q(a) for a in winpts(s["win"],s["shape"])];e=q((.5,.5,.62))
    return dict(f=fr,p=[],w=[[round(a/W,3),round(b/H,3)] for a,b in w],e=[round(e[0]/W,3),round(e[1]/H,3)])
if __name__=="__main__":
  X={"a":mot("動-3","3-7"),"b":mot("動-1/2","3-7"),"c":mot("動-4","3-7"),"d":mot("動-3","1-5"),"u":mot("動-7","3-7"),"v":mot("動-8","3-7"),"o":mot("動-3","3-4"),"r":mot("動-3","1-2"),"g":win("視-1"),"h":win("視-2"),"i":win("姿-1")}
  html=open('join.html').read().replace("/*DATA*/",json.dumps(X))
  open('/mnt/user-data/outputs/繋ぐ演出の見本.html','w').write(html);print(len(html)//1024,"KB",{k:(v["p"][0],v["p"][-1]) for k,v in X.items() if v["p"]})
