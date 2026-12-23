// 映像(監視カメラから見た絵)を描く。
// 描く順の決まり:外の物 → 床 → 出入口の厚み → 外の人物 → 天井と壁 → 中の物(docs/research/drawing-2d.md)
// view:{ ps 人物の大きさ, mode 'persp' 透視 / 'ortho' 平行, fov 画角(度), back 引き(マス), label 左上の字('' で出さない) }
import { FLOOR, C, WCOL, LEAF, leafQuad, sub, dot, mix, up3, surf, poly, rings, open } from './base.js';

export function drawCam(canvas, S, A, now, view = {}) {
  const cv = canvas, c = cv.getContext('2d'), ps = view.ps ?? .6, mode = view.mode ?? 'persp', fov = view.fov ?? 100, back = view.back ?? 0, label = view.label ?? 'CAM 01';
  const dpr=devicePixelRatio||1, W=cv.clientWidth, H=cv.clientHeight;
  if(cv.width!==Math.round(W*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);}
  c.setTransform(dpr,0,0,dpr,0,0); c.fillStyle='#ffffff'; c.fillRect(0,0,W,H);   // 部屋の外は白
  // 「引き」:カメラを、向きはそのままに後ろへ下げる。部屋の外に出たら、カメラに背を向けた壁と天井は描かない(中が見えるように)
  const { f, r, u } = S.cam, pos = S.cam.pos.map((v,i)=>v-f[i]*back), nearZ=.06, ortho = mode==='ortho';
  const F=(W/2)/Math.tan(fov/2*Math.PI/180), So=W/(2.3+back*1.2);
  const vis = S.walls.map(wl => (pos[0]-wl.a[0])*wl.n[0]+(pos[1]-wl.a[1])*wl.n[1] > 0), hasCeil = !S.openTop, ceilVis = hasCeil && pos[2] < S.zt;
  const nearSide = p => (hasCeil && !ceilVis && p[2] > S.zt) || S.walls.some((wl,i) => !vis[i] && (p[0]-wl.a[0])*wl.n[0]+(p[1]-wl.a[1])*wl.n[1] < 0);
  const toC = p => { const dd=sub(p,pos); return [dot(dd,r),dot(dd,u),dot(dd,f)]; }, tc = toC(S.tgt);
  const scr = v => ortho ? [W/2+(v[0]-tc[0])*So, H/2-(v[1]-tc[1])*So] : [W/2+v[0]/v[2]*F, H/2-v[1]/v[2]*F];
  const kz = v => ortho ? So : F/v[2];
  const clip = vs => { const out=[]; vs.forEach((a,i)=>{ const b=vs[(i+1)%vs.length], ia=a[2]>=nearZ, ib=b[2]>=nearZ;
    if(ia) out.push(a); if(ia!==ib){ const t=(nearZ-a[2])/(b[2]-a[2]); out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,nearZ]); } }); return out; };
  const ring = pts => { const v=clip(pts.map(toC)); return v.length>=3 ? v.map(scr) : null; };
  const face = (pts, fill, stroke, hole) => { const rs=[ring(pts), hole&&ring(hole)].filter(Boolean); if(!rs.length) return;
    rings(c, rs, fill); if(stroke) rs.forEach(q=>poly(c,q,null,fill,1)); };   // 面の縁の線は見せない(すき間を埋めるために、面と同じ色でなぞるだけ)
  const line = (pts, col, wd, maxW=99) => { let run = [], dsum = 0;   // 見えている点が続く間を、1本の線として描く(継ぎ目に点が出ないように)
    const flush = () => { if (run.length > 1) open(c, run, col, Math.min(maxW, Math.max(1, wd*kz([0,0,dsum/run.length])))); run = []; dsum = 0; };
    for (const p of pts) { const v = toC(p); if (v[2] < nearZ) flush(); else { run.push(scr(v)); dsum += v[2]; } } flush(); };
  // 描く順の決まり(映像):カメラは部屋の中にある。だから
  //   1. 部屋の外の物を先に描く  2. 殻(床・壁・天井)を、穴を開けたまま上に描く(外の物は、穴からしか見えなくなる)
  //   3. 部屋の中の物だけを、カメラから遠い順に描く
  // 壁と人物の前後は比べない
  const { o, zf, zt } = S, EDGE = 'rgba(0,0,0,.25)';
  const inside = p => p[2] >= zf-.001 && (S.openTop || p[2] <= zt) && S.walls.every(wl => (p[0]-wl.a[0])*wl.n[0]+(p[1]-wl.a[1])*wl.n[1] >= 0);
  const hd = p => Math.hypot(p[0]-pos[0], p[1]-pos[1]);
  // 部屋の外は、離れるほど白くする(FADE マス離れると真っ白)。外に何があるかは見せない
  const B = S.box, WHITE = '#ffffff', FADE = 1, FLOORC = '#cfc9ba';
  const ease = t => 1-Math.pow(1-t, 2.2);   // 早めに白へ近づく
  const fade = p => ease(Math.max(0, Math.min(1, Math.max(B.bx0-p[0], p[0]-B.bx1, B.by0-p[1], p[1]-B.by1, p[2]-zt, zf-p[2])/FADE)));
  // 人物の部品。部品ごとに、部屋の中か外かを決める
  const parts = [];
  if(A){
    const at=(fw,sd,z)=>[A.x+(A.fx*fw-A.fy*sd)*ps, A.y+(A.fy*fw+A.fx*sd)*ps, zf+A.z+z*ps];
    const add=(p,d,f)=>{ const inn = inside(p); parts.push({ d, f, inn, low:p[2] < zf-.001, near:!inn && nearSide(p) }); };
    if(!A.air) add([A.x,A.y,zf+A.z+.2*ps], 1e9, ()=>face(Array.from({length:14},(_,i)=>[A.x+Math.cos(i/14*6.283)*.26*ps, A.y+Math.sin(i/14*6.283)*.26*ps, zf+A.z+.005]), `rgba(0,0,0,${.25*(1-fade([A.x,A.y,zf+A.z+.2*ps]))})`, null));   // 影
    const ball=(p,rad,col)=>{ const v=toC(p); if(v[2]>nearZ) add(p, v[2], ()=>{ const pt=scr(v); c.fillStyle=mix(col,WHITE,fade(p)); c.beginPath(); c.arc(pt[0],pt[1],rad*ps*kz(v),0,7); c.fill(); }); return v; };
    const b0=toC(at(0,0,.2)), b1=toC(at(0,0,.42));
    if(b0[2]>nearZ&&b1[2]>nearZ) add(at(0,0,.31), (b0[2]+b1[2])/2, ()=>open(c, [scr(b0),scr(b1)], mix(C.hero,WHITE,fade(at(0,0,.31))), .34*ps*kz([0,0,(b0[2]+b1[2])/2])));
    const hp=at(.04,0,.78), hv=ball(hp,.18,C.hero); ball(at(.04,.26,.33),.07,C.hero); ball(at(.04,-.26,.33),.07,C.hero);
    for(const sd of [-.07,.07]){ const n=[A.fx*.9-A.fy*sd*5, A.fy*.9+A.fx*sd*5, 0], ey=at(.2,sd,.8);
      if(dot(n,sub(pos,ey))>0){ const v=toC(ey); if(v[2]>nearZ) add(hp, hv[2]-.01, ()=>{ const pt=scr(v); c.fillStyle=mix(C.ink,WHITE,fade(hp)); c.beginPath(); c.arc(pt[0],pt[1],.04*ps*kz(v),0,7); c.fill(); }); } }
  }
  const person = pred => parts.filter(pred).sort((a,b)=>b.d-a.d).forEach(p=>p.f());
  const ladderPart = (za, zb, col=C.ink) => { const L = S.ladder, at = (w, z) => [L.c[0]+L.pd[0]*w, L.c[1]+L.pd[1]*w, z];
    for (const w of [-.13,.13]) line(Array.from({length:9},(_,i)=>at(w, za+(zb-za)*i/8)), col, .03); for (let z = L.z0+.12; z < L.z1; z += .16) if (z >= za && z <= zb) line([at(-.13,z), at(.13,z)], col, .03); };
  const stepDraw = (b, t=0) => { const fs = [[[b.x0,b.y0,b.z1],[b.x1,b.y0,b.z1],[b.x1,b.y1,b.z1],[b.x0,b.y1,b.z1],[0,0,1],'#d9d3c4'], [[b.x0,b.y0,b.z0],[b.x0,b.y1,b.z0],[b.x0,b.y1,b.z1],[b.x0,b.y0,b.z1],[-1,0,0],'#b7b0a0'],
      [[b.x1,b.y0,b.z0],[b.x1,b.y1,b.z0],[b.x1,b.y1,b.z1],[b.x1,b.y0,b.z1],[1,0,0],'#b7b0a0'], [[b.x0,b.y0,b.z0],[b.x1,b.y0,b.z0],[b.x1,b.y0,b.z1],[b.x0,b.y0,b.z1],[0,-1,0],'#a8a191'], [[b.x0,b.y1,b.z0],[b.x1,b.y1,b.z0],[b.x1,b.y1,b.z1],[b.x0,b.y1,b.z1],[0,1,0],'#a8a191']];
    fs.forEach(fc => { if (dot(fc[4], sub(pos, fc[0])) > 0) face(fc.slice(0,4), t ? mix(fc[5],WHITE,t) : fc[5], true); }); };   // 面は、カメラを向いているものだけ
  // 1. 部屋の外
  // 隣のマスの床:部屋に接する辺から、その奥の辺へ向けて、部屋の床の色 → 白。辺に平行な帯に分けて塗る
  const cellFade = k => { const cx = k.x+.5, cy = k.y+.5, nx = cx<B.bx0?-1:cx>B.bx1?1:0, ny = cy<B.by0?-1:cy>B.by1?1:0, z = k.z+FLOOR, NB = 20;
    const a = [cx-nx*.5, cy-ny*.5], ta = fade([a[0],a[1],zf]); if (ta >= 1 || (!nx && !ny)) return;
    for (let i = NB-1; i >= 0; i--) { const t0 = i/NB, t1 = (i+1)/NB, col = mix(FLOORC, WHITE, ease((t0+t1)/2));
      const q = (t, w) => [a[0]+nx*t-ny*w, a[1]+ny*t+nx*w, z]; face([q(t0,-.5), q(t0,.5), q(t1,.5), q(t1,-.5)], col, col); } };
  S.cells.filter(k => !nearSide([k.x+.5,k.y+.5,zf])).forEach(cellFade);
  const ladderTop = () => { const n = 8; for (let k = 0; k < n; k++) { const za = zt+(S.ladder.z1-zt)*k/n, zb = zt+(S.ladder.z1-zt)*(k+1)/n; ladderPart(za, zb, mix(C.ink,WHITE,ease(Math.min(1,(za+zb)/2-zt)))); } };
  S.more.map(b=>({ b, c:[(b.x0+b.x1)/2,(b.y0+b.y1)/2,zf] })).sort((a,b)=>hd(b.c)-hd(a.c)).forEach(m=>stepDraw(m.b, fade(m.c)));   // 階段の続き(部屋の外。白へ消える)
  // 扉の板:壁の外側にあるので、外の物として先に描く(出入口の穴からだけ見える)
  if (S.leaf) { const q = leafQuad(S.leaf, view.open ?? S.open ?? 0), cen = q.quad[0].map((v, i) => (v+q.quad[2][i])/2), t = fade(cen)*.8;
    face(q.quad, mix(LEAF.col, WHITE, t), true); const pr = ring(q.panel); if (pr) poly(c, pr, null, mix(LEAF.line, WHITE, t), Math.max(1, .012*kz(toC(cen))));
    const kv = toC(q.knob); if (kv[2] > nearZ) { const pt = scr(kv); c.fillStyle = mix(LEAF.knob, WHITE, t); c.beginPath(); c.arc(pt[0], pt[1], Math.max(1.2, .028*kz(kv)), 0, 7); c.fill(); } }
  // 床の厚み:外まわりの縁と、穴の内側の面。カメラを向いているものだけ。床の上の面より先に描く
  const slab = (ring, isHole) => ring.forEach((a, i) => { const b = ring[(i+1)%ring.length], m = [(a[0]+b[0])/2, (a[1]+b[1])/2]; let n = [-(b[1]-a[1]), b[0]-a[0]];
    if (((m[0]-S.rc[0])*n[0]+(m[1]-S.rc[1])*n[1] < 0) !== isHole) n = [-n[0],-n[1]];
    if ((pos[0]-a[0])*n[0]+(pos[1]-a[1])*n[1] <= 0) return; const l = Math.hypot(n[0],n[1])||1;
    face([[...a,o.z],[...b,o.z],[...b,zf],[...a,zf]], mix('#aaa393', '#8d8677', Math.abs(n[0])/l), true); });
  slab(S.floor, false); if (S.hole) slab(S.hole, true);
  person(p=>!p.inn && p.low && !p.near);   // 床より下にいる部品(落ちていく人物)だけは、床より先に描く
  // 2. 殻。内側から見ると面どうしは重ならないので、殻の中の順は要らない
  // 床は、床より上にある物を隠すことがない(カメラが床より上にあるから)。だから床は、外の人物よりも先に描く
  face(up3(S.floor,zf), FLOORC, true, S.hole && up3(S.hole,zf));   // 「落ちる」では、床の真ん中に穴
  // 出入口の厚みの面も同じ。人物は出入口の中心を通るので、カメラに見えている厚みの面が、人物を隠すことはない。だから外の人物より先に描く
  const WH = S.walls.map(wl => wl.halves ? wl.halves(wl.ua-wl.ea, wl.ub+wl.eb) : null);
  const ends = wl => [[wl.a[0]-wl.dv[0]*wl.ea, wl.a[1]-wl.dv[1]*wl.ea], [wl.b[0]+wl.dv[0]*wl.eb, wl.b[1]+wl.dv[1]*wl.eb]];
  WH.forEach((hs, i) => hs && vis[i] && hs.forEach(h => face(h.jamb, C.jamb, C.jamb)));
  person(p=>!p.inn && !p.low && !p.near);
  if (ceilVis) face(up3(S.inner,zt), '#b3aa98', EDGE, S.hatch && up3(S.hatch,zt));   // 天井(梯子・着地では穴が開く)
  S.cg.filter(cn=>!cn.plain).forEach(cn => { let runp = [];   // 角の外側(丸は1枚の面)。カメラを向いている部分だけ
    const flush = () => { if (runp.length > 1) face(surf(runp,zf,zt), WCOL.c, EDGE); runp = []; };
    cn.I.slice(0,-1).forEach((a, k) => { const b = cn.I[k+1]; let n = [-(b[1]-a[1]), b[0]-a[0]]; if ((S.rc[0]-a[0])*n[0]+(S.rc[1]-a[1])*n[1] < 0) n = [-n[0],-n[1]];
      if ((pos[0]-a[0])*n[0]+(pos[1]-a[1])*n[1] > 0) { if (!runp.length) runp.push(a); runp.push(b); } else flush(); }); flush(); });
  S.walls.forEach((wl, i) => { const col = WCOL[wl.side]; if (!vis[i] || wl.open) return;
    if (!WH[i]) { face(surf(ends(wl),zf,zt), col, EDGE); return; }
    WH[i].forEach(h => { face(h.ring, col, col); }); });
  if (S.openTop) S.walls.forEach((wl, i) => { if (!vis[i] || wl.open) return; const NB = 28;   // 梯子:天井の代わりに、壁が上へ続き、白へ消える
    for (let k = 0; k < NB; k++) face(surf(ends(wl), zt+k/NB, zt+(k+1)/NB), mix(WCOL[wl.side], WHITE, ease((k+.5)/NB)), true); });
  S.cells.filter(k => nearSide([k.x+.5,k.y+.5,zf])).forEach(cellFade);
  if (S.moving) S.walls.forEach((wl, i) => { if (!vis[i]) return; for (let k = 0; k < 4; k++) { const z = zf + (((k/4 - S.moving*now/1400) % 1) + 1) % 1 * (zt-zf); line([[...wl.a,z],[...wl.b,z]], 'rgba(255,255,255,.35)', .02); } });   // 昇降機:壁の線が流れる
  // 3. 部屋の中。遠い順。階段は、いつも人物より先に描く(人物が上)。人物より後に描くのは、人物よりカメラに近い梯子だけ
  const items = [], pk = A ? hd([A.x,A.y]) : -1, feet = A ? zf+A.z : 0;
  S.steps.forEach(b => { const k = hd([(b.x0+b.x1)/2,(b.y0+b.y1)/2]); items.push({ k, late: false, f:()=>stepDraw(b) }); });
  if (S.ladder) { const k = hd(S.ladder.c); items.push({ k, late: k < pk, f:()=>{ ladderPart(zf, zt); ladderTop(); } }); }
  const run = late => items.filter(i=>i.late===late).sort((a,b)=>b.k-a.k).forEach(i=>i.f());
  run(false); person(p=>p.inn); run(true);
  // 4. カメラを引いて部屋の外に出たとき:消した壁(と天井)の向こう=カメラの側にある物は、いちばん手前

  person(p=>p.near);
  c.fillStyle='rgba(43,42,39,.75)'; c.font='11px ui-monospace,monospace'; c.textAlign='left'; if (label) c.fillText(label, 8, 16);
  if(Math.floor(now/500)%2){ c.fillStyle='#e24b4a'; c.beginPath(); c.arc(W-14,12,4,0,7); c.fill(); }
}
