// 箱庭(並行投影)に、カメラ空間を描く。
//   drawBox(canvas, S, A, view):試し用。箱庭の枠ごと、カメラ空間1つを描く
//   drawSpace(ctx, scale, S, A, view):カメラ空間1つだけを、今の変形のまま描く(原点は箱庭のマス (0,0,0)。project() で場所が分かる)
//   drawLeaf(ctx, scale, S, open):扉の板だけを描く(layer で分けて描くとき用)
// view:{ layer 描く部分('back' 人物より奥の動かない部分、'post' 人物より手前に来る壁、'front' 手前の壁。なければ全部), open 扉の開き具合, ps 人物の大きさ, frontWall 手前の壁('low' 下だけ、'edge' 外側だけ、'none' なし), cells 隣のマスを描くか, camera カメラを描くか, palette 色の差し替え(base.js の C の一部。side、sideD、jambBox など) }
import { FLOOR, WALL, K, C, LEAF, leafQuad, sub, cross, norm, mix, up3, surf, poly, rings, open } from './base.js';

let g = null, s = 20, ps = .6;   // 描く先、1マスの大きさ(px)、人物の大きさ
const off = typeof document !== 'undefined' ? document.createElement('canvas') : null;   // 手前の壁を描く、別の紙
function after(wl, cen, A, near) { if (!A) return false;
  const sd = (A.x-wl.a[0])*wl.n[0] + (A.y-wl.a[1])*wl.n[1] + WALL/2;   // 壁の厚みの真ん中からの距離(内側が正)
  if (sd > .2) return false; if (sd < -.2) return true;
  return near(cen) > near([A.x, A.y, 0]); }   // 出入口をまたいでいる間:人物より手前にある半分だけ、後に描く

const P = (x,y,z)=>[(x-y)*K*s, ((x+y)*.5-z)*s];
function box(b, top, left, right){
  poly(g,[P(b.x0,b.y0,b.z1),P(b.x1,b.y0,b.z1),P(b.x1,b.y1,b.z1),P(b.x0,b.y1,b.z1)], top, top, .5);
  poly(g,[P(b.x0,b.y1,b.z1),P(b.x1,b.y1,b.z1),P(b.x1,b.y1,b.z0),P(b.x0,b.y1,b.z0)], left, left, .5);
  poly(g,[P(b.x1,b.y0,b.z1),P(b.x1,b.y1,b.z1),P(b.x1,b.y1,b.z0),P(b.x1,b.y0,b.z0)], right, right, .5);
}
function piece2d(A, z){ const [cx,cy] = P(A.x,A.y,z+A.z), s0 = s; s = s0*ps;
  const dir = (A.fx-A.fy) >= 0 ? 1 : -1, back = A.fx+A.fy < -.1;   // 奥へ向かうときは、顔が見えない
  if(!A.air){ g.fillStyle='rgba(43,42,39,.18)'; g.beginPath(); g.ellipse(cx,cy,s*.26,s*.13,0,0,7); g.fill(); }
  g.fillStyle=C.hero; g.beginPath(); g.roundRect(cx-s*.17,cy-s*.56,s*.34,s*.48,s*.14); g.fill();
  g.beginPath(); g.arc(cx+dir*s*.04,cy-s*.78,s*.18,0,7); g.fill();
  if(!back){ g.fillStyle=C.ink; g.beginPath(); g.arc(cx+dir*s*.14,cy-s*.78,s*.045,0,7); g.fill(); }
  g.fillStyle=C.hero; for(const k of[-1,1]){ g.beginPath(); g.arc(cx+k*s*.26+dir*s*.04,cy-s*.32,s*.07,0,7); g.fill(); }
  s = s0; }
// 人物だけを描く。A.z は、マスの座標での高さ(足元)
export function drawPiece(ctx, scale, A, view = {}) { g = ctx; s = scale; ps = view.ps ?? .6; piece2d(A, 0); }
// 箱庭のマスの座標 → 画面(scale は1マスの大きさ)
export function project(x, y, z, scale) { return [(x-y)*K*scale, ((x+y)*.5-z)*scale]; }
export function drawBox(canvas, S, A, view = {}) {
  const bx = canvas, N = S.opt.N; g = bx.getContext('2d');
  const dpr=devicePixelRatio||1, W=bx.clientWidth, H=bx.clientHeight;
  if(bx.width!==W*dpr||bx.height!==H*dpr){bx.width=W*dpr;bx.height=H*dpr;}
  g.setTransform(dpr,0,0,dpr,0,0); g.fillStyle=C.bg; g.fillRect(0,0,W,H);
  const pad=6, sc=Math.min((W-pad*2)/(2*N*K),(H-pad*2)/(2*N)); s = sc;
  g.save(); g.translate(W/2, pad+N*s+((H-pad*2)-2*N*s)/2);
  const hex=[[0,0,N],[N,0,N],[N,0,0],[N,N,0],[0,N,0],[0,N,N]].map(p=>P(...p)); poly(g,hex,'#efeadf',null);
  drawSpace(g, sc, S, A, view);
  s = sc; poly(g,hex,null,C.ink,2); g.restore();
}
// 扉の板。奥の壁の扉は、出入口の穴から見える分だけ描く(板は壁の外側にある)。手前の壁の扉は、枠を描き、板を少し透かす(中の動きを隠さない)
const isFrontSide = k => k === 'l' || k === 'r';
function leafDraw(S, op) { const L = S.leaf; if (!L) return; const q = leafQuad(L, op), pj = r => r.map(p => P(...p));
  const [fa, fb] = q.frame, outer = [[...fa,L.z0],[...fb,L.z0],[...fb,L.z1],[...fa,L.z1]], inner = outer.map(p => [p[0]+L.n[0]*WALL, p[1]+L.n[1]*WALL, p[2]]);
  g.save();
  if (!isFrontSide(L.side)) for (const r of [inner, outer]) { g.beginPath(); pj(r).forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.clip(); }
  else { const jam = [[inner[0],inner[3],outer[3],outer[0]],[inner[3],inner[2],outer[2],outer[3]],[inner[1],inner[2],outer[2],outer[1]]];
    jam.forEach(r => poly(g, pj(r), C.jambBox, C.jambBox, .5)); poly(g, pj(outer), null, C.ink, Math.max(1, s*.035)); g.globalAlpha = .82; }
  poly(g, pj(q.quad), LEAF.col, LEAF.col, .6); poly(g, pj(q.panel), null, LEAF.line, Math.max(.6, s*.02));
  const k = P(...q.knob); g.fillStyle = LEAF.knob; g.beginPath(); g.arc(k[0], k[1], Math.max(1, s*.035), 0, 7); g.fill();
  g.restore(); }
export function drawLeaf(ctx, scale, S, op) { g = ctx; s = scale; leafDraw(S, op); }
export function drawSpace(ctx, scale, S, A, view = {}) {
  const keep = view.palette ? { ...C } : null; if (keep) Object.assign(C, view.palette);   // 色を一時的に差し替える(レイヤーの色など)
  try { paintSpace(ctx, scale, S, A, view); } finally { if (keep) Object.assign(C, keep); }
}
function paintSpace(ctx, scale, S, A, view) {
  g = ctx; s = scale; ps = view.ps ?? .6; const frontWall = view.frontWall ?? 'edge', showCells = view.cells !== false, showCam = view.camera !== false;
  const { o, zf, zt } = S, pj = r => r.map(q=>P(...q)), near = p => p[0]+p[1], pre=[], post=[];
  const shade = (dx, dy) => mix(C.side, C.sideD, Math.max(0, Math.min(1, dx/((dx+dy)||1))));   // 面の向きで色を決める(x を向く面が暗い)
  const B = S.box, isFront = (x, y) => x >= B.bx1 || y >= B.by1, cellBox = c => box({x0:c.x,x1:c.x+1,y0:c.y,y1:c.y+1,z0:c.z,z1:c.z+FLOOR}, C.top2, C.side, C.sideD);
  const layer = view.layer || 'all', lv = view.open ?? S.open ?? 0, backLeaf = S.leaf && !isFrontSide(S.leaf.side);
  if (layer === 'all' || layer === 'back') (showCells ? S.cells : []).filter(c=>!isFront(c.x,c.y)).sort((a,b)=>a.x+a.y-b.x-b.y).forEach(cellBox);   // 部屋より奥のマス。手前のマスは、部屋の後に描く
  if (layer === 'all' || layer === 'back') { const R = S.floor, ctr=S.rc, H = S.hole;   // 床:こちらを向いている縁を先に、上の面を後に
    const sideFaces = (ring, inward) => ring.forEach((a,i)=>{ const b=ring[(i+1)%ring.length], cc = inward ? S.rc : ctr; let n=[-(b[1]-a[1]), b[0]-a[0]]; if(((a[0]+b[0])/2-cc[0])*n[0]+((a[1]+b[1])/2-cc[1])*n[1]<0) n=[-n[0],-n[1]];
      if (inward) n=[-n[0],-n[1]];
      if(n[0]+n[1]>1e-6){ const col=shade(n[0],n[1]); poly(g, pj([[...a,o.z],[...b,o.z],[...b,zf],[...a,zf]]), col, col, .7); } });
    if (H) { g.save(); g.beginPath(); pj(up3(H,zf)).forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1])); g.closePath(); g.clip(); sideFaces(H, true); g.restore();   // 穴の内側の面(穴の形で切り抜く)
      if (A && A.z < -.02) { piece2d(A, zf); A = null; } }   // 穴に落ちた人物は、床より先に描く(床に隠れる)
    sideFaces(R, false);
    if (H) rings(g, [pj(up3(R,zf)), pj(up3(H,zf))], C.top); else poly(g, pj(up3(R,zf)), C.top, null); }
  // 壁:奥の2辺(L、R)に付くものだけを描く。角は真ん中で分け、奥の壁の側の半分だけ。手前の壁と天井は描かない
  const back = k => (k==='L'||k==='R') && !S.walls.find(w => w.side === k).open, pieces = [];
  S.cg.forEach((c, i) => {
    if (!c.plain) { const both = back(c.s[0])&&back(c.s[1]), rng = both ? [0,c.I.length-1] : back(c.s[0]) ? [0,c.h] : back(c.s[1]) ? [c.h,c.I.length-1] : null;
      pieces.push(rng ? { ip:c.I.slice(rng[0],rng[1]+1), op:c.O.slice(rng[0],rng[1]+1), corner:true, headOpen:rng[0]>0, tailOpen:rng[1]<c.I.length-1 } : { skip:true }); }
    const wl = S.walls[i]; if (!back(wl.side)) { pieces.push({ skip:true }); return; }
    const Ac = wl.from, Bc = wl.to, extA = Ac.plain && !back(Ac.s[0]), extB = Bc.plain && !back(Bc.s[1]);   // 手前の壁と出会う四角い角では、マスの端まで伸ばす
    pieces.push({ ip:[...(extA?[Ac.ext0]:[]), wl.a, wl.b, ...(extB?[Bc.ext1]:[])], op:[...(extA?[Ac.oc]:[]), wl.qa, wl.qb, ...(extB?[Bc.oc]:[])], wl, headOpen:extA, tailOpen:extB }); });
  pieces.forEach((pc, i) => { if (pc.skip) return; const prev = pieces[(i+pieces.length-1)%pieces.length], next = pieces[(i+1)%pieces.length];
    const head = pc.headOpen || prev.skip, tail = pc.tailOpen || next.skip, wl = pc.wl, col = wl && (wl.side==='L'?C.sideD:C.side);
    const rest = () => { poly(g, pj(up3(pc.ip,zt).concat(up3(pc.op.slice().reverse(),zt))), C.cap, C.cap, .5);   // 上の面と、壁の端の面
      for (const [on, i0, i1] of [[head,0,1],[tail,pc.ip.length-1,pc.ip.length-2]]) { if (!on) continue;
        const dd=[pc.ip[i0][0]-pc.ip[i1][0], pc.ip[i0][1]-pc.ip[i1][1]]; if (dd[0]+dd[1] <= 1e-6) continue; const cc=shade(Math.max(dd[0],0), Math.max(dd[1],0));
        poly(g, pj([[...pc.ip[i0],zf],[...pc.op[i0],zf],[...pc.op[i0],zt],[...pc.ip[i0],zt]]), cc, cc, .5); } };
    if (pc.corner) { pre.push(() => { pc.ip.slice(0,-1).forEach((a,k)=>{ const b=pc.ip[k+1], cc=shade(Math.abs(b[1]-a[1]), Math.abs(b[0]-a[0])); poly(g, pj(surf([a,b],zf,zt)), cc, cc, .7); }); rest(); }); return; }
    if (!wl.halves) { (after(wl, wl.a, A, near) ? post : pre).push(() => { poly(g, pj(surf(pc.ip,zf,zt)), col, col, .5); rest(); }); return; }
    const e0 = pc.ip[0], e1 = pc.ip[pc.ip.length-1], ua = (e0[0]-wl.c[0])*wl.dv[0]+(e0[1]-wl.c[1])*wl.dv[1], ub = (e1[0]-wl.c[0])*wl.dv[0]+(e1[1]-wl.c[1])*wl.dv[1];
    const hs = wl.halves(ua, ub), flags = hs.map(h => after(wl, h.cen, A, near));   // 出入口の壁は、真ん中で2つに分けて描く
    hs.forEach((h, k) => (flags[k] ? post : pre).push(() => { poly(g, pj(h.jamb), C.jambBox, C.jambBox, .5); poly(g, pj(h.ring), col, col, .5); }));
    (flags.some(Boolean) ? post : pre).push(rest); });
  pre.push(() => S.steps.slice().sort((a,b)=>a.x0+a.y0-b.x0-b.y0).forEach(b => box(b, C.top, C.side, C.sideD)));
  if (S.ladder) pre.push(() => { const L = S.ladder, at = (w, z) => P(L.c[0]+L.pd[0]*w, L.c[1]+L.pd[1]*w, z), lw = Math.max(1, s*.05);
    for (const w of [-.13,.13]) open(g, [at(w,L.z0), at(w,L.zb)], C.ink, lw); for (let z = L.z0+.12; z < L.zb; z += .16) open(g, [at(-.13,z), at(.13,z)], C.ink, lw); });
  // カメラ:少し台形の箱(レンズの面が広く、後ろが細い)。レンズは前の面に付く。レンズの右上に、目印の光
  const camIcon = () => { const pos = S.cam.pos, f = norm([S.cam.f[0], S.cam.f[1], -.1]), r = norm(cross([0,0,1], f)); let u = cross(r, f); if (u[2] < 0) u = u.map(v => -v);   // 絵としてのカメラは、レンズの面が見えるよう、実際より少し起こして描く
    const V = (a, b, k) => [0,1,2].map(i => pos[i]+f[i]*a+r[i]*b+u[i]*k);
    const wf = .13, hf = .13, wb = .08, hb = .08, len = .26, v = [V(0,-wf,-hf),V(0,wf,-hf),V(0,wf,hf),V(0,-wf,hf),V(-len,-wb,-hb),V(-len,wb,-hb),V(-len,wb,hb),V(-len,-wb,hb)], mid3 = V(-len/2,0,0);
    for (const fc of [[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]) { const cen = [0,1,2].map(i => fc.reduce((t,k)=>t+v[k][i],0)/4), n = sub(cen, mid3);
      if (n[0]+n[1]+n[2] <= 0) continue; const col = fc[0]===0&&fc[1]===1&&fc[2]===2 ? '#4a4e53' : n[2] > .03 ? '#62676d' : n[0] > n[1] ? '#17181a' : '#2b2a27';
      poly(g, fc.map(k=>P(...v[k])), col, col, .6); }
    const l = P(...pos);
    if (f[0]+f[1]+f[2] > 0) { const disc = (b, k, rad) => Array.from({length:20}, (_,i) => P(...V(0, b+rad*Math.cos(i/20*6.283), k+rad*Math.sin(i/20*6.283))));
      poly(g, disc(-.025,-.025,.062), '#0f1011', '#7b8086', Math.max(.6, s*.012)); poly(g, disc(-.025,-.025,.03), '#2f3338', null);
      const c1 = P(...V(0,.08,.08)), c2 = P(...V(0,-.08,.08)), lp = c1[0] > c2[0] ? c1 : c2, pulse = .75+.25*Math.sin((view.now ?? performance.now())/350);   // 画面で右上になる方に置く
      g.fillStyle = `rgba(255,90,70,${.28*pulse})`; g.beginPath(); g.arc(lp[0],lp[1],Math.max(2.5,s*.055),0,7); g.fill();
      g.fillStyle = '#ff5a46'; g.beginPath(); g.arc(lp[0],lp[1],Math.max(1.2,s*.026),0,7); g.fill(); }
    g.strokeStyle='rgba(43,42,39,.35)'; g.lineWidth=1; g.setLineDash([3,3]);
    for(const [a,b] of [[1,0],[1,1],[0,1]]){ g.beginPath(); g.moveTo(l[0],l[1]); g.lineTo(...P(a?B.bx1:B.bx0, b?B.by1:B.by0, zf)); g.stroke(); } g.setLineDash([]); };
  if (showCam) (post.length ? post : pre).push(camIcon);
  if (A && S.openSide) { const wl = S.walls.find(w => w.open); if ((A.x-wl.a[0])*wl.n[0]+(A.y-wl.a[1])*wl.n[1] < -.15) A = null; }   // 階段の先へ出た人物は、箱庭では描かない
  const pf = A && isFront(A.x, A.y);
  if (layer === 'post') { post.forEach(f=>f()); return; }
  if (layer !== 'front') { pre.forEach(f=>f()); if (layer === 'back') return; if (backLeaf) leafDraw(S, lv); if (A && !pf) piece2d(A, zf); post.forEach(f=>f()); }
  // 手前の壁:立体のまま別の紙(off)に描き、一部を消してから重ねる(映像には映る壁が、箱庭にもあると分かるように。中の動きは隠さない)
  //   下だけ:下の方だけ残し、上へ行くほど消す   外側だけ:マスの六角形の外側の近くだけ残し、真ん中は消す
  const fronts = frontWall === 'none' ? [] : S.walls.filter(wl => !wl.open && (wl.side === 'l' || wl.side === 'r'));
  if (fronts.length) { const T = g.getTransform(), xs = [], ys = [];   // 別の紙は、部屋が画面に占める四角の大きさだけ(画面全体を重ねると遅い)
    for (const x of [B.bx0,B.bx1]) for (const y of [B.by0,B.by1]) for (const z of [o.z,zt]) { const q = P(x,y,z); xs.push(T.a*q[0]+T.e); ys.push(T.d*q[1]+T.f); }
    const ox = Math.floor(Math.min(...xs))-3, oy = Math.floor(Math.min(...ys))-3, ow = Math.ceil(Math.max(...xs))+3-ox, oh = Math.ceil(Math.max(...ys))+3-oy;
    if (off.width !== ow || off.height !== oh) { off.width = ow; off.height = oh; }
    const oc = off.getContext('2d'), geo = wl => { const ea = wl.from.plain ? WALL : 0, eb = wl.to.plain ? WALL : 0;
      return { ea, eb, A0:[wl.a[0]-wl.dv[0]*ea, wl.a[1]-wl.dv[1]*ea], B0:[wl.b[0]+wl.dv[0]*eb, wl.b[1]+wl.dv[1]*eb], sh:q => [q[0]-wl.n[0]*WALL, q[1]-wl.n[1]*WALL, q[2]] }; };
    const corners = wl => { const A = wl.from, Bc = wl.to; cornerPart(A, A.h, A.I.length-1); cornerPart(Bc, 0, Bc.h); };
    // 手前の角(丸・ひし形):この壁に近い側の半分を、壁と一緒に描く。I が内側、O が外側の線
    const cornerPart = (cn, k0, k1) => { if (cn.plain || k1 <= k0) return; const ip = cn.I.slice(k0, k1+1), op = cn.O.slice(k0, k1+1);
      op.slice(0,-1).forEach((a, k) => { const b = op[k+1]; let n = [-(b[1]-a[1]), b[0]-a[0]]; if (((a[0]+b[0])/2-S.rc[0])*n[0]+((a[1]+b[1])/2-S.rc[1])*n[1] < 0) n = [-n[0],-n[1]];
        if (n[0]+n[1] <= 1e-6) return; const cc = shade(Math.max(n[0],0), Math.max(n[1],0)); poly(oc, pj([[...a,zf],[...b,zf],[...b,zt],[...a,zt]]), cc, cc, .7); });
      poly(oc, pj(up3(ip,zt).concat(up3(op.slice().reverse(),zt))), C.cap, C.cap, .5); };   // 上の面
    const drawFront = wl => { const { ea, eb, A0, B0, sh } = geo(wl), col = wl.side === 'l' ? C.side : C.sideD;
      poly(oc, pj([[...A0,zt],[...B0,zt],sh([...B0,zt]),sh([...A0,zt])]), C.cap, C.cap, .5);                    // 上の面
      if (!wl.halves) { poly(oc, pj([[...A0,zf],[...B0,zf],[...B0,zt],[...A0,zt]].map(sh)), col, col, .5); corners(wl); return; }
      const hs = wl.halves(wl.ua-ea, wl.ub+eb); hs.forEach(h => poly(oc, pj(h.jamb), C.jambBox, C.jambBox, .5));   // 出入口の厚みの面
      hs.forEach(h => poly(oc, pj(h.ring.map(sh)), col, col, .5)); corners(wl); };                                              // 外側の面
    const pass = (list, mask) => { oc.setTransform(1,0,0,1,0,0); oc.globalCompositeOperation = 'source-over'; oc.clearRect(0,0,ow,oh); oc.setTransform(T.a,0,0,T.d,T.e-ox,T.f-oy);
      list.forEach(drawFront); oc.globalCompositeOperation = 'destination-out'; mask(); g.save(); g.setTransform(1,0,0,1,0,0); g.drawImage(off,ox,oy); g.restore(); };
    // 外側だけ:部屋の六角形(箱庭で部屋が占める形)を、真ん中へ向けて縮めながら消す。外側は透けない → 内側ほど透ける
    if (frontWall === 'edge') pass(fronts, () => { const c0 = P(S.rc[0], S.rc[1], (o.z+zt)/2), z0 = o.z, z1 = zt;
      const V = [[B.bx0,B.by0,z1],[B.bx1,B.by0,z1],[B.bx1,B.by0,z0],[B.bx1,B.by1,z0],[B.bx0,B.by1,z0],[B.bx0,B.by1,z1]].map(q => P(...q));
      const T1 = .82, T0 = .4, NB = 28, op = t => { const u = Math.max(0, Math.min(1, (t-T0)/(T1-T0))); return u*u*(3-2*u); };
      let prev = 1; for (let k = 0; k <= NB; k++) { const t = T1-(T1-T0)*k/NB, r = k === NB ? 0 : op(t-(T1-T0)/NB/2), a = prev > 1e-6 ? 1-r/prev : 1; prev = r;   // 重ねて消すので、1段ごとの消す量を割り戻す
        oc.fillStyle = `rgba(0,0,0,${Math.max(0,Math.min(1,a))})`; oc.beginPath(); V.forEach((v,i) => { const q = [c0[0]+(v[0]-c0[0])*t, c0[1]+(v[1]-c0[1])*t]; i ? oc.lineTo(q[0],q[1]) : oc.moveTo(q[0],q[1]); }); oc.closePath(); oc.fill(); } });
    else fronts.forEach(wl => pass([wl], () => { const { A0, B0, sh } = geo(wl), HH = .5, pa = P(...sh([...A0,zf])), pb = P(...sh([...B0,zf])), pt = P(...sh([...A0,zf+HH]));
      let nx = -(pb[1]-pa[1]), ny = pb[0]-pa[0]; const l = Math.hypot(nx,ny)||1; nx /= l; ny /= l; let h = (pt[0]-pa[0])*nx+(pt[1]-pa[1])*ny; if (h < 0) { nx = -nx; ny = -ny; h = -h; }
      const gr = oc.createLinearGradient(pa[0],pa[1], pa[0]+nx*h, pa[1]+ny*h); gr.addColorStop(0,'rgba(0,0,0,.03)'); gr.addColorStop(.5,'rgba(0,0,0,.6)'); gr.addColorStop(1,'rgba(0,0,0,1)');
      oc.fillStyle = gr; oc.fillRect(pa[0]-s*6, pa[1]-s*6, s*12, s*12); })); }
  if (layer === 'front') return; if (S.leaf && !backLeaf) leafDraw(S, lv);
  (showCells ? S.cells : []).filter(c=>isFront(c.x,c.y)).sort((a,b)=>a.x+a.y-b.x-b.y).forEach(cellBox); if (pf) piece2d(A, zf);
}
