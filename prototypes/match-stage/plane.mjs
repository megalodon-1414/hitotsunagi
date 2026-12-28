// 3つの面(床・左の壁・右の壁)の上の道。見た目(三角)で、ふさがっているかを決める(0014・0015 を、壁にも広げた形)
const add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],mul=(a,k)=>a.map(v=>v*k||0);
const pr=p=>[p[0]-p[2],p[1]-p[2]],vis=n=>n[0]+n[1]+n[2]===1,unit=u=>Math.max(Math.abs(u[0]),Math.abs(u[1]))===1&&u[0]*u[1]>=0;
export function tris(c,h,n){const s=cross(h,n),u=pr(h),v=pr(s),[a,b]=pr(c);let p=[a-(u[0]+v[0])/2,b-(u[1]+v[1])/2];
 const A=p,B=[p[0]+u[0],p[1]+u[1]],C=[p[0]+u[0]+v[0],p[1]+u[1]+v[1]],D=[p[0]+v[0],p[1]+v[1]],t=unit([u[0]+v[0],u[1]+v[1]])?[[A,B,C],[A,C,D]]:[[A,B,D],[B,C,D]];
 return t.map(q=>[Math.round(q[0][0]+q[1][0]+q[2][0]),Math.round(q[0][1]+q[1][1]+q[2][1])]);}
export const goalTris=g=>tris([g.p[0],g.p[1],0],g.h,g.n).map(kt);
const inside=([a,b])=>a>-15&&a<18&&b>-15&&b<18&&Math.abs(a-b)<18;
const Z=[0,0,1],START=[5.5,5.5,0],kt=t=>t[0]*100+t[1];
const S0=tris(START,[0,-1,0],Z).map(kt);
// 映像:T{r 曲がる側,i 入る左右,o 出る左右} O{s 窓の側(左右も決まる)} F{i 左右}
export const lrIn=k=>k.t==='O'?-k.s:k.i,lrOut=k=>k.t==='T'?k.o:k.t==='O'?-k.s:k.i;
export function sim(cl,order,opt={}){const {blocks=[],wait=[],crossOK=false,goal:GG={p:[-4.5,-4.5],n:Z,h:[0,-1,0]},sh=[0,-1,0]}=opt;const G0=goalTris(GG);
 const taken=new Map();const put=(ts,c,n,k)=>ts.forEach(t=>{const q=kt(t);if(!taken.has(q))taken.set(q,[]);taken.get(q).push({c,n,k});});
 S0.forEach(q=>taken.set(q,[{k:'S'}]));blocks.forEach(b=>tris([b[0]+.5,b[1]+.5,0],[0,-1,0],Z).forEach(t=>taken.set(kt(t),[{k:'B'}])));
 wait.forEach((w,i)=>{if(!order.includes(i)&&w)w.forEach(t=>taken.set(t,[{k:'W'}]));});
 let crosses=0;
 const block=(c,h,n,space)=>{if(!vis(n))return 'back';for(const t of tris(c,h,n)){if(!inside(t))return 'edge';const q=kt(t);if(G0.includes(q))return 'goal';const x=taken.get(q);if(x){if(!crossOK||space||x.some(y=>y.k!=='R'))return 'taken';
   // またぐ:奥行きが1段より離れているとき
   if(x.some(y=>{const d=add(c,y.c,-1);return Math.abs(d[0]+d[1]+d[2])<2.5;}))return 'taken';}}return null;};
 let c=add(START,sh),h=sh,n=Z,v=1,prev=null;const steps=[];let P={c,h,n};
 if(sh[0])v=-1;
 for(const id of order){const k=cl[id];if(!opt.noDir&&lrIn(k)!==v)return{ok:false,why:'dir',steps};
  const circ=prev&&prev.t!=='T'&&k.t!=='T';let road=[];
  if(circ){// 同じ丸:前の空間を消して、同じ場所に
   const L=steps[steps.length-1];L.ts.forEach(t=>{const q=kt(t);taken.set(q,taken.get(q).filter(y=>y.k!=='P'||y.c!==L.c));if(!taken.get(q).length)taken.delete(q);});
   L.gone=true;const face=prev.t==='O'?{c:add(add(L.c,L.s,.5),L.n,.5),n:L.s}:{c:L.c,n:L.n};
   if(k.t==='F'){c=face.c;n=face.n;}else{const nn=mul(cross(face.n,h),k.s);n=nn;c=add(add(face.c,face.n,-.5),nn,-.5);}
   if(block(c,h,n,true))return{ok:false,why:'match-'+block(c,h,n,true),steps};
  }else{ if(block(c,h,n,true)){return{ok:false,why:block(c,h,n,true),steps};}
   if(k.t==='T'){let best=c,bi=0,cc=c;const line=[];for(let i=1;i<40;i++){ if(block(cc,h,n,false))break;line.push(cc);cc=add(cc,h);if(block(cc,h,n,false)&&block(cc,h,n,true))break; if(!block(cc,h,n,true)){best=cc;bi=i;} }
    road=line.slice(0,bi);c=best;}}
  road.forEach(r=>{const ts=tris(r,h,n);if(ts.some(t=>(taken.get(kt(t))||[]).some(y=>y.k==='R')))crosses++;put(ts,r,n,'R');});
  const ts=tris(c,h,n),s=k.t==='O'?mul(cross(h,n),k.s):null; if(s&&!vis(s))return{ok:false,why:'window-back',steps};
  const st={id,c,h,n,s,road,ts,rh:h};put(ts,c,n,'P');steps.push(st);
  if(k.t==='T')h=mul(cross(h,n),k.r); st.out=h; c=add(c,h); v=lrOut(k); prev=k;}
 // 先の道
 const tail=[];let goal=false,why;for(let i=0;i<40;i++){const pc=pr(c);if(n.join()===GG.n.join()&&pc[0]===GG.p[0]&&pc[1]===GG.p[1]){goal=h.join()===GG.h.join();why='goal';break;}why=block(c,h,n,false);if(why)break;if(tris(c,h,n).some(t=>(taken.get(kt(t))||[]).some(y=>y.k==='R')))crosses++;tail.push(c);c=add(c,h);}
 return{ok:true,goal,why,steps,tail,th:h,n,crosses,end:c};}
export function all(cl,opt){const sol=[],dead=[];const rec=o=>{const r=sim(cl,o,opt);if(!r.ok)return;if(r.goal){sol.push(o.slice());return;}let any=0;for(let i=0;i<cl.length;i++)if(!o.includes(i)&&sim(cl,o.concat(i),opt).ok){any=1;rec(o.concat(i));}if(!any)dead.push(o.slice());};rec([]);return{sol,dead};}
export {tris as T3,kt};

// 案G・H の設計:cl 映像の列、kinds 同じ順の空間の型、blocks 建物、goal ゴール(見た目の真ん中 p、面 n、入る向き h)、init 初期配置
export const PLANS = {
  G: { cl: [{ t: 'T', r: 1, i: 1, o: -1 }, { t: 'O', s: 1 }, { t: 'F', i: -1 }, { t: 'T', r: -1, i: -1, o: 1 }], kinds: ['Tf', 'O', 'F', 'U'], blocks: [[-1, 0]], goal: { p: [-4, -4.5], n: [0, 1, 0], h: [0, 0, 1] }, init: [[1, 4], [2, -2], [-1, 2], [-4, -1]] },
  H: { cl: [{ t: 'T', r: 1, i: 1, o: -1 }, { t: 'O', s: 1 }, { t: 'F', i: -1 }, { t: 'T', r: -1, i: -1, o: 1 }, { t: 'T', r: -1, i: 1, o: -1 }, { t: 'T', r: 1, i: -1, o: 1 }], kinds: ['Tf', 'O', 'F', 'U', 'R', 'U2'], blocks: [[3, 1], [5, 1]], goal: { p: [-4, -4.5], n: [0, 1, 0], h: [0, 0, 1] }, init: [[-1, -3], [-4, -4], [-4, 1], [1, 2], [1, -4], [-2, -1]] },
};
